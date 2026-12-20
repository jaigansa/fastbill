use crate::auth::{
    authenticate, create_session, delete_session, extract_session_token, require_api_role,
    require_page_role, Role, SESSION_COOKIE,
};
use crate::barcode::generate_barcode_svg;
use crate::config::{save_config, server_port, FastBillConfig};
use crate::db::{
    create_db_backup, hash_user_pin, import_products_from_csv, next_unique_barcode, open_db,
    PRODUCT_SELECT,
};
use crate::fasteners_seed::seed_fasteners_dataset;
use crate::hardware::{list_available_printers, print_escpos_receipt, test_scale_port};
use crate::qr::{generate_qr_label_svg, generate_qr_svg};
use crate::receipt::{amount_in_words, generate_purchase_receipt, generate_receipt, get_receipt_width, ReceiptItem};
use axum::extract::{Path, Query, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{Html, IntoResponse, Redirect, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex, RwLock};

const POS_HTML: &str = include_str!("../assets/pos.html");
const DASHBOARD_HTML: &str = include_str!("../assets/dashboard.html");
const STOCK_HTML: &str = include_str!("../assets/stock.html");
const CUSTOMER_SCREEN_HTML: &str = include_str!("../assets/upi_qrcode.html");
const LABELS_HTML: &str = include_str!("../assets/labels.html");
const PRINT_HTML: &str = include_str!("../assets/print.html");
const LOGIN_HTML: &str = include_str!("../assets/login.html");
const USERS_HTML: &str = include_str!("../assets/users.html");
const APP_JS: &str = include_str!("../assets/app.js");
const ITEMS_ICONS_JSON: &str = include_str!("../assets/items_icons.json");

const ALL_ROLES: &[Role] = &[
    Role::Cashier,
    Role::StockRefiller,
    Role::StockManager,
    Role::Owner,
    Role::Admin,
];
const POS_PAGE_ROLES: &[Role] = &[Role::Cashier, Role::Owner, Role::Admin];
const POS_WRITE_ROLES: &[Role] = &[Role::Cashier, Role::Admin];
const STOCK_PAGE_ROLES: &[Role] = &[Role::StockRefiller, Role::StockManager, Role::Owner, Role::Admin];
const STOCK_ADJUST_ROLES: &[Role] = &[Role::StockRefiller, Role::StockManager, Role::Admin];
const STOCK_MANAGE_ROLES: &[Role] = &[Role::StockManager, Role::Admin];
const OWNER_ADMIN_ROLES: &[Role] = &[Role::Owner, Role::Admin];
const ADMIN_ONLY: &[Role] = &[Role::Admin];

#[derive(Clone, Serialize)]
struct UpiDisplayState {
    status: String,
    shop_name: String,
    upi_id: String,
    amount: f64,
    subtotal: f64,
    tax_amount: f64,
    discount_amount: f64,
    total: f64,
    payment_type: String,
    qr_svg: String,
    items: Vec<Value>,
    customer_name: String,
    receipt_title: String,
    receipt_text: String,
    updated_at: i64,
}

struct AppState {
    db: Mutex<Connection>,
    cfg: RwLock<FastBillConfig>,
    upi: Mutex<UpiDisplayState>,
}

type ApiResult = Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)>;

fn err_resp(status: StatusCode, msg: impl Into<String>) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": msg.into() })))
}

fn ok_json(val: Value) -> ApiResult {
    Ok((StatusCode::OK, Json(val)))
}

fn hash_pin(pin: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(format!("fastbill-pin:{pin}").as_bytes());
    hex::encode(hasher.finalize())
}

fn get_setting(conn: &Connection, key: &str) -> Option<String> {
    conn.query_row(
        "SELECT value FROM settings WHERE key = ?1",
        params![key],
        |r| r.get::<_, String>(0),
    )
    .optional()
    .ok()
    .flatten()
}

fn check_owner_pin(conn: &Connection, pin: Option<&str>) -> Result<(), (StatusCode, Json<Value>)> {
    if let Some(stored) = get_setting(conn, "owner_pin_hash").filter(|s| !s.is_empty()) {
        let hashed = hash_pin(pin.unwrap_or(""));
        if hashed != stored {
            return Err(err_resp(StatusCode::FORBIDDEN, "Invalid Owner PIN"));
        }
    }
    Ok(())
}

fn product_row_to_json(row: &rusqlite::Row<'_>) -> rusqlite::Result<Value> {
    Ok(json!({
        "id": row.get::<_, i64>(0)?,
        "sku": row.get::<_, Option<String>>(1)?,
        "barcode": row.get::<_, Option<String>>(2)?,
        "name": row.get::<_, String>(3)?,
        "category": row.get::<_, Option<String>>(4)?,
        "unit_id": row.get::<_, i64>(5)?,
        "unit": row.get::<_, String>(6)?,
        "purchase_price": row.get::<_, f64>(7)?,
        "sale_price": row.get::<_, f64>(8)?,
        "low_stock_threshold": row.get::<_, f64>(9)?,
        "hsn_code": row.get::<_, Option<String>>(10)?,
        "bin_location": row.get::<_, Option<String>>(11)?,
        "icon": row.get::<_, Option<String>>(12)?,
        "active": row.get::<_, i64>(13)?,
        "quantity": row.get::<_, f64>(14)?,
    }))
}

fn base36_upper(mut n: u64) -> String {
    const CHARS: &[u8] = b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    if n == 0 {
        return "0".to_string();
    }
    let mut buf = Vec::new();
    while n > 0 {
        buf.push(CHARS[(n % 36) as usize]);
        n /= 36;
    }
    buf.reverse();
    String::from_utf8(buf).unwrap_or_default()
}

async fn healthz() -> Json<Value> {
    Json(json!({ "ok": true, "service": "fastbill" }))
}

async fn serve_login() -> Html<&'static str> {
    Html(LOGIN_HTML)
}

async fn serve_pos(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    let db = match state.db.lock() {
        Ok(d) => d,
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };
    if let Err(resp) = require_page_role(&db, &headers, POS_PAGE_ROLES, "POS") {
        return resp;
    }
    Html(POS_HTML).into_response()
}

async fn serve_dashboard(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    let db = match state.db.lock() {
        Ok(d) => d,
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };
    if let Err(resp) = require_page_role(&db, &headers, OWNER_ADMIN_ROLES, "Dashboard") {
        return resp;
    }
    Html(DASHBOARD_HTML).into_response()
}

async fn serve_stock(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    let db = match state.db.lock() {
        Ok(d) => d,
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };
    if let Err(resp) = require_page_role(&db, &headers, STOCK_PAGE_ROLES, "Stock Maintenance") {
        return resp;
    }
    Html(STOCK_HTML).into_response()
}

async fn serve_customer_screen() -> Response {
    // No staff session required: this page is a passive customer-facing display.
    // It only reads /api/upi-display and has no action controls.
    Html(CUSTOMER_SCREEN_HTML).into_response()
}

async fn serve_labels(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    let db = match state.db.lock() {
        Ok(d) => d,
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };
    if let Err(resp) = require_page_role(&db, &headers, STOCK_MANAGE_ROLES, "Barcode Labels") {
        return resp;
    }
    Html(LABELS_HTML).into_response()
}

async fn serve_print(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    let db = match state.db.lock() {
        Ok(d) => d,
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };
    if let Err(resp) = require_page_role(&db, &headers, ALL_ROLES, "A4 Print Center") {
        return resp;
    }
    Html(PRINT_HTML).into_response()
}

async fn serve_users(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    let db = match state.db.lock() {
        Ok(d) => d,
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };
    if let Err(resp) = require_page_role(&db, &headers, ADMIN_ONLY, "Users & Roles") {
        return resp;
    }
    Html(USERS_HTML).into_response()
}

async fn serve_app_js(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    let db = match state.db.lock() {
        Ok(d) => d,
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };
    if authenticate(&db, &headers).is_none() {
        return Redirect::to("/login").into_response();
    }
    (
        [
            (header::CONTENT_TYPE, "application/javascript"),
            (header::CACHE_CONTROL, "no-store"),
        ],
        APP_JS,
    )
        .into_response()
}

// --- Auth & User Management API ---

async fn api_auth_users(State(state): State<Arc<AppState>>) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    let cfg = state.cfg.read().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "cfg lock"))?;
    let mut stmt = db
        .prepare("SELECT username, display_name, role FROM users WHERE active = 1 ORDER BY id")
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let users: Vec<Value> = stmt
        .query_map([], |r| {
            Ok(json!({
                "username": r.get::<_, String>(0)?,
                "display_name": r.get::<_, String>(1)?,
                "role": r.get::<_, String>(2)?,
            }))
        })
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .filter_map(Result::ok)
        .collect();
    ok_json(json!({ "shop_name": cfg.shop_name, "users": users }))
}

#[derive(Deserialize)]
struct LoginReq {
    username: Option<String>,
    pin: Option<String>,
}

async fn api_auth_login(
    State(state): State<Arc<AppState>>,
    Json(body): Json<LoginReq>,
) -> Result<Response, (StatusCode, Json<Value>)> {
    let username = body.username.unwrap_or_default().trim().to_string();
    let pin = body.pin.unwrap_or_default();
    if username.is_empty() || pin.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "username and pin required"));
    }
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    let row: Option<(i64, String, String, String, String)> = db
        .query_row(
            "SELECT id, username, display_name, role, pin_hash FROM users WHERE username = ?1 AND active = 1",
            params![&username],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
        )
        .optional()
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let Some((uid, uname, dname, role_str, pin_hash)) = row else {
        return Err(err_resp(StatusCode::UNAUTHORIZED, "Invalid username or PIN"));
    };
    if hash_user_pin(&pin) != pin_hash {
        return Err(err_resp(StatusCode::UNAUTHORIZED, "Invalid username or PIN"));
    }
    let role = Role::from_str(&role_str)
        .ok_or_else(|| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "invalid role"))?;
    let token = create_session(&db, uid)
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e))?;

    let cookie = format!("{SESSION_COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800");
    let body_json = json!({
        "user": { "id": uid, "username": uname, "display_name": dname, "role": role.as_str() },
        "home": role.default_home(),
    });
    Ok((
        StatusCode::OK,
        [(header::SET_COOKIE, cookie)],
        Json(body_json),
    )
        .into_response())
}

async fn api_auth_logout(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    if let Ok(db) = state.db.lock() {
        if let Some(tok) = extract_session_token(&headers) {
            delete_session(&db, &tok);
        }
    }
    let clear = format!("{SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
    (
        StatusCode::OK,
        [(header::SET_COOKIE, clear)],
        Json(json!({ "ok": true })),
    )
        .into_response()
}

async fn api_auth_me(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    let user = require_api_role(&db, &headers, ALL_ROLES)?;
    ok_json(json!({
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "role": user.role.as_str(),
        "role_label": user.role.label(),
        "home": user.role.default_home(),
    }))
}

async fn api_users_list(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, ADMIN_ONLY)?;
    let mut stmt = db
        .prepare("SELECT id, username, display_name, role, active, created_at FROM users ORDER BY id")
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let rows: Vec<Value> = stmt
        .query_map([], |r| {
            Ok(json!({
                "id": r.get::<_, i64>(0)?,
                "username": r.get::<_, String>(1)?,
                "display_name": r.get::<_, String>(2)?,
                "role": r.get::<_, String>(3)?,
                "active": r.get::<_, i64>(4)?,
                "created_at": r.get::<_, String>(5)?,
            }))
        })
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .filter_map(Result::ok)
        .collect();
    ok_json(Value::Array(rows))
}

async fn api_users_create(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, ADMIN_ONLY)?;
    let username = body.get("username").and_then(|v| v.as_str()).unwrap_or("").trim().to_lowercase();
    let display_name = body.get("display_name").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
    let role_str = body.get("role").and_then(|v| v.as_str()).unwrap_or("");
    let pin = body.get("pin").and_then(|v| v.as_str()).unwrap_or("").trim();

    if username.is_empty() || display_name.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "username and display_name required"));
    }
    if Role::from_str(role_str).is_none() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "invalid role"));
    }
    if pin.len() < 4 || pin.len() > 12 {
        return Err(err_resp(StatusCode::BAD_REQUEST, "PIN must be 4 to 12 characters"));
    }

    db.execute(
        "INSERT INTO users (username, display_name, role, pin_hash, active) VALUES (?1, ?2, ?3, ?4, 1)",
        params![username, display_name, role_str, hash_user_pin(pin)],
    )
    .map_err(|e| {
        let msg = e.to_string();
        let code = if msg.contains("UNIQUE") {
            StatusCode::CONFLICT
        } else {
            StatusCode::INTERNAL_SERVER_ERROR
        };
        err_resp(code, msg)
    })?;

    let uid = db.last_insert_rowid();
    let row = db
        .query_row(
            "SELECT id, username, display_name, role, active, created_at FROM users WHERE id = ?1",
            params![uid],
            |r| {
                Ok(json!({
                    "id": r.get::<_, i64>(0)?,
                    "username": r.get::<_, String>(1)?,
                    "display_name": r.get::<_, String>(2)?,
                    "role": r.get::<_, String>(3)?,
                    "active": r.get::<_, i64>(4)?,
                    "created_at": r.get::<_, String>(5)?,
                }))
            },
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    Ok((StatusCode::CREATED, Json(row)))
}

