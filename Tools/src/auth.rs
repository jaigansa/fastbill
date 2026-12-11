use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{Html, IntoResponse, Redirect, Response};
use axum::Json;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs::File;
use std::io::Read;

pub const SESSION_COOKIE: &str = "fastbill_session";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    Cashier,
    StockRefiller,
    StockManager,
    Owner,
    Admin,
}

impl Role {
    pub fn from_str(s: &str) -> Option<Self> {
        match s.trim() {
            "cashier" => Some(Self::Cashier),
            "stock_refiller" => Some(Self::StockRefiller),
            "stock_manager" => Some(Self::StockManager),
            "owner" => Some(Self::Owner),
            "admin" => Some(Self::Admin),
            _ => None,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Cashier => "cashier",
            Self::StockRefiller => "stock_refiller",
            Self::StockManager => "stock_manager",
            Self::Owner => "owner",
            Self::Admin => "admin",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Cashier => "Cashier",
            Self::StockRefiller => "Stock Refiller",
            Self::StockManager => "Stock Manager",
            Self::Owner => "Owner",
            Self::Admin => "Admin",
        }
    }

    pub fn default_home(self) -> &'static str {
        match self {
            Self::Cashier => "/pos",
            Self::StockRefiller | Self::StockManager => "/stock",
            Self::Owner => "/dashboard",
            Self::Admin => "/pos",
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct AuthUser {
    pub id: i64,
    pub username: String,
    pub display_name: String,
    pub role: Role,
}

pub fn extract_session_token(headers: &HeaderMap) -> Option<String> {
    let cookie_hdr = headers.get(header::COOKIE)?.to_str().ok()?;
    for part in cookie_hdr.split(';') {
        let trimmed = part.trim();
        if let Some(val) = trimmed.strip_prefix(&format!("{SESSION_COOKIE}=")) {
            let tok = val.trim();
            if !tok.is_empty() {
                return Some(tok.to_string());
            }
        }
    }
    None
}

pub fn authenticate(conn: &Connection, headers: &HeaderMap) -> Option<AuthUser> {
    let token = extract_session_token(headers)?;
    conn.query_row(
        "SELECT u.id, u.username, u.display_name, u.role
         FROM user_sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token = ?1 AND u.active = 1 AND s.expires_at > datetime('now')",
        params![token],
        |r| {
            let role_str: String = r.get(3)?;
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                role_str,
            ))
        },
    )
    .optional()
    .ok()
    .flatten()
    .and_then(|(id, username, display_name, role_str)| {
        Role::from_str(&role_str).map(|role| AuthUser {
            id,
            username,
            display_name,
            role,
        })
    })
}

pub fn create_session(conn: &Connection, user_id: i64) -> Result<String, String> {
    let _ = conn.execute(
        "DELETE FROM user_sessions WHERE expires_at <= datetime('now')",
        [],
    );
    let mut rnd = [0u8; 32];
    if let Ok(mut f) = File::open("/dev/urandom") {
        let _ = f.read_exact(&mut rnd);
    }
    let now = chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0);
    let mut hasher = Sha256::new();
    hasher.update(rnd);
    hasher.update(now.to_le_bytes());
    hasher.update(user_id.to_le_bytes());
    let token = hex::encode(hasher.finalize());

    conn.execute(
        "INSERT INTO user_sessions (token, user_id, expires_at) VALUES (?1, ?2, datetime('now', '+7 days'))",
        params![token, user_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(token)
}

pub fn delete_session(conn: &Connection, token: &str) {
    let _ = conn.execute("DELETE FROM user_sessions WHERE token = ?1", params![token]);
}

pub fn require_api_role(
    conn: &Connection,
    headers: &HeaderMap,
    allowed: &[Role],
) -> Result<AuthUser, (StatusCode, Json<Value>)> {
    let Some(user) = authenticate(conn, headers) else {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Authentication required" })),
        ));
    };
    if !allowed.contains(&user.role) {
        return Err((
            StatusCode::FORBIDDEN,
            Json(json!({
                "error": format!("Access denied for role: {}", user.role.label())
            })),
        ));
    }
    Ok(user)
}

pub fn require_page_role(
    conn: &Connection,
    headers: &HeaderMap,
    allowed: &[Role],
    area: &str,
) -> Result<AuthUser, Response> {
    let Some(user) = authenticate(conn, headers) else {
        return Err(Redirect::to("/login").into_response());
    };
    if !allowed.contains(&user.role) {
        return Err(access_denied_html(&user, area));
    }
    Ok(user)
}

pub fn access_denied_html(user: &AuthUser, area: &str) -> Response {
    let home = user.role.default_home();
    let html = format!(
        r#"<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Access Denied — FastBill</title><style>
body{{font-family:system-ui,-apple-system,sans-serif;background:#F8FAFC;color:#0F172A;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;}}
.card{{background:#fff;border:1px solid #E2E8F0;border-radius:10px;padding:28px;max-width:420px;width:100%;text-align:center;box-shadow:0 4px 12px rgba(15,23,42,.06);}}
h1{{margin:0 0 8px;font-size:20px;color:#DC2626;}}
p{{margin:0 0 20px;color:#475569;font-size:14px;line-height:1.5;}}
.actions{{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;}}
a{{display:inline-block;padding:8px 14px;border-radius:6px;font-size:13px;font-weight:600;text-decoration:none;}}
.primary{{background:#059669;color:#fff;}}
.secondary{{background:#F1F5F9;color:#334155;border:1px solid #CBD5E1;}}
</style></head><body><div class="card">
<h1>Access Denied</h1>
<p>Signed in as <strong>{}</strong> ({}).<br>Your role does not have permission to view <strong>{}</strong>.</p>
<div class="actions">
<a href="{}" class="primary">Go to My Workspace</a>
<a href="/login" class="secondary">Switch User</a>
</div></div></body></html>"#,
        user.display_name,
        user.role.label(),
        area,
        home
    );
    (StatusCode::FORBIDDEN, Html(html)).into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn role_roundtrip_and_homes() {
        for (s, role, home) in [
            ("cashier", Role::Cashier, "/pos"),
            ("stock_refiller", Role::StockRefiller, "/stock"),
            ("stock_manager", Role::StockManager, "/stock"),
            ("owner", Role::Owner, "/dashboard"),
            ("admin", Role::Admin, "/pos"),
        ] {
            let parsed = Role::from_str(s).unwrap();
            assert_eq!(parsed, role);
            assert_eq!(parsed.as_str(), s);
            assert_eq!(parsed.default_home(), home);
        }
        assert!(Role::from_str("unknown").is_none());
    }
}