async fn api_users_update(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, ADMIN_ONLY)?;
    let id_num: i64 = id.parse().unwrap_or(0);

    let mut updates = Vec::new();
    let mut vals: Vec<rusqlite::types::Value> = Vec::new();

    if let Some(v) = body.get("display_name") {
        let d = v.as_str().unwrap_or("").trim().to_string();
        if d.is_empty() {
            return Err(err_resp(StatusCode::BAD_REQUEST, "display_name required"));
        }
        updates.push("display_name = ?".to_string());
        vals.push(rusqlite::types::Value::Text(d));
    }
    if let Some(v) = body.get("role") {
        let r_str = v.as_str().unwrap_or("");
        if Role::from_str(r_str).is_none() {
            return Err(err_resp(StatusCode::BAD_REQUEST, "invalid role"));
        }
        updates.push("role = ?".to_string());
        vals.push(rusqlite::types::Value::Text(r_str.to_string()));
    }
    if let Some(v) = body.get("pin") {
        let pin = v.as_str().unwrap_or("").trim();
        if !pin.is_empty() {
            if pin.len() < 4 || pin.len() > 12 {
                return Err(err_resp(StatusCode::BAD_REQUEST, "PIN must be 4 to 12 characters"));
            }
            updates.push("pin_hash = ?".to_string());
            vals.push(rusqlite::types::Value::Text(hash_user_pin(pin)));
        }
    }
    if let Some(v) = body.get("active") {
        let act = v.as_bool().unwrap_or_else(|| v.as_i64().unwrap_or(0) != 0);
        updates.push("active = ?".to_string());
        vals.push(rusqlite::types::Value::Integer(if act { 1 } else { 0 }));
    }
    if updates.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "no fields to update"));
    }
    vals.push(rusqlite::types::Value::Integer(id_num));
    let sql = format!("UPDATE users SET {} WHERE id = ?", updates.join(", "));
    db.execute(&sql, rusqlite::params_from_iter(vals))
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let row = db
        .query_row(
            "SELECT id, username, display_name, role, active, created_at FROM users WHERE id = ?1",
            params![id_num],
            |r| {
                Ok(json!({
                    "id": r.get::<_, i64>(0)?,
                    "username": r.get::<_, String>(1)?,
                    "display_name": r.get::<_, String>(2)?,
                    "role": r.get::<_, String>(3)?,
                    "active": r.get::<_, i64>(4)?,
                    "created_at": r.get::<_, String>(5)?,
                }))
            },
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    ok_json(row)
}

async fn api_users_delete(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    let actor = require_api_role(&db, &headers, ADMIN_ONLY)?;
    let id_num: i64 = id.parse().unwrap_or(0);
    if actor.id == id_num {
        return Err(err_resp(StatusCode::BAD_REQUEST, "Cannot delete your own account"));
    }
    let uname: Option<String> = db
        .query_row("SELECT username FROM users WHERE id = ?1", params![id_num], |r| r.get(0))
        .optional()
        .unwrap_or(None);
    if uname.as_deref() == Some("admin") {
        return Err(err_resp(StatusCode::BAD_REQUEST, "Cannot delete built-in admin account"));
    }
    let changes = db
        .execute("DELETE FROM users WHERE id = ?1", params![id_num])
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    if changes == 0 {
        return Err(err_resp(StatusCode::NOT_FOUND, "User not found"));
    }
    ok_json(json!({ "success": true }))
}

async fn api_icons() -> Response {
    (
        [
            (header::CONTENT_TYPE, "application/json"),
            (header::CACHE_CONTROL, "public, max-age=3600"),
        ],
        ITEMS_ICONS_JSON,
    )
        .into_response()
}

#[derive(Deserialize)]
struct QrQuery {
    text: Option<String>,
}

async fn api_qr(Query(q): Query<QrQuery>) -> ApiResult {
    let text = q.text.unwrap_or_default();
    if text.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "text query parameter required"));
    }
    let svg = generate_qr_svg(&text, 220).map_err(|e| err_resp(StatusCode::BAD_REQUEST, e))?;
    ok_json(json!({ "svg": svg }))
}

#[derive(Deserialize)]
struct BarcodesReq {
    codes: Option<Vec<Value>>,
    mode: Option<String>,
}

async fn api_barcodes_svg(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<BarcodesReq>,
) -> ApiResult {
    {
        let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
        require_api_role(&db, &headers, STOCK_MANAGE_ROLES)?;
    }
    let codes = body.codes.unwrap_or_default();
    let is_qr = body.mode.as_deref() == Some("qr");
    let mut svgs = serde_json::Map::new();
    for raw in codes {
        let key = match raw {
            Value::String(s) => s.trim().to_string(),
            Value::Number(n) => n.to_string(),
            _ => continue,
        };
        if key.is_empty() || svgs.contains_key(&key) {
            continue;
        }
        if is_qr {
            let svg = generate_qr_label_svg(&key).map_err(|e| err_resp(StatusCode::BAD_REQUEST, e))?;
            svgs.insert(
                key.clone(),
                json!({ "svg": svg, "format": "QR", "normalized": key }),
            );
        } else {
            let res = generate_barcode_svg(&key).map_err(|e| err_resp(StatusCode::BAD_REQUEST, e))?;
            svgs.insert(key, serde_json::to_value(res).unwrap_or(Value::Null));
        }
    }
    ok_json(json!({ "svgs": svgs }))
}

async fn api_upi_display_get(State(state): State<Arc<AppState>>) -> ApiResult {
    // Public read-only endpoint for the passive customer display screen.
    // No session/role required; it exposes only current bill/QR display state.
    let cfg = state.cfg.read().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "cfg lock"))?;
    let upi = state.upi.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "upi lock"))?;
    let mut out = serde_json::to_value(&*upi).unwrap_or(Value::Null);
    if let Some(obj) = out.as_object_mut() {
        // Keep shop name fresh even if config changed after startup.
        obj.insert("shop_name".into(), json!(cfg.shop_name.clone()));
        // Never expose personal details on customer screen.
        obj.insert("customer_name".into(), json!(""));
        let display_total = if upi.total > 0.0 { upi.total } else { upi.amount };
        obj.insert("currency".into(), json!(cfg.currency.clone()));
        obj.insert("amount_in_words".into(), json!(amount_in_words(display_total, &cfg.currency)));
    }
    ok_json(out)
}

#[derive(Deserialize)]
struct UpiDisplayReq {
    status: Option<String>,
    amount: Option<Value>,
    subtotal: Option<Value>,
    tax_amount: Option<Value>,
    discount_amount: Option<Value>,
    total: Option<Value>,
    payment_type: Option<String>,
    items: Option<Vec<Value>>,
    receipt_title: Option<String>,
    receipt_text: Option<String>,
}

fn json_num(v: Option<&Value>) -> f64 {
    v.and_then(|x| x.as_f64().or_else(|| x.as_str().and_then(|s| s.parse().ok())))
        .unwrap_or(0.0)
}

async fn api_upi_display_post(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<UpiDisplayReq>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, POS_WRITE_ROLES)?;
    let cfg = state.cfg.read().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "cfg lock"))?;
    let mut upi = state.upi.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "upi lock"))?;

    let st = match body.status.as_deref() {
        Some("paying") => "paying".to_string(),
        Some("paid") => "paid".to_string(),
        Some("billing") => "billing".to_string(),
        Some("thankyou") => "thankyou".to_string(),
        Some("receipt") => "receipt".to_string(),
        _ => "idle".to_string(),
    };
    let amt = json_num(body.amount.as_ref());
    let total = {
        let t = json_num(body.total.as_ref());
        if t > 0.0 { t } else { amt }
    };
    let subtotal = json_num(body.subtotal.as_ref());
    let tax_amount = json_num(body.tax_amount.as_ref());
    let discount_amount = json_num(body.discount_amount.as_ref());
    let payment_type = body.payment_type.unwrap_or_default();
    let items = body.items.unwrap_or_default();
    // Customer screen must not expose personal details.
    let customer_name = String::new();
    let receipt_title = body.receipt_title.unwrap_or_default().trim().to_string();
    let receipt_text = body
        .receipt_text
        .unwrap_or_default()
        .lines()
        .filter(|line| {
            let t = line.trim_start().to_lowercase();
            !(t.starts_with("customer:") || t.starts_with("phone:"))
        })
        .collect::<Vec<_>>()
        .join("
");
    let upi_id = get_setting(&db, "upi_id").unwrap_or_default().trim().to_string();
    let mut qr_svg = String::new();
    if st == "paying" && total > 0.0 && !upi_id.is_empty() {
        let uri = format!(
            "upi://pay?pa={}&pn={}&am={:.2}&cu=INR",
            urlencoding::encode(&upi_id),
            urlencoding::encode(&cfg.shop_name),
            total
        );
        qr_svg = generate_qr_svg(&uri, 280).map_err(|e| err_resp(StatusCode::BAD_REQUEST, e))?;
    }

    *upi = UpiDisplayState {
        status: st,
        shop_name: cfg.shop_name.clone(),
        upi_id,
        amount: if amt > 0.0 { amt } else { total },
        subtotal,
        tax_amount,
        discount_amount,
        total,
        payment_type,
        qr_svg,
        items,
        customer_name,
        receipt_title,
        receipt_text,
        updated_at: Utc::now().timestamp_millis(),
    };
    ok_json(serde_json::to_value(&*upi).unwrap_or(Value::Null))
}

async fn api_backup(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, OWNER_ADMIN_ROLES)?;
    let res = create_db_backup(&db, None).map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    ok_json(json!({ "file": res.file, "size_bytes": res.size_bytes }))
}

async fn api_backup_download(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Response, (StatusCode, Json<Value>)> {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, OWNER_ADMIN_ROLES)?;
    let res = create_db_backup(&db, None).map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    let data = fs::read(&res.file).map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let fname = format!("fastbill-backup-{}.sqlite", Utc::now().format("%Y-%m-%d"));
    let disp = format!("attachment; filename=\"{fname}\"");
    Ok((
        [
            (header::CONTENT_TYPE, "application/x-sqlite3".to_string()),
            (header::CONTENT_DISPOSITION, disp),
            (header::CONTENT_LENGTH, data.len().to_string()),
        ],
        data,
    )
        .into_response())
}

type ShopProfileRow = (i64, String, Option<String>, Option<String>, Option<String>, String);

async fn api_shop_get(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, ALL_ROLES)?;
    let cfg = state.cfg.read().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "cfg lock"))?;
    let shop_row: Option<ShopProfileRow> = db
        .query_row(
            "SELECT id, name, address, phone, tax_id, currency FROM shop_profile WHERE id = 1",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)),
        )
        .optional()
        .unwrap_or(None);

    let pin_configured = get_setting(&db, "owner_pin_hash")
        .map(|s| !s.is_empty())
        .unwrap_or(false);
    let upi_id = get_setting(&db, "upi_id").unwrap_or_default();

    let mut out = if let Some((id, name, address, phone, tax_id, currency)) = shop_row {
        json!({
            "id": id,
            "name": name,
            "address": address,
            "phone": phone,
            "tax_id": tax_id,
            "currency": currency,
        })
    } else {
        json!({
            "name": cfg.shop_name,
            "currency": cfg.currency,
        })
    };
    if let Some(obj) = out.as_object_mut() {
        obj.insert("shop_name".into(), json!(cfg.shop_name));
        obj.insert("receipt_width".into(), json!(get_receipt_width(&cfg)));
        obj.insert("receipt_header".into(), json!(cfg.receipt_header));
        obj.insert("receipt_footer".into(), json!(cfg.receipt_footer));
        obj.insert("gst_enabled".into(), json!(cfg.gst_enabled));
        obj.insert("tax_rate_percent".into(), json!(cfg.tax_rate_percent));
        obj.insert("tax_name".into(), json!(cfg.tax_name));
        obj.insert("pin_configured".into(), json!(pin_configured));
        obj.insert("upi_id".into(), json!(upi_id));
    }
    ok_json(out)
}

#[derive(Deserialize)]
struct PinVerifyReq {
    pin: Option<String>,
}

async fn api_owner_pin_verify(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<PinVerifyReq>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, ALL_ROLES)?;
    let stored = get_setting(&db, "owner_pin_hash").filter(|s| !s.is_empty());
    if stored.is_none() {
        return ok_json(json!({ "valid": true, "pin_configured": false }));
    }
    check_owner_pin(&db, body.pin.as_deref())?;
    ok_json(json!({ "valid": true, "pin_configured": true }))
}

#[derive(Deserialize)]
struct PinSetReq {
    current_pin: Option<String>,
    new_pin: Option<String>,
}

async fn api_owner_pin_set(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<PinSetReq>,
) -> ApiResult {
    let next = body.new_pin.unwrap_or_default().trim().to_string();
    if next.len() < 4 || next.len() > 12 {
        return Err(err_resp(StatusCode::BAD_REQUEST, "PIN must be 4 to 12 characters"));
    }
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, OWNER_ADMIN_ROLES)?;
    if let Some(stored) = get_setting(&db, "owner_pin_hash").filter(|s| !s.is_empty()) {
        let cur_hash = hash_pin(body.current_pin.as_deref().unwrap_or(""));
        if cur_hash != stored {
            return Err(err_resp(StatusCode::FORBIDDEN, "Current Owner PIN is incorrect"));
        }
    }
    let next_hash = hash_pin(&next);
    db.execute(
        "INSERT INTO settings (key, value) VALUES ('owner_pin_hash', ?1) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![next_hash],
    )
    .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    ok_json(json!({ "success": true, "pin_configured": true }))
}

#[derive(Deserialize)]
struct ShopPostReq {
    shop_name: Option<String>,
    receipt_header: Option<String>,
    receipt_footer: Option<String>,
    receipt_width: Option<Value>,
    upi_id: Option<String>,
    pin: Option<String>,
}

async fn api_shop_post(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<ShopPostReq>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, OWNER_ADMIN_ROLES)?;
    check_owner_pin(&db, body.pin.as_deref())?;

    let name = body.shop_name.unwrap_or_default().trim().to_string();
    if name.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "shop_name is required"));
    }

    let mut cfg = state.cfg.write().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "cfg lock"))?;
    cfg.shop_name = name.clone();
    if let Some(h) = body.receipt_header {
        cfg.receipt_header = h.trim().to_string();
    }
    if let Some(f) = body.receipt_footer {
        cfg.receipt_footer = f.trim().to_string();
    }
    if let Some(rw_val) = body.receipt_width {
        if let Some(rw) = rw_val.as_f64().or_else(|| rw_val.as_str().and_then(|s| s.parse().ok())) {
            let rounded = rw.round() as i64;
            if (24..=80).contains(&rounded) {
                cfg.receipt_width = rounded;
            }
        }
    }
    save_config(&cfg).map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e))?;

    db.execute("UPDATE shop_profile SET name = ?1 WHERE id = 1", params![name])
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    if let Some(u) = body.upi_id {
        db.execute(
            "INSERT INTO settings (key, value) VALUES ('upi_id', ?1) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![u.trim()],
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    }
    let saved_upi = get_setting(&db, "upi_id").unwrap_or_default();
    ok_json(json!({
        "shop_name": cfg.shop_name,
        "receipt_width": get_receipt_width(&cfg),
        "receipt_header": cfg.receipt_header,
        "receipt_footer": cfg.receipt_footer,
        "upi_id": saved_upi,
    }))
}

async fn api_printers_get(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult {
    {
        let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
        require_api_role(&db, &headers, ALL_ROLES)?;
    }
    let cfg = state.cfg.read().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "cfg lock"))?;
    ok_json(json!({
        "configured": cfg.printer_path,
        "devices": list_available_printers(),
    }))
}

#[derive(Deserialize)]
struct PrinterPostReq {
    printer_path: Option<String>,
}

async fn api_printer_post(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<PrinterPostReq>,
) -> ApiResult {
    {
        let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
        require_api_role(&db, &headers, OWNER_ADMIN_ROLES)?;
    }
    let mut cfg = state.cfg.write().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "cfg lock"))?;
    let val = body
        .printer_path
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    cfg.printer_path = match val.as_deref() {
        Some("none") | None => None,
        Some(v) => Some(v.to_string()),
    };
    save_config(&cfg).map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    ok_json(json!({ "printer_path": cfg.printer_path }))
}

#[derive(Deserialize)]
struct PrintPostReq {
    text: Option<String>,
    device: Option<String>,
}

async fn api_print_post(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<PrintPostReq>,
) -> ApiResult {
    {
        let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
        require_api_role(&db, &headers, POS_WRITE_ROLES)?;
    }
    let target = {
        let cfg = state.cfg.read().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "cfg lock"))?;
        body.device
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from)
            .or_else(|| cfg.printer_path.clone())
            .unwrap_or_default()
    };
    if target.is_empty() || target == "none" {
        return Err(err_resp(StatusCode::BAD_REQUEST, "no thermal printer configured"));
    }
    let text = body.text.unwrap_or_default();
    if text.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "receipt text required"));
    }
    let target_clone = target.clone();
    tokio::task::spawn_blocking(move || print_escpos_receipt(&text, &target_clone))
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    ok_json(json!({ "ok": true, "target": target }))
}

#[derive(Deserialize)]
struct GstConfigReq {
    gst_enabled: Option<bool>,
    tax_rate_percent: Option<Value>,
}

async fn api_config_gst(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<GstConfigReq>,
) -> ApiResult {
    {
        let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
        require_api_role(&db, &headers, OWNER_ADMIN_ROLES)?;
    }
    let mut cfg = state.cfg.write().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "cfg lock"))?;
    if let Some(enabled) = body.gst_enabled {
        cfg.gst_enabled = enabled;
    }
    if let Some(rate_val) = body.tax_rate_percent {
        let rate = rate_val
            .as_f64()
            .or_else(|| rate_val.as_str().and_then(|s| s.parse().ok()))
            .ok_or_else(|| err_resp(StatusCode::BAD_REQUEST, "tax_rate_percent must be between 0 and 100"))?;
        if !rate.is_finite() || !(0.0..=100.0).contains(&rate) {
            return Err(err_resp(StatusCode::BAD_REQUEST, "tax_rate_percent must be between 0 and 100"));
        }
        cfg.tax_rate_percent = rate;
    }
    save_config(&cfg).map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    ok_json(json!({
        "gst_enabled": cfg.gst_enabled,
        "tax_rate_percent": cfg.tax_rate_percent,
        "tax_name": cfg.tax_name,
    }))
}

async fn api_products_next_barcode(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, STOCK_MANAGE_ROLES)?;
    let code = next_unique_barcode(&db, None).map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    ok_json(json!({ "barcode": code }))
}

async fn api_products_generate_barcodes(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult {
    let mut db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, STOCK_MANAGE_ROLES)?;
    let ids: Vec<i64> = {
        let mut stmt = db
            .prepare("SELECT id FROM products WHERE barcode IS NULL OR TRIM(barcode) = '' ORDER BY id")
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        let mapped = stmt
            .query_map([], |r| r.get::<_, i64>(0))
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        mapped.filter_map(Result::ok).collect()
    };
    let count = ids.len();
    let tx = db.transaction().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    for id in ids {
        let code = next_unique_barcode(&tx, Some(id))
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e))?;
        tx.execute("UPDATE products SET barcode = ?1 WHERE id = ?2", params![code, id])
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    }
    tx.commit().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    ok_json(json!({ "updated": count }))
}

#[derive(Deserialize)]
struct ProductsQuery {
    search: Option<String>,
    include_inactive: Option<String>,
    limit: Option<usize>,
}

async fn api_products_list(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<ProductsQuery>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, ALL_ROLES)?;
    let search = q.search.unwrap_or_default().trim().to_string();
    let include_inactive = q.include_inactive.as_deref() == Some("1");
    let active_where = if include_inactive { "1 = 1" } else { "p.active = 1" };
    let limit = q.limit.unwrap_or(200).clamp(1, 10000);

    let rows: Vec<Value> = if !search.is_empty() {
        let like = format!("%{search}%");
        let sql = format!(
            "{PRODUCT_SELECT} WHERE {active_where} AND (p.name LIKE ?1 OR p.sku LIKE ?2 OR p.barcode LIKE ?3) ORDER BY CASE WHEN LOWER(COALESCE(p.barcode, '')) = LOWER(?4) OR LOWER(COALESCE(p.sku, '')) = LOWER(?5) THEN 0 ELSE 1 END, p.name LIMIT 50"
        );
        let mut stmt = db.prepare(&sql).map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        let mapped = stmt
            .query_map(params![&like, &like, &like, &search, &search], product_row_to_json)
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        mapped.filter_map(Result::ok).collect()
    } else {
        let sql = format!("{PRODUCT_SELECT} WHERE {active_where} ORDER BY p.name LIMIT {limit}");
        let mut stmt = db.prepare(&sql).map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        let mapped = stmt
            .query_map([], product_row_to_json)
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        mapped.filter_map(Result::ok).collect()
    };
    ok_json(Value::Array(rows))
}

fn val_to_f64(v: Option<&Value>) -> f64 {
    v.and_then(|x| x.as_f64().or_else(|| x.as_str().and_then(|s| s.parse().ok())))
        .unwrap_or(0.0)
}

async fn api_products_create(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, STOCK_MANAGE_ROLES)?;
    let name = body
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    if name.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "name required"));
    }

    let clean_sku = body
        .get("sku")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let clean_barcode: Option<String> = match body.get("barcode") {
        Some(Value::Bool(false)) => None,
        Some(Value::String(s)) if !s.trim().is_empty() => Some(s.trim().to_string()),
        _ => Some(next_unique_barcode(&db, None).map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e))?),
    };

    let unit_name = body
        .get("unit")
        .and_then(|v| v.as_str())
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("piece");

    let unit_id: Option<i64> = db
        .query_row("SELECT id FROM units WHERE name = ?1", params![unit_name], |r| r.get(0))
        .optional()
        .unwrap_or(None);
    let unit_id = unit_id.ok_or_else(|| err_resp(StatusCode::BAD_REQUEST, format!("unknown unit: {unit_name}")))?;

    if let Some(ref sku) = clean_sku {
        let exists: bool = db
            .query_row("SELECT EXISTS(SELECT 1 FROM products WHERE sku = ?1)", params![sku], |r| r.get(0))
            .unwrap_or(false);
        if exists {
            return Err(err_resp(StatusCode::CONFLICT, "product with this SKU already exists"));
        }
    }
    if let Some(ref bc) = clean_barcode {
        let exists: bool = db
            .query_row("SELECT EXISTS(SELECT 1 FROM products WHERE barcode = ?1)", params![bc], |r| r.get(0))
            .unwrap_or(false);
        if exists {
            return Err(err_resp(StatusCode::CONFLICT, "product with this barcode already exists"));
        }
    }

    let category = body.get("category").and_then(|v| v.as_str()).filter(|s| !s.is_empty());
    let purchase_price = val_to_f64(body.get("purchase_price"));
    let sale_price = val_to_f64(body.get("sale_price"));
    let low_stock = val_to_f64(body.get("low_stock_threshold"));
    let hsn_code = body.get("hsn_code").and_then(|v| v.as_str()).filter(|s| !s.is_empty());
    let bin_location = body.get("bin_location").and_then(|v| v.as_str()).filter(|s| !s.is_empty());
    let icon = body.get("icon").and_then(|v| v.as_str()).filter(|s| !s.is_empty());
    let initial_stock = val_to_f64(body.get("initial_stock"));

    db.execute(
        "INSERT INTO products (sku, barcode, name, category, unit_id, purchase_price, sale_price, low_stock_threshold, hsn_code, bin_location, icon, active) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 1)",
        params![
            clean_sku,
            clean_barcode,
            name,
            category,
            unit_id,
            purchase_price,
            sale_price,
            low_stock,
            hsn_code,
            bin_location,
            icon
        ],
    )
    .map_err(|e| {
        let msg = e.to_string();
        let code = if msg.contains("UNIQUE") {
            StatusCode::CONFLICT
        } else {
            StatusCode::INTERNAL_SERVER_ERROR
        };
        err_resp(code, msg)
    })?;

    let product_id = db.last_insert_rowid();
    db.execute(
        "INSERT OR IGNORE INTO stock (product_id, quantity, updated_at) VALUES (?1, ?2, datetime('now'))",
        params![product_id, initial_stock],
    )
    .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let sql = format!("{PRODUCT_SELECT} WHERE p.id = ?1");
    let row = db
        .query_row(&sql, params![product_id], product_row_to_json)
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    Ok((StatusCode::CREATED, Json(row)))
}

async fn api_products_update(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, STOCK_MANAGE_ROLES)?;
    let mut updates: Vec<String> = Vec::new();
    let mut vals: Vec<rusqlite::types::Value> = Vec::new();

    if let Some(v) = body.get("sku") {
        updates.push("sku = ?".to_string());
        let s = v.as_str().map(|x| x.trim().to_string()).filter(|x| !x.is_empty());
        vals.push(s.map(rusqlite::types::Value::Text).unwrap_or(rusqlite::types::Value::Null));
    }
    if let Some(v) = body.get("barcode") {
        updates.push("barcode = ?".to_string());
        let s = v.as_str().map(|x| x.trim().to_string()).filter(|x| !x.is_empty());
        vals.push(s.map(rusqlite::types::Value::Text).unwrap_or(rusqlite::types::Value::Null));
    }
    if let Some(v) = body.get("name") {
        let clean = v.as_str().unwrap_or("").trim().to_string();
        if clean.is_empty() {
            return Err(err_resp(StatusCode::BAD_REQUEST, "name required"));
        }
        updates.push("name = ?".to_string());
        vals.push(rusqlite::types::Value::Text(clean));
    }
    if let Some(v) = body.get("category") {
        updates.push("category = ?".to_string());
        vals.push(
            v.as_str()
                .map(|s| rusqlite::types::Value::Text(s.to_string()))
                .unwrap_or(rusqlite::types::Value::Null),
        );
    }
    if let Some(v) = body.get("unit") {
        let uname = v.as_str().unwrap_or("");
        let uid: Option<i64> = db
            .query_row("SELECT id FROM units WHERE name = ?1", params![uname], |r| r.get(0))
            .optional()
            .unwrap_or(None);
        let uid = uid.ok_or_else(|| err_resp(StatusCode::BAD_REQUEST, format!("unknown unit: {uname}")))?;
        updates.push("unit_id = ?".to_string());
        vals.push(rusqlite::types::Value::Integer(uid));
    }
    for col in ["purchase_price", "sale_price", "low_stock_threshold"] {
        if let Some(v) = body.get(col) {
            if !v.is_null() {
                let n = v
                    .as_f64()
                    .or_else(|| v.as_str().and_then(|s| s.parse().ok()))
                    .ok_or_else(|| err_resp(StatusCode::BAD_REQUEST, format!("{col} must be a non-negative number")))?;
                if !n.is_finite() || n < 0.0 {
                    return Err(err_resp(StatusCode::BAD_REQUEST, format!("{col} must be a non-negative number")));
                }
                updates.push(format!("{col} = ?"));
                vals.push(rusqlite::types::Value::Real(n));
            }
        }
    }
    if let Some(v) = body.get("hsn_code") {
        updates.push("hsn_code = ?".to_string());
        vals.push(
            v.as_str()
                .map(|s| rusqlite::types::Value::Text(s.to_string()))
                .unwrap_or(rusqlite::types::Value::Null),
        );
    }
    if let Some(v) = body.get("bin_location") {
        updates.push("bin_location = ?".to_string());
        vals.push(
            v.as_str()
                .map(|s| rusqlite::types::Value::Text(s.to_string()))
                .unwrap_or(rusqlite::types::Value::Null),
        );
    }
    if let Some(v) = body.get("icon") {
        updates.push("icon = ?".to_string());
        let s = v.as_str().filter(|x| !x.is_empty()).map(String::from);
        vals.push(s.map(rusqlite::types::Value::Text).unwrap_or(rusqlite::types::Value::Null));
    }
    if let Some(v) = body.get("active") {
        let act = v.as_bool().unwrap_or_else(|| v.as_i64().unwrap_or(0) != 0);
        updates.push("active = ?".to_string());
        vals.push(rusqlite::types::Value::Integer(if act { 1 } else { 0 }));
    }

    if updates.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "no fields to update"));
    }
    let id_num: i64 = id.parse().unwrap_or(0);
    vals.push(rusqlite::types::Value::Integer(id_num));

    let sql = format!("UPDATE products SET {} WHERE id = ?", updates.join(", "));
    db.execute(&sql, rusqlite::params_from_iter(vals))
        .map_err(|e| {
            let msg = e.to_string();
            let code = if msg.contains("UNIQUE") {
                StatusCode::CONFLICT
            } else {
                StatusCode::INTERNAL_SERVER_ERROR
            };
            err_resp(code, msg)
        })?;

    let sel_sql = format!("{PRODUCT_SELECT} WHERE p.id = ?1");
    let row = db
        .query_row(&sel_sql, params![id_num], product_row_to_json)
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    ok_json(row)
}

async fn api_products_delete(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> ApiResult {
    let mut db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, STOCK_MANAGE_ROLES)?;
    let id_num: i64 = id.parse().unwrap_or(0);
    let cnt: i64 = db
        .query_row(
            "SELECT COUNT(*) FROM sale_items WHERE product_id = ?1",
            params![id_num],
            |r| r.get(0),
        )
        .unwrap_or(0);
    if cnt > 0 {
        return Err(err_resp(
            StatusCode::BAD_REQUEST,
            "Cannot delete product with existing sales. Set active = false instead.",
        ));
    }
    let tx = db.transaction().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.execute("UPDATE purchase_items SET product_id = NULL WHERE product_id = ?1", params![id_num])
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.execute("DELETE FROM stock_movements WHERE product_id = ?1", params![id_num])
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.execute("DELETE FROM stock WHERE product_id = ?1", params![id_num])
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let changes = tx
        .execute("DELETE FROM products WHERE id = ?1", params![id_num])
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    if changes == 0 {
        return Err(err_resp(StatusCode::NOT_FOUND, "Product not found"));
    }
    tx.commit().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    ok_json(json!({ "success": true, "message": "Product deleted" }))
}

async fn api_scale_weigh(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult {
    {
        let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
        require_api_role(&db, &headers, POS_WRITE_ROLES)?;
    }
    let (port, baud, mult) = {
        let cfg = state.cfg.read().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "cfg lock"))?;
        let Some(ref p) = cfg.scale_port else {
            return Err(err_resp(StatusCode::BAD_REQUEST, "scale not configured"));
        };
        (p.clone(), cfg.scale_baud, cfg.scale_unit_multiplier)
    };
    let w = tokio::task::spawn_blocking(move || test_scale_port(&port, baud))
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    let w_num: f64 = w.parse().unwrap_or(0.0);
    let kg = w_num / mult;
    let unit = if (mult - 1000.0).abs() < f64::EPSILON {
        "g"
    } else {
        "kg"
    };
    ok_json(json!({ "weight_raw": w, "weight_kg": kg, "unit": unit }))
}

#[derive(Deserialize)]
struct SalesQuery {
    search: Option<String>,
    date: Option<String>,
    from: Option<String>,
    to: Option<String>,
    limit: Option<usize>,
}

async fn api_sales_list(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<SalesQuery>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, POS_PAGE_ROLES)?;
    let search = q.search.unwrap_or_default().trim().to_string();
    let date = q.date.unwrap_or_default().trim().to_string();
    let from = q.from.unwrap_or_default().trim().to_string();
    let to = q.to.unwrap_or_default().trim().to_string();
    let limit = q.limit.unwrap_or(100).clamp(1, 2000);

    let mut wheres = Vec::new();
    let mut vals: Vec<rusqlite::types::Value> = Vec::new();
    if !date.is_empty() {
        wheres.push("date(s.created_at) = ?".to_string());
        vals.push(rusqlite::types::Value::Text(date));
    }
    if !from.is_empty() {
        wheres.push("date(s.created_at) >= ?".to_string());
        vals.push(rusqlite::types::Value::Text(from));
    }
    if !to.is_empty() {
        wheres.push("date(s.created_at) <= ?".to_string());
        vals.push(rusqlite::types::Value::Text(to));
    }
    if !search.is_empty() {
        wheres.push("(s.invoice_no LIKE ? OR COALESCE(c.name, '') LIKE ? OR COALESCE(c.phone, '') LIKE ?)".to_string());
        let like = format!("%{search}%");
        vals.push(rusqlite::types::Value::Text(like.clone()));
        vals.push(rusqlite::types::Value::Text(like.clone()));
        vals.push(rusqlite::types::Value::Text(like));
    }
    let where_clause = if wheres.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", wheres.join(" AND "))
    };
    let sql = format!(
        "SELECT s.id, s.invoice_no, s.customer_id, c.name AS customer_name, s.subtotal, s.tax_amount, s.discount_amount, s.total, s.payment_type, s.created_at FROM sales s LEFT JOIN customers c ON c.id = s.customer_id {where_clause} ORDER BY s.id DESC LIMIT {limit}"
    );
    let mut stmt = db.prepare(&sql).map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let rows: Vec<Value> = stmt
        .query_map(rusqlite::params_from_iter(vals), |r| {
            Ok(json!({
                "id": r.get::<_, i64>(0)?,
                "invoice_no": r.get::<_, String>(1)?,
                "customer_id": r.get::<_, Option<i64>>(2)?,
                "customer_name": r.get::<_, Option<String>>(3)?,
                "subtotal": r.get::<_, f64>(4)?,
                "tax_amount": r.get::<_, f64>(5)?,
                "discount_amount": r.get::<_, f64>(6)?,
                "total": r.get::<_, f64>(7)?,
                "payment_type": r.get::<_, String>(8)?,
                "created_at": r.get::<_, String>(9)?,
            }))
        })
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .filter_map(Result::ok)
        .collect();
    ok_json(Value::Array(rows))
}

async fn api_sales_get(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, POS_PAGE_ROLES)?;
    let cfg = state.cfg.read().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "cfg lock"))?;

    let sale = db
        .query_row(
            "SELECT s.id, s.invoice_no, s.customer_id, s.cashier, s.subtotal, s.tax_amount, s.total, s.payment_type, s.amount_tendered, s.change_due, s.discount_type, s.discount_value, s.discount_amount, s.round_off, s.created_at, c.name, c.phone FROM sales s LEFT JOIN customers c ON c.id = s.customer_id WHERE s.id = ?1 OR s.invoice_no = ?2",
            params![&id, &id],
            |r| {
                Ok(json!({
                    "id": r.get::<_, i64>(0)?,
                    "invoice_no": r.get::<_, String>(1)?,
                    "customer_id": r.get::<_, Option<i64>>(2)?,
                    "cashier": r.get::<_, Option<String>>(3)?,
                    "subtotal": r.get::<_, f64>(4)?,
                    "tax_amount": r.get::<_, f64>(5)?,
                    "total": r.get::<_, f64>(6)?,
                    "payment_type": r.get::<_, String>(7)?,
                    "amount_tendered": r.get::<_, f64>(8)?,
                    "change_due": r.get::<_, f64>(9)?,
                    "discount_type": r.get::<_, Option<String>>(10)?,
                    "discount_value": r.get::<_, Option<f64>>(11)?,
                    "discount_amount": r.get::<_, f64>(12)?,
                    "round_off": r.get::<_, f64>(13)?,
                    "created_at": r.get::<_, String>(14)?,
                    "customer_name": r.get::<_, Option<String>>(15)?,
                    "customer_phone": r.get::<_, Option<String>>(16)?,
                }))
            },
        )
        .optional()
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let Some(sale) = sale else {
        return Err(err_resp(StatusCode::NOT_FOUND, "invoice not found"));
    };
    let sale_id = sale["id"].as_i64().unwrap_or(0);

    let mut item_stmt = db
        .prepare("SELECT si.id, si.product_id, si.sku, si.name, si.unit, si.quantity, si.weight, si.unit_price, si.line_total, si.tax_amount, p.hsn_code FROM sale_items si LEFT JOIN products p ON p.id = si.product_id WHERE si.sale_id = ?1 ORDER BY si.id")
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let mut receipt_items = Vec::new();
    let items: Vec<Value> = item_stmt
        .query_map(params![sale_id], |r| {
            let name: String = r.get(3)?;
            let unit: String = r.get(4)?;
            let quantity: f64 = r.get(5)?;
            let weight: Option<f64> = r.get(6)?;
            let line_total: f64 = r.get(8)?;
            receipt_items.push(ReceiptItem {
                name: name.clone(),
                unit: unit.clone(),
                quantity,
                weight,
                line_total,
            });
            Ok(json!({
                "id": r.get::<_, i64>(0)?,
                "product_id": r.get::<_, Option<i64>>(1)?,
                "sku": r.get::<_, Option<String>>(2)?,
                "name": name,
                "unit": unit,
                "quantity": quantity,
                "weight": weight,
                "unit_price": r.get::<_, f64>(7)?,
                "line_total": line_total,
                "tax_amount": r.get::<_, f64>(9)?,
                "hsn_code": r.get::<_, Option<String>>(10)?,
            }))
        })
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .filter_map(Result::ok)
        .collect();

    let mut pmt_stmt = db
        .prepare("SELECT id, type, amount, created_at FROM payments WHERE sale_id = ?1 ORDER BY id")
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let payments: Vec<Value> = pmt_stmt
        .query_map(params![sale_id], |r| {
            Ok(json!({
                "id": r.get::<_, i64>(0)?,
                "type": r.get::<_, String>(1)?,
                "amount": r.get::<_, f64>(2)?,
                "created_at": r.get::<_, String>(3)?,
            }))
        })
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .filter_map(Result::ok)
        .collect();

    let pmt_str = if payments.is_empty() {
        sale["payment_type"].as_str().unwrap_or("cash").to_string()
    } else if payments.len() == 1 {
        payments[0]["type"].as_str().unwrap_or("cash").to_string()
    } else {
        payments
            .iter()
            .map(|p| {
                format!(
                    "{}:{:.2}",
                    p["type"].as_str().unwrap_or(""),
                    p["amount"].as_f64().unwrap_or(0.0)
                )
            })
            .collect::<Vec<_>>()
            .join(" | ")
    };

    let inv = sale["invoice_no"].as_str().unwrap_or("");
    let created = sale["created_at"].as_str().unwrap_or("");
    let date_slice: String = created.chars().take(16).collect();
    let receipt = generate_receipt(
        inv,
        &cfg,
        &receipt_items,
        sale["subtotal"].as_f64().unwrap_or(0.0),
        sale["tax_amount"].as_f64().unwrap_or(0.0),
        sale["total"].as_f64().unwrap_or(0.0),
        &pmt_str,
        sale["discount_amount"].as_f64().unwrap_or(0.0),
        Some(&date_slice),
        Some(sale["amount_tendered"].as_f64().unwrap_or(0.0)),
        Some(sale["change_due"].as_f64().unwrap_or(0.0)),
        Some(sale["round_off"].as_f64().unwrap_or(0.0)),
        sale["customer_name"].as_str(),
        sale["customer_phone"].as_str(),
        sale["cashier"].as_str(),
    );

    let words = amount_in_words(sale["total"].as_f64().unwrap_or(0.0), &cfg.currency);
    ok_json(json!({ "sale": sale, "items": items, "payments": payments, "receipt": receipt, "amount_in_words": words }))
}

async fn api_sales_create(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> ApiResult {
    let mut db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    let actor = require_api_role(&db, &headers, POS_WRITE_ROLES)?;
    let cfg = state.cfg.read().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "cfg lock"))?;

    let items = body
        .get("items")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    if items.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "empty cart"));
    }
    let payments = body
        .get("payments")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    if payments.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "at least one payment required"));
    }

    let inv = format!("INV-{}", base36_upper(Utc::now().timestamp_millis() as u64));
    let mut subtotal = 0.0_f64;
    let mut tax = 0.0_f64;
    let mut total = 0.0_f64;

    struct LineCalc {
        product_id: Option<i64>,
        sku: Option<String>,
        name: String,
        unit: String,
        quantity: f64,
        weight: Option<f64>,
        unit_price: f64,
        line_total: f64,
        tax_amount: f64,
    }

    let mut line_items = Vec::with_capacity(items.len());
    for it in &items {
        let qty = val_to_f64(it.get("quantity"));
        let unit_price = val_to_f64(it.get("unit_price"));
        let lt = qty * unit_price;
        let t = if cfg.gst_enabled {
            lt * (cfg.tax_rate_percent / 100.0)
        } else {
            0.0
        };
        subtotal += lt;
        tax += t;
        total += lt + t;
        line_items.push(LineCalc {
            product_id: it.get("product_id").and_then(|v| v.as_i64()),
            sku: it.get("sku").and_then(|v| v.as_str()).map(String::from),
            name: it.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string(),
            unit: it.get("unit").and_then(|v| v.as_str()).unwrap_or("piece").to_string(),
            quantity: qty,
            weight: it.get("weight").and_then(|v| v.as_f64()),
            unit_price,
            line_total: lt,
            tax_amount: t,
        });
    }

    let discount_type = body.get("discount_type").and_then(|v| v.as_str()).map(String::from);
    let discount_value = body.get("discount_value").and_then(|v| v.as_f64());
    let mut discount = 0.0_f64;
    if discount_type.as_deref() == Some("percentage") {
        if let Some(dv) = discount_value {
            discount = total * (dv / 100.0);
        }
    } else if discount_type.as_deref() == Some("fixed") {
        if let Some(dv) = discount_value {
            discount = dv;
        }
    }
    if discount > total {
        discount = total;
    }
    let raw_total = (total - discount).max(0.0);
    total = raw_total.round();
    let round_off = ((total - raw_total) * 100.0).round() / 100.0;

    let total_paid: f64 = payments.iter().map(|p| val_to_f64(p.get("amount"))).sum();
    let req_tendered = body
        .get("amount_tendered")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0);
    let base_tendered = if req_tendered > 0.0 {
        req_tendered
    } else if total_paid > 0.0 {
        total_paid
    } else {
        total
    };
    let tendered = total.max(base_tendered);
    let change = ((tendered - total).max(0.0) * 100.0).round() / 100.0;

    let customer_id = body.get("customer_id").and_then(|v| v.as_i64());
    let first_pmt_type = payments[0]
        .get("type")
        .and_then(|v| v.as_str())
        .unwrap_or("cash");

    let tx = db.transaction().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.execute(
        "INSERT INTO sales (invoice_no, customer_id, cashier, subtotal, tax_amount, total, payment_type, amount_tendered, change_due, discount_type, discount_value, discount_amount, round_off) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            inv,
            customer_id,
            actor.username,
            subtotal,
            tax,
            total,
            first_pmt_type,
            tendered,
            change,
            discount_type,
            discount_value,
            discount,
            round_off
        ],
    )
    .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let sale_id = tx.last_insert_rowid();

    for it in &line_items {
        tx.execute(
            "INSERT INTO sale_items (sale_id, product_id, sku, name, unit, quantity, weight, unit_price, line_total, tax_amount) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                sale_id,
                it.product_id,
                it.sku,
                it.name,
                it.unit,
                it.quantity,
                it.weight,
                it.unit_price,
                it.line_total,
                it.tax_amount
            ],
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

        if let Some(pid) = it.product_id {
            tx.execute(
                "UPDATE stock SET quantity = quantity - ?1, updated_at = datetime('now') WHERE product_id = ?2",
                params![it.quantity, pid],
            )
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
            tx.execute(
                "INSERT INTO stock_movements (product_id, change_qty, reason, reference_id) VALUES (?1, ?2, 'sale', ?3)",
                params![pid, -it.quantity, sale_id.to_string()],
            )
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        }
    }

    for p in &payments {
        let p_type = p.get("type").and_then(|v| v.as_str()).unwrap_or("cash");
        let p_amt = val_to_f64(p.get("amount"));
        tx.execute(
            "INSERT INTO payments (sale_id, type, amount) VALUES (?1, ?2, ?3)",
            params![sale_id, p_type, p_amt],
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    }

    if let Some(cid) = customer_id {
        if let Some(credit_pmt) = payments.iter().find(|p| p.get("type").and_then(|v| v.as_str()) == Some("credit")) {
            let credit_amt = val_to_f64(credit_pmt.get("amount"));
            let cur_bal: Option<f64> = tx
                .query_row("SELECT credit_balance FROM customers WHERE id = ?1", params![cid], |r| r.get(0))
                .optional()
                .unwrap_or(None);
            if let Some(bal) = cur_bal {
                let new_bal = bal + credit_amt;
                tx.execute(
                    "UPDATE customers SET credit_balance = ?1 WHERE id = ?2",
                    params![new_bal, cid],
                )
                .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
                tx.execute(
                    "INSERT INTO customer_credit_ledger (customer_id, sale_id, amount, type, note) VALUES (?1, ?2, ?3, 'charge', ?4)",
                    params![cid, sale_id, credit_amt, format!("Credit sale {inv}")],
                )
                .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
            }
        }
    }

    tx.commit().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let pmt_summary = if payments.len() == 1 {
        first_pmt_type.to_string()
    } else {
        payments
            .iter()
            .map(|p| {
                format!(
                    "{}:{:.2}",
                    p.get("type").and_then(|v| v.as_str()).unwrap_or(""),
                    val_to_f64(p.get("amount"))
                )
            })
            .collect::<Vec<_>>()
            .join(" | ")
    };

    let receipt_items: Vec<ReceiptItem> = line_items
        .into_iter()
        .map(|it| ReceiptItem {
            name: it.name,
            unit: it.unit,
            quantity: it.quantity,
            weight: it.weight,
            line_total: it.line_total,
        })
        .collect();

    // Resolve customer name/phone for receipt header
    let (customer_name_opt, customer_phone_opt) = if let Some(cid) = customer_id {
        match db.query_row(
            "SELECT name, phone FROM customers WHERE id = ?1",
            params![cid],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?)),
        ) {
            Ok((name, phone)) => (Some(name), phone),
            Err(_) => (None, None),
        }
    } else {
        (None, None)
    };
    let customer_name = customer_name_opt.as_deref();
    let customer_phone = customer_phone_opt.as_deref();

    let receipt = generate_receipt(
        &inv,
        &cfg,
        &receipt_items,
        subtotal,
        tax,
        total,
        &pmt_summary,
        discount,
        None,
        Some(tendered),
        Some(change),
        Some(round_off),
        customer_name,
        customer_phone,
        Some(&actor.username),
    );

    ok_json(json!({
        "sale_id": sale_id,
        "invoice_no": inv,
        "total": total,
        "amount_in_words": amount_in_words(total, &cfg.currency),
        "discount": discount,
        "round_off": round_off,
        "amount_tendered": tendered,
        "change_due": change,
        "receipt": receipt,
        "payments": payments,
    }))
}

#[derive(Deserialize)]
struct DeletePinReq {
    pin: Option<String>,
}

async fn api_sales_delete(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    body: Option<Json<DeletePinReq>>,
) -> ApiResult {
    let mut db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, OWNER_ADMIN_ROLES)?;
    let pin = body.and_then(|b| b.0.pin);
    check_owner_pin(&db, pin.as_deref())?;

    let id_num: i64 = id.parse().unwrap_or(0);
    let sale_info: Option<(i64, Option<i64>)> = db
        .query_row(
            "SELECT id, customer_id FROM sales WHERE id = ?1",
            params![id_num],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()
        .unwrap_or(None);
    let Some((sale_id, customer_id)) = sale_info else {
        return Err(err_resp(StatusCode::NOT_FOUND, "Invoice not found"));
    };

    let items: Vec<(Option<i64>, f64)> = {
        let mut stmt = db
            .prepare("SELECT product_id, quantity FROM sale_items WHERE sale_id = ?1")
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        let mapped = stmt
            .query_map(params![sale_id], |r| Ok((r.get(0)?, r.get(1)?)))
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        mapped.filter_map(Result::ok).collect()
    };

    let credit_paid: f64 = {
        let mut stmt = db
            .prepare("SELECT type, amount FROM payments WHERE sale_id = ?1")
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        let mapped = stmt
            .query_map(params![sale_id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?)))
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        mapped
            .filter_map(Result::ok)
            .filter(|(t, _)| t == "credit")
            .map(|(_, a)| a)
            .sum()
    };

    let tx = db.transaction().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    for (pid_opt, qty) in items {
        if let Some(pid) = pid_opt {
            tx.execute(
                "UPDATE stock SET quantity = quantity + ?1, updated_at = datetime('now') WHERE product_id = ?2",
                params![qty, pid],
            )
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
            tx.execute(
                "INSERT INTO stock_movements (product_id, change_qty, reason, reference_id) VALUES (?1, ?2, 'void', ?3)",
                params![pid, qty, sale_id.to_string()],
            )
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        }
    }
    if let Some(cid) = customer_id {
        if credit_paid > 0.0 {
            tx.execute(
                "UPDATE customers SET credit_balance = credit_balance - ?1 WHERE id = ?2",
                params![credit_paid, cid],
            )
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        }
        tx.execute(
            "DELETE FROM customer_credit_ledger WHERE sale_id = ?1",
            params![sale_id],
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    }
    tx.execute("DELETE FROM payments WHERE sale_id = ?1", params![sale_id])
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.execute("DELETE FROM sales WHERE id = ?1", params![sale_id])
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.commit().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    ok_json(json!({ "success": true, "message": "Receipt deleted" }))
}

#[derive(Deserialize)]
struct CsvImportReq {
    csv: Option<String>,
}

async fn api_import_csv(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<CsvImportReq>,
) -> ApiResult {
    let csv = body.csv.unwrap_or_default();
    if csv.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "csv field required"));
    }
    let mut db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, STOCK_MANAGE_ROLES)?;
    let res = import_products_from_csv(&mut db, &csv)
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    if res.total == 0 {
        return Err(err_resp(StatusCode::BAD_REQUEST, "no data rows"));
    }
    ok_json(json!({ "imported": res.imported, "skipped": res.skipped, "total": res.total }))
}

async fn api_customers_list(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, POS_PAGE_ROLES)?;
    let mut stmt = db
        .prepare("SELECT id, name, phone, address, tax_id, credit_limit, credit_balance, active, created_at FROM customers WHERE active = 1 ORDER BY name")
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let rows: Vec<Value> = stmt
        .query_map([], |r| {
            Ok(json!({
                "id": r.get::<_, i64>(0)?,
                "name": r.get::<_, String>(1)?,
                "phone": r.get::<_, Option<String>>(2)?,
                "address": r.get::<_, Option<String>>(3)?,
                "tax_id": r.get::<_, Option<String>>(4)?,
                "credit_limit": r.get::<_, f64>(5)?,
                "credit_balance": r.get::<_, f64>(6)?,
                "active": r.get::<_, i64>(7)?,
                "created_at": r.get::<_, String>(8)?,
            }))
        })
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .filter_map(Result::ok)
        .collect();
    ok_json(Value::Array(rows))
}

async fn api_customers_create(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, POS_WRITE_ROLES)?;
    let name = body.get("name").and_then(|v| v.as_str()).unwrap_or("").trim();
    if name.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "name required"));
    }
    let phone = body.get("phone").and_then(|v| v.as_str()).filter(|s| !s.is_empty());
    let address = body.get("address").and_then(|v| v.as_str()).filter(|s| !s.is_empty());
    let tax_id = body.get("tax_id").and_then(|v| v.as_str()).filter(|s| !s.is_empty());
    let credit_limit = val_to_f64(body.get("credit_limit"));

    db.execute(
        "INSERT INTO customers (name, phone, address, tax_id, credit_limit) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![name, phone, address, tax_id, credit_limit],
    )
    .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let cid = db.last_insert_rowid();
    let row = db
        .query_row(
            "SELECT id, name, phone, address, tax_id, credit_limit, credit_balance, active, created_at FROM customers WHERE id = ?1",
            params![cid],
            |r| {
                Ok(json!({
                    "id": r.get::<_, i64>(0)?,
                    "name": r.get::<_, String>(1)?,
                    "phone": r.get::<_, Option<String>>(2)?,
                    "address": r.get::<_, Option<String>>(3)?,
                    "tax_id": r.get::<_, Option<String>>(4)?,
                    "credit_limit": r.get::<_, f64>(5)?,
                    "credit_balance": r.get::<_, f64>(6)?,
                    "active": r.get::<_, i64>(7)?,
                    "created_at": r.get::<_, String>(8)?,
                }))
            },
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    Ok((StatusCode::CREATED, Json(row)))
}

async fn api_customers_get(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, POS_PAGE_ROLES)?;
    let id_num: i64 = id.parse().unwrap_or(0);
    let mut row = db
        .query_row(
            "SELECT id, name, phone, address, tax_id, credit_limit, credit_balance, active, created_at FROM customers WHERE id = ?1",
            params![id_num],
            |r| {
                Ok(json!({
                    "id": r.get::<_, i64>(0)?,
                    "name": r.get::<_, String>(1)?,
                    "phone": r.get::<_, Option<String>>(2)?,
                    "address": r.get::<_, Option<String>>(3)?,
                    "tax_id": r.get::<_, Option<String>>(4)?,
                    "credit_limit": r.get::<_, f64>(5)?,
                    "credit_balance": r.get::<_, f64>(6)?,
                    "active": r.get::<_, i64>(7)?,
                    "created_at": r.get::<_, String>(8)?,
                }))
            },
        )
        .optional()
        .unwrap_or(None)
        .ok_or_else(|| err_resp(StatusCode::NOT_FOUND, "customer not found"))?;

    let mut stmt = db
        .prepare("SELECT id, invoice_no, total, payment_type, created_at FROM sales WHERE customer_id = ?1 ORDER BY created_at DESC LIMIT 10")
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let recent_sales: Vec<Value> = stmt
        .query_map(params![id_num], |r| {
            Ok(json!({
                "id": r.get::<_, i64>(0)?,
                "invoice_no": r.get::<_, String>(1)?,
                "total": r.get::<_, f64>(2)?,
                "payment_type": r.get::<_, String>(3)?,
                "created_at": r.get::<_, String>(4)?,
            }))
        })
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .filter_map(Result::ok)
        .collect();

    if let Some(obj) = row.as_object_mut() {
        obj.insert("recent_sales".into(), Value::Array(recent_sales));
    }
    ok_json(row)
}

async fn api_customers_update(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, POS_WRITE_ROLES)?;
    let mut updates = Vec::new();
    let mut vals: Vec<rusqlite::types::Value> = Vec::new();

    for col in ["name", "phone", "address", "tax_id"] {
        if let Some(v) = body.get(col) {
            updates.push(format!("{col} = ?"));
            vals.push(
                v.as_str()
                    .map(|s| rusqlite::types::Value::Text(s.to_string()))
                    .unwrap_or(rusqlite::types::Value::Null),
            );
        }
    }
    if let Some(v) = body.get("credit_limit") {
        updates.push("credit_limit = ?".to_string());
        vals.push(rusqlite::types::Value::Real(val_to_f64(Some(v))));
    }
    if updates.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "no fields to update"));
    }
    let id_num: i64 = id.parse().unwrap_or(0);
    vals.push(rusqlite::types::Value::Integer(id_num));
    let sql = format!("UPDATE customers SET {} WHERE id = ?", updates.join(", "));
    db.execute(&sql, rusqlite::params_from_iter(vals))
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let row = db
        .query_row(
            "SELECT id, name, phone, address, tax_id, credit_limit, credit_balance FROM customers WHERE id = ?1",
            params![id_num],
            |r| {
                Ok(json!({
                    "id": r.get::<_, i64>(0)?,
                    "name": r.get::<_, String>(1)?,
                    "phone": r.get::<_, Option<String>>(2)?,
                    "address": r.get::<_, Option<String>>(3)?,
                    "tax_id": r.get::<_, Option<String>>(4)?,
                    "credit_limit": r.get::<_, f64>(5)?,
                    "credit_balance": r.get::<_, f64>(6)?,
                }))
            },
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    ok_json(row)
}

async fn api_customers_delete(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> ApiResult {
    let mut db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, OWNER_ADMIN_ROLES)?;
    let id_num: i64 = id.parse().unwrap_or(0);
    let bal: Option<f64> = db
        .query_row(
            "SELECT credit_balance FROM customers WHERE id = ?1",
            params![id_num],
            |r| r.get(0),
        )
        .optional()
        .unwrap_or(None);
    let Some(credit_balance) = bal else {
        return Err(err_resp(StatusCode::NOT_FOUND, "Customer not found"));
    };
    let sales_cnt: i64 = db
        .query_row(
            "SELECT COUNT(*) FROM sales WHERE customer_id = ?1",
            params![id_num],
            |r| r.get(0),
        )
        .unwrap_or(0);
    if sales_cnt > 0 {
        return Err(err_resp(
            StatusCode::BAD_REQUEST,
            format!("Cannot delete customer with existing receipts ({sales_cnt})."),
        ));
    }
    if credit_balance.abs() > 0.005 {
        return Err(err_resp(
            StatusCode::BAD_REQUEST,
            "Clear customer credit balance before deleting.",
        ));
    }
    let tx = db.transaction().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.execute("DELETE FROM customer_credit_ledger WHERE customer_id = ?1", params![id_num])
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.execute("DELETE FROM customers WHERE id = ?1", params![id_num])
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.commit().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    ok_json(json!({ "success": true, "message": "Customer deleted" }))
}

async fn api_customers_credit(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> ApiResult {
    let mut db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, POS_WRITE_ROLES)?;
    let id_num: i64 = id.parse().unwrap_or(0);
    let amount = val_to_f64(body.get("amount"));
    let c_type = body.get("type").and_then(|v| v.as_str()).unwrap_or("");
    if amount == 0.0 || c_type.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "amount and type required"));
    }
    let cur_bal: Option<f64> = db
        .query_row(
            "SELECT credit_balance FROM customers WHERE id = ?1",
            params![id_num],
            |r| r.get(0),
        )
        .optional()
        .unwrap_or(None);
    let Some(bal) = cur_bal else {
        return Err(err_resp(StatusCode::NOT_FOUND, "customer not found"));
    };
    let new_balance = match c_type {
        "charge" => bal + amount,
        "payment" => bal - amount,
        "adjustment" => amount,
        _ => return Err(err_resp(StatusCode::BAD_REQUEST, "invalid type")),
    };
    let note = body.get("note").and_then(|v| v.as_str());
    let tx = db.transaction().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.execute(
        "UPDATE customers SET credit_balance = ?1 WHERE id = ?2",
        params![new_balance, id_num],
    )
    .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.execute(
        "INSERT INTO customer_credit_ledger (customer_id, amount, type, note) VALUES (?1, ?2, ?3, ?4)",
        params![id_num, amount, c_type, note],
    )
    .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.commit().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let row = db
        .query_row(
            "SELECT id, name, credit_balance FROM customers WHERE id = ?1",
            params![id_num],
            |r| {
                Ok(json!({
                    "id": r.get::<_, i64>(0)?,
                    "name": r.get::<_, String>(1)?,
                    "credit_balance": r.get::<_, f64>(2)?,
                }))
            },
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    ok_json(row)
}

#[derive(Deserialize)]
struct DailyQuery {
    date: Option<String>,
}

async fn api_reports_daily(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<DailyQuery>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, OWNER_ADMIN_ROLES)?;
    let date = q
        .date
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| Utc::now().format("%Y-%m-%d").to_string());

    let mut stmt = db
        .prepare("SELECT id, invoice_no, total, payment_type, created_at FROM sales WHERE date(created_at) = ?1 ORDER BY created_at")
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let rows: Vec<Value> = stmt
        .query_map(params![&date], |r| {
            Ok(json!({
                "id": r.get::<_, i64>(0)?,
                "invoice_no": r.get::<_, String>(1)?,
                "total": r.get::<_, f64>(2)?,
                "payment_type": r.get::<_, String>(3)?,
                "created_at": r.get::<_, String>(4)?,
            }))
        })
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .filter_map(Result::ok)
        .collect();

    let (count, total_sales): (i64, f64) = db
        .query_row(
            "SELECT COUNT(*), COALESCE(SUM(total), 0) FROM sales WHERE date(created_at) = ?1",
            params![&date],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap_or((0, 0.0));

    ok_json(json!({
        "date": date,
        "sales": rows,
        "summary": { "count": count, "total_sales": total_sales }
    }))
}

async fn api_reports_low_stock(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, STOCK_PAGE_ROLES)?;
    let mut stmt = db
        .prepare("SELECT p.id, p.sku, p.barcode, p.name, u.name AS unit, s.quantity, p.low_stock_threshold FROM products p JOIN stock s ON p.id = s.product_id JOIN units u ON p.unit_id = u.id WHERE p.active = 1 AND s.quantity <= p.low_stock_threshold ORDER BY p.name")
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let rows: Vec<Value> = stmt
        .query_map([], |r| {
            Ok(json!({
                "id": r.get::<_, i64>(0)?,
                "sku": r.get::<_, Option<String>>(1)?,
                "barcode": r.get::<_, Option<String>>(2)?,
                "name": r.get::<_, String>(3)?,
                "unit": r.get::<_, String>(4)?,
                "quantity": r.get::<_, f64>(5)?,
                "low_stock_threshold": r.get::<_, f64>(6)?,
            }))
        })
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .filter_map(Result::ok)
        .collect();
    ok_json(Value::Array(rows))
}

#[derive(Deserialize)]
struct SalesSummaryQuery {
    from: Option<String>,
    to: Option<String>,
}

async fn api_reports_sales_summary(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<SalesSummaryQuery>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, OWNER_ADMIN_ROLES)?;
    let from = q.from.filter(|s| !s.is_empty()).unwrap_or_else(|| "2000-01-01".to_string());
    let to = q.to.filter(|s| !s.is_empty()).unwrap_or_else(|| "2099-12-31".to_string());
    let mut stmt = db
        .prepare("SELECT date(created_at) as sale_date, COUNT(*) as count, COALESCE(SUM(total), 0) as total_sales FROM sales WHERE date(created_at) BETWEEN ?1 AND ?2 GROUP BY date(created_at) ORDER BY sale_date")
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let rows: Vec<Value> = stmt
        .query_map(params![from, to], |r| {
            Ok(json!({
                "sale_date": r.get::<_, String>(0)?,
                "count": r.get::<_, i64>(1)?,
                "total_sales": r.get::<_, f64>(2)?,
            }))
        })
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .filter_map(Result::ok)
        .collect();
    ok_json(Value::Array(rows))
}

async fn api_stock_adjust(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> ApiResult {
    let mut db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    let actor = require_api_role(&db, &headers, STOCK_ADJUST_ROLES)?;
    let product_id = body.get("product_id").and_then(|v| v.as_i64()).unwrap_or(0);
    let change_qty = val_to_f64(body.get("change_qty"));
    let reason = body.get("reason").and_then(|v| v.as_str()).unwrap_or("");
    if product_id == 0 || change_qty == 0.0 || reason.is_empty() {
        return Err(err_resp(
            StatusCode::BAD_REQUEST,
            "product_id, change_qty, and reason required",
        ));
    }
    if actor.role == Role::StockRefiller && change_qty <= 0.0 {
        return Err(err_resp(
            StatusCode::FORBIDDEN,
            "Stock Refiller can only add stock (positive quantity)",
        ));
    }
    let exists: bool = db
        .query_row("SELECT EXISTS(SELECT 1 FROM products WHERE id = ?1)", params![product_id], |r| r.get(0))
        .unwrap_or(false);
    if !exists {
        return Err(err_resp(StatusCode::NOT_FOUND, "product not found"));
    }

    let stock_exists: bool = db
        .query_row("SELECT EXISTS(SELECT 1 FROM stock WHERE product_id = ?1)", params![product_id], |r| r.get(0))
        .unwrap_or(false);
    if !stock_exists {
        db.execute(
            "INSERT INTO stock (product_id, quantity, updated_at) VALUES (?1, 0, datetime('now'))",
            params![product_id],
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    }

    let reference_id = body.get("reference_id").and_then(|v| v.as_str());
    let tx = db.transaction().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.execute(
        "UPDATE stock SET quantity = quantity + ?1, updated_at = datetime('now') WHERE product_id = ?2",
        params![change_qty, product_id],
    )
    .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.execute(
        "INSERT INTO stock_movements (product_id, change_qty, reason, reference_id) VALUES (?1, ?2, ?3, ?4)",
        params![product_id, change_qty, reason, reference_id],
    )
    .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.commit().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let (name, unit, quantity): (String, String, f64) = db
        .query_row(
            "SELECT p.name, u.name AS unit, s.quantity FROM stock s JOIN products p ON s.product_id = p.id JOIN units u ON p.unit_id = u.id WHERE p.id = ?1",
            params![product_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    ok_json(json!({
        "name": name,
        "unit": unit,
        "quantity": quantity,
        "change_qty": change_qty,
        "reason": reason,
    }))
}

async fn api_stock_summary(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, STOCK_PAGE_ROLES)?;
    let (total_skus, active_skus, total_units, cost_value, retail_value, low_stock_count, out_of_stock_count): (i64, i64, f64, f64, f64, i64, i64) = db
        .query_row(
            "SELECT
               COUNT(*),
               COALESCE(SUM(CASE WHEN p.active = 1 THEN 1 ELSE 0 END), 0),
               COALESCE(SUM(CASE WHEN p.active = 1 THEN MAX(0, COALESCE(s.quantity, 0)) ELSE 0 END), 0),
               COALESCE(SUM(CASE WHEN p.active = 1 THEN MAX(0, COALESCE(s.quantity, 0)) * p.purchase_price ELSE 0 END), 0),
               COALESCE(SUM(CASE WHEN p.active = 1 THEN MAX(0, COALESCE(s.quantity, 0)) * p.sale_price ELSE 0 END), 0),
               COALESCE(SUM(CASE WHEN p.active = 1 AND COALESCE(s.quantity, 0) <= p.low_stock_threshold THEN 1 ELSE 0 END), 0),
               COALESCE(SUM(CASE WHEN p.active = 1 AND COALESCE(s.quantity, 0) <= 0 THEN 1 ELSE 0 END), 0)
             FROM products p
             LEFT JOIN stock s ON s.product_id = p.id",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?)),
        )
        .unwrap_or((0, 0, 0.0, 0.0, 0.0, 0, 0));

    let categories: i64 = db
        .query_row(
            "SELECT COUNT(DISTINCT TRIM(category)) FROM products WHERE active = 1 AND category IS NOT NULL AND TRIM(category) != ''",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let mut stmt = db
        .prepare(
            "SELECT m.id, m.product_id, p.name, p.sku, u.name AS unit, m.change_qty, m.reason, m.reference_id, m.created_at
             FROM stock_movements m
             LEFT JOIN products p ON p.id = m.product_id
             LEFT JOIN units u ON u.id = p.unit_id
             ORDER BY m.id DESC
             LIMIT 30",
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let movements: Vec<Value> = stmt
        .query_map([], |r| {
            Ok(json!({
                "id": r.get::<_, i64>(0)?,
                "product_id": r.get::<_, i64>(1)?,
                "product_name": r.get::<_, Option<String>>(2)?,
                "sku": r.get::<_, Option<String>>(3)?,
                "unit": r.get::<_, Option<String>>(4)?,
                "change_qty": r.get::<_, f64>(5)?,
                "reason": r.get::<_, String>(6)?,
                "reference_id": r.get::<_, Option<String>>(7)?,
                "created_at": r.get::<_, String>(8)?,
            }))
        })
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .filter_map(Result::ok)
        .collect();

    ok_json(json!({
        "kpis": {
            "total_skus": total_skus,
            "active_skus": active_skus,
            "categories": categories,
            "total_units": total_units,
            "cost_value": cost_value,
            "retail_value": retail_value,
            "low_stock_count": low_stock_count,
            "out_of_stock_count": out_of_stock_count,
        },
        "movements": movements,
    }))
}

async fn api_stock_seed_fasteners(State(state): State<Arc<AppState>>, headers: HeaderMap) -> ApiResult {
    let mut db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, STOCK_MANAGE_ROLES)?;
    let res = seed_fasteners_dataset(&mut db)
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    ok_json(json!(res))
}

async fn api_purchases_list(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<SalesQuery>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, STOCK_PAGE_ROLES)?;
    let search = q.search.unwrap_or_default().trim().to_string();
    let date = q.date.unwrap_or_default().trim().to_string();
    let from = q.from.unwrap_or_default().trim().to_string();
    let to = q.to.unwrap_or_default().trim().to_string();
    let limit = q.limit.unwrap_or(100).clamp(1, 2000);
    let mut wheres = Vec::new();
    let mut vals: Vec<rusqlite::types::Value> = Vec::new();
    if !date.is_empty() {
        wheres.push("date(created_at) = ?".to_string());
        vals.push(rusqlite::types::Value::Text(date));
    }
    if !from.is_empty() {
        wheres.push("date(created_at) >= ?".to_string());
        vals.push(rusqlite::types::Value::Text(from));
    }
    if !to.is_empty() {
        wheres.push("date(created_at) <= ?".to_string());
        vals.push(rusqlite::types::Value::Text(to));
    }
    if !search.is_empty() {
        wheres.push("(purchase_no LIKE ? OR COALESCE(supplier_name, '') LIKE ? OR COALESCE(supplier_invoice_no, '') LIKE ?)".to_string());
        let like = format!("%{search}%");
        vals.push(rusqlite::types::Value::Text(like.clone()));
        vals.push(rusqlite::types::Value::Text(like.clone()));
        vals.push(rusqlite::types::Value::Text(like));
    }
    let where_clause = if wheres.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", wheres.join(" AND "))
    };
    let sql = format!(
        "SELECT id, purchase_no, supplier_name, supplier_invoice_no, total_cost, notes, created_at FROM purchases {where_clause} ORDER BY id DESC LIMIT {limit}"
    );
    let mut stmt = db.prepare(&sql).map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let rows: Vec<Value> = stmt
        .query_map(rusqlite::params_from_iter(vals), |r| {
            Ok(json!({
                "id": r.get::<_, i64>(0)?,
                "purchase_no": r.get::<_, String>(1)?,
                "supplier_name": r.get::<_, Option<String>>(2)?,
                "supplier_invoice_no": r.get::<_, Option<String>>(3)?,
                "total_cost": r.get::<_, f64>(4)?,
                "notes": r.get::<_, Option<String>>(5)?,
                "created_at": r.get::<_, String>(6)?,
            }))
        })
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .filter_map(Result::ok)
        .collect();
    ok_json(Value::Array(rows))
}

async fn api_purchases_get(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> ApiResult {
    let db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, STOCK_PAGE_ROLES)?;
    let cfg = state.cfg.read().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "cfg lock"))?;
    let purchase = db
        .query_row(
            "SELECT id, purchase_no, supplier_name, supplier_invoice_no, total_cost, notes, created_at FROM purchases WHERE id = ?1 OR purchase_no = ?2",
            params![&id, &id],
            |r| {
                Ok(json!({
                    "id": r.get::<_, i64>(0)?,
                    "purchase_no": r.get::<_, String>(1)?,
                    "supplier_name": r.get::<_, Option<String>>(2)?,
                    "supplier_invoice_no": r.get::<_, Option<String>>(3)?,
                    "total_cost": r.get::<_, f64>(4)?,
                    "notes": r.get::<_, Option<String>>(5)?,
                    "created_at": r.get::<_, String>(6)?,
                }))
            },
        )
        .optional()
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let Some(purchase) = purchase else {
        return Err(err_resp(StatusCode::NOT_FOUND, "Purchase receipt not found"));
    };
    let pid = purchase["id"].as_i64().unwrap_or(0);
    let mut stmt = db
        .prepare("SELECT id, purchase_id, product_id, sku, name, unit, quantity, unit_cost, line_total FROM purchase_items WHERE purchase_id = ?1 ORDER BY id")
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let mut receipt_items = Vec::new();
    let items: Vec<Value> = stmt
        .query_map(params![pid], |r| {
            let name: String = r.get(4)?;
            let unit: String = r.get(5)?;
            let quantity: f64 = r.get(6)?;
            let line_total: f64 = r.get(8)?;
            receipt_items.push(ReceiptItem {
                name: name.clone(),
                unit: unit.clone(),
                quantity,
                weight: None,
                line_total,
            });
            Ok(json!({
                "id": r.get::<_, i64>(0)?,
                "purchase_id": r.get::<_, i64>(1)?,
                "product_id": r.get::<_, Option<i64>>(2)?,
                "sku": r.get::<_, Option<String>>(3)?,
                "name": name,
                "unit": unit,
                "quantity": quantity,
                "unit_cost": r.get::<_, f64>(7)?,
                "line_total": line_total,
            }))
        })
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .filter_map(Result::ok)
        .collect();

    let receipt = generate_purchase_receipt(
        purchase["purchase_no"].as_str().unwrap_or(""),
        purchase["supplier_name"].as_str(),
        purchase["supplier_invoice_no"].as_str(),
        purchase["total_cost"].as_f64().unwrap_or(0.0),
        purchase["notes"].as_str(),
        purchase["created_at"].as_str(),
        &receipt_items,
        &cfg,
    );
    let words = amount_in_words(purchase["total_cost"].as_f64().unwrap_or(0.0), &cfg.currency);
    ok_json(json!({ "purchase": purchase, "items": items, "receipt": receipt, "amount_in_words": words }))
}

async fn api_purchases_create(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> ApiResult {
    let mut db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, STOCK_ADJUST_ROLES)?;
    let cfg = state.cfg.read().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "cfg lock"))?;

    let items = body
        .get("items")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    if items.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "at least one item required"));
    }
    let purchase_no = format!("PUR-{}", base36_upper(Utc::now().timestamp_millis() as u64));

    struct PurItem {
        product_id: i64,
        sku: Option<String>,
        name: String,
        unit: String,
        quantity: f64,
        unit_cost: f64,
        line_total: f64,
    }

    let mut line_items = Vec::new();
    let mut total_cost = 0.0_f64;

    for it in &items {
        let pid = it
            .get("product_id")
            .and_then(|v| v.as_i64().or_else(|| v.as_str().and_then(|s| s.parse().ok())))
            .unwrap_or(0);
        let qty = val_to_f64(it.get("quantity"));
        if pid == 0 || !qty.is_finite() || qty <= 0.0 {
            return Err(err_resp(
                StatusCode::BAD_REQUEST,
                "valid product_id and positive quantity required",
            ));
        }
        let prod: Option<(i64, Option<String>, String, f64, String)> = db
            .query_row(
                "SELECT p.id, p.sku, p.name, p.purchase_price, u.name AS unit FROM products p JOIN units u ON p.unit_id = u.id WHERE p.id = ?1",
                params![pid],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
            )
            .optional()
            .unwrap_or(None);
        let Some((id, sku, name, prod_cost, unit)) = prod else {
            return Err(err_resp(StatusCode::NOT_FOUND, format!("product not found: {pid}")));
        };
        let cost = match it.get("unit_cost") {
            Some(v) if !v.is_null() && v.as_str() != Some("") => val_to_f64(Some(v)),
            _ => prod_cost,
        };
        let lt = ((qty * cost) * 100.0).round() / 100.0;
        total_cost += lt;
        line_items.push(PurItem {
            product_id: id,
            sku,
            name,
            unit,
            quantity: qty,
            unit_cost: cost,
            line_total: lt,
        });
    }

    let supplier_name = body.get("supplier_name").and_then(|v| v.as_str()).filter(|s| !s.is_empty());
    let supplier_invoice_no = body
        .get("supplier_invoice_no")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty());
    let notes = body.get("notes").and_then(|v| v.as_str()).filter(|s| !s.is_empty());

    let tx = db.transaction().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.execute(
        "INSERT INTO purchases (purchase_no, supplier_name, supplier_invoice_no, total_cost, notes) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![purchase_no, supplier_name, supplier_invoice_no, total_cost, notes],
    )
    .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let purchase_id = tx.last_insert_rowid();

    for li in &line_items {
        tx.execute(
            "INSERT INTO purchase_items (purchase_id, product_id, sku, name, unit, quantity, unit_cost, line_total) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                purchase_id,
                li.product_id,
                li.sku,
                li.name,
                li.unit,
                li.quantity,
                li.unit_cost,
                li.line_total
            ],
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        tx.execute(
            "INSERT OR IGNORE INTO stock (product_id, quantity, updated_at) VALUES (?1, 0, datetime('now'))",
            params![li.product_id],
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        tx.execute(
            "UPDATE stock SET quantity = quantity + ?1, updated_at = datetime('now') WHERE product_id = ?2",
            params![li.quantity, li.product_id],
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        if li.unit_cost > 0.0 {
            tx.execute(
                "UPDATE products SET purchase_price = ?1 WHERE id = ?2",
                params![li.unit_cost, li.product_id],
            )
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        }
        tx.execute(
            "INSERT INTO stock_movements (product_id, change_qty, reason, reference_id) VALUES (?1, ?2, 'purchase', ?3)",
            params![li.product_id, li.quantity, purchase_no],
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    }
    tx.commit().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let purchase = db
        .query_row(
            "SELECT id, purchase_no, supplier_name, supplier_invoice_no, total_cost, notes, created_at FROM purchases WHERE id = ?1",
            params![purchase_id],
            |r| {
                Ok(json!({
                    "id": r.get::<_, i64>(0)?,
                    "purchase_no": r.get::<_, String>(1)?,
                    "supplier_name": r.get::<_, Option<String>>(2)?,
                    "supplier_invoice_no": r.get::<_, Option<String>>(3)?,
                    "total_cost": r.get::<_, f64>(4)?,
                    "notes": r.get::<_, Option<String>>(5)?,
                    "created_at": r.get::<_, String>(6)?,
                }))
            },
        )
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let items_json: Vec<Value> = line_items
        .iter()
        .map(|li| {
            json!({
                "product_id": li.product_id,
                "sku": li.sku,
                "name": li.name,
                "unit": li.unit,
                "quantity": li.quantity,
                "unit_cost": li.unit_cost,
                "line_total": li.line_total,
            })
        })
        .collect();
    let receipt_items: Vec<ReceiptItem> = line_items
        .into_iter()
        .map(|li| ReceiptItem {
            name: li.name,
            unit: li.unit,
            quantity: li.quantity,
            weight: None,
            line_total: li.line_total,
        })
        .collect();

    let receipt = generate_purchase_receipt(
        purchase["purchase_no"].as_str().unwrap_or(""),
        purchase["supplier_name"].as_str(),
        purchase["supplier_invoice_no"].as_str(),
        purchase["total_cost"].as_f64().unwrap_or(0.0),
        purchase["notes"].as_str(),
        purchase["created_at"].as_str(),
        &receipt_items,
        &cfg,
    );

    let words = amount_in_words(purchase["total_cost"].as_f64().unwrap_or(0.0), &cfg.currency);
    Ok((
        StatusCode::CREATED,
        Json(json!({ "purchase": purchase, "items": items_json, "receipt": receipt, "amount_in_words": words })),
    ))
}

#[derive(Deserialize)]
struct PurchaseDeleteReq {
    pin: Option<String>,
    force: Option<bool>,
}

async fn api_purchases_delete(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
    body: Option<Json<PurchaseDeleteReq>>,
) -> ApiResult {
    let mut db = state.db.lock().map_err(|_| err_resp(StatusCode::INTERNAL_SERVER_ERROR, "db lock"))?;
    require_api_role(&db, &headers, STOCK_MANAGE_ROLES)?;
    let (pin, force) = match body {
        Some(Json(b)) => (b.pin, b.force.unwrap_or(false)),
        None => (None, false),
    };
    check_owner_pin(&db, pin.as_deref())?;

    let purchase: Option<(i64, String)> = db
        .query_row(
            "SELECT id, purchase_no FROM purchases WHERE id = ?1 OR purchase_no = ?2",
            params![&id, &id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()
        .unwrap_or(None);
    let Some((purchase_id, purchase_no)) = purchase else {
        return Err(err_resp(StatusCode::NOT_FOUND, "Purchase receipt not found"));
    };

    let items: Vec<(Option<i64>, String, f64)> = {
        let mut stmt = db
            .prepare("SELECT product_id, name, quantity FROM purchase_items WHERE purchase_id = ?1")
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        let mapped = stmt
            .query_map(params![purchase_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        mapped.filter_map(Result::ok).collect()
    };

    if !force {
        let mut short_list = Vec::new();
        for (pid_opt, name, qty) in &items {
            if let Some(pid) = pid_opt {
                let cur: f64 = db
                    .query_row(
                        "SELECT quantity FROM stock WHERE product_id = ?1",
                        params![pid],
                        |r| r.get(0),
                    )
                    .unwrap_or(0.0);
                if cur - qty < 0.0 {
                    short_list.push(format!("{name} (have {cur}, purchase {qty})"));
                }
            }
        }
        if !short_list.is_empty() {
            return Err((
                StatusCode::CONFLICT,
                Json(json!({
                    "requiresForce": true,
                    "error": format!("Stock already sold for: {}", short_list.join(", ")),
                })),
            ));
        }
    }

    let tx = db.transaction().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    for (pid_opt, _, qty) in &items {
        if let Some(pid) = pid_opt {
            tx.execute(
                "UPDATE stock SET quantity = MAX(0, quantity - ?1), updated_at = datetime('now') WHERE product_id = ?2",
                params![qty, pid],
            )
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
            tx.execute(
                "INSERT INTO stock_movements (product_id, change_qty, reason, reference_id) VALUES (?1, ?2, 'purchase_delete', ?3)",
                params![pid, -qty, purchase_no],
            )
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        }
    }
    tx.execute("DELETE FROM purchase_items WHERE purchase_id = ?1", params![purchase_id])
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.execute("DELETE FROM purchases WHERE id = ?1", params![purchase_id])
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.commit().map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    ok_json(json!({ "success": true, "message": "Purchase receipt deleted" }))
}

async fn api_not_found() -> (StatusCode, Json<Value>) {
    err_resp(StatusCode::NOT_FOUND, "not found")
}

pub fn start_server(cfg: FastBillConfig) -> Result<(), String> {
    let conn = open_db()?;
    let upi_state = UpiDisplayState {
        status: "idle".to_string(),
        shop_name: cfg.shop_name.clone(),
        upi_id: String::new(),
        amount: 0.0,
        subtotal: 0.0,
        tax_amount: 0.0,
        discount_amount: 0.0,
        total: 0.0,
        payment_type: String::new(),
        qr_svg: String::new(),
        items: Vec::new(),
        customer_name: String::new(),
        receipt_title: String::new(),
        receipt_text: String::new(),
        updated_at: Utc::now().timestamp_millis(),
    };
    let state = Arc::new(AppState {
        db: Mutex::new(conn),
        cfg: RwLock::new(cfg),
        upi: Mutex::new(upi_state),
    });

    let app = Router::new()
        .route("/healthz", get(healthz))
        .route("/login", get(serve_login))
        .route("/users", get(serve_users))
        .route("/", get(serve_pos))
        .route("/pos", get(serve_pos))
        .route("/dashboard", get(serve_dashboard))
        .route("/stock", get(serve_stock))
        .route("/upi-qrcode", get(serve_customer_screen))
        .route("/customer-screen", get(serve_customer_screen))
        .route("/labels", get(serve_labels))
        .route("/print", get(serve_print))
        .route("/app.js", get(serve_app_js))
        .route("/api/auth/users", get(api_auth_users))
        .route("/api/auth/login", post(api_auth_login))
        .route("/api/auth/logout", post(api_auth_logout))
        .route("/api/auth/me", get(api_auth_me))
        .route("/api/users", get(api_users_list).post(api_users_create))
        .route("/api/users/{id}", axum::routing::put(api_users_update).delete(api_users_delete))
        .route("/api/icons", get(api_icons))
        .route("/api/qr", get(api_qr))
        .route("/api/barcodes/svg", post(api_barcodes_svg))
        .route("/api/upi-display", get(api_upi_display_get).post(api_upi_display_post))
        .route("/api/backup", post(api_backup))
        .route("/api/backup/download", get(api_backup_download))
        .route("/api/shop", get(api_shop_get).post(api_shop_post))
        .route("/api/owner-pin/verify", post(api_owner_pin_verify))
        .route("/api/owner-pin/set", post(api_owner_pin_set))
        .route("/api/printers", get(api_printers_get))
        .route("/api/printer", post(api_printer_post))
        .route("/api/print", post(api_print_post))
        .route("/api/config/gst", post(api_config_gst))
        .route("/api/products/next-barcode", get(api_products_next_barcode))
        .route("/api/products/generate-barcodes", post(api_products_generate_barcodes))
        .route("/api/products", get(api_products_list).post(api_products_create))
        .route("/api/products/{id}", axum::routing::put(api_products_update).delete(api_products_delete))
        .route("/api/scale/weigh", get(api_scale_weigh))
        .route("/api/sales", get(api_sales_list).post(api_sales_create))
        .route("/api/sales/{id}", get(api_sales_get).delete(api_sales_delete))
        .route("/api/import/csv", post(api_import_csv))
        .route("/api/customers", get(api_customers_list).post(api_customers_create))
        .route("/api/customers/{id}", get(api_customers_get).put(api_customers_update).delete(api_customers_delete))
        .route("/api/customers/{id}/credit", post(api_customers_credit))
        .route("/api/reports/daily", get(api_reports_daily))
        .route("/api/reports/low-stock", get(api_reports_low_stock))
        .route("/api/reports/sales-summary", get(api_reports_sales_summary))
        .route("/api/stock/adjust", post(api_stock_adjust))
        .route("/api/stock/summary", get(api_stock_summary))
        .route("/api/stock/seed-fasteners", post(api_stock_seed_fasteners))
        .route("/api/purchases", get(api_purchases_list).post(api_purchases_create))
        .route("/api/purchases/{id}", get(api_purchases_get).delete(api_purchases_delete))
        .fallback(api_not_found)
        .with_state(state);

    let port = server_port();
    let rt = tokio::runtime::Runtime::new().map_err(|e| format!("tokio runtime: {e}"))?;
    rt.block_on(async move {
        let addr = SocketAddr::from(([0, 0, 0, 0], port));
        let listener = tokio::net::TcpListener::bind(addr)
            .await
            .map_err(|e| format!("bind {addr}: {e}"))?;
        println!("FastBill POS API listening on http://127.0.0.1:{port}");
        axum::serve(listener, app)
            .await
            .map_err(|e| format!("serve: {e}"))
    })
}
