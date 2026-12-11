use crate::config::{data_dir, db_path, ensure_dirs};
use chrono::Utc;
use rusqlite::{params, Connection};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;

pub const DEFAULT_UNITS: &[(&str, &str, i64)] = &[
    ("piece", "pcs", 0),
    ("kg", "kg", 1),
    ("gram", "g", 1),
    ("liter", "l", 0),
    ("meter", "m", 0),
    ("packet", "pkt", 0),
    ("box", "box", 0),
];

pub const PRODUCT_SELECT: &str = "
  SELECT p.id, p.sku, p.barcode, p.name, p.category, p.unit_id, u.name AS unit,
         p.purchase_price, p.sale_price, p.low_stock_threshold,
         p.hsn_code, p.bin_location, p.icon, p.active,
         COALESCE(s.quantity, 0) AS quantity
  FROM products p
  JOIN units u ON p.unit_id = u.id
  LEFT JOIN stock s ON s.product_id = p.id
";

pub const SCHEMA: &str = r#"
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS shop_profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  tax_id TEXT,
  currency TEXT NOT NULL DEFAULT 'INR'
);

CREATE TABLE IF NOT EXISTS tax_rates (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  rate_percent REAL NOT NULL DEFAULT 0,
  inclusive INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS units (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  symbol TEXT NOT NULL,
  sells_by_weight INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  sku TEXT UNIQUE,
  barcode TEXT,
  name TEXT NOT NULL,
  category TEXT,
  unit_id INTEGER NOT NULL REFERENCES units(id),
  purchase_price REAL NOT NULL DEFAULT 0,
  sale_price REAL NOT NULL DEFAULT 0,
  low_stock_threshold REAL NOT NULL DEFAULT 0,
  hsn_code TEXT,
  bin_location TEXT,
  icon TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS stock (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id),
  change_qty REAL NOT NULL,
  reason TEXT NOT NULL,
  reference_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  tax_id TEXT,
  credit_limit REAL NOT NULL DEFAULT 0,
  credit_balance REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY,
  invoice_no TEXT UNIQUE NOT NULL,
  customer_id INTEGER REFERENCES customers(id),
  cashier TEXT,
  subtotal REAL NOT NULL DEFAULT 0,
  tax_amount REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  payment_type TEXT NOT NULL DEFAULT 'cash',
  amount_tendered REAL NOT NULL DEFAULT 0,
  change_due REAL NOT NULL DEFAULT 0,
  discount_type TEXT,
  discount_value REAL,
  discount_amount REAL NOT NULL DEFAULT 0,
  round_off REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sale_items (
  id INTEGER PRIMARY KEY,
  sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  sku TEXT,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  quantity REAL NOT NULL,
  weight REAL,
  unit_price REAL NOT NULL,
  line_total REAL NOT NULL,
  tax_amount REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  sale_id INTEGER NOT NULL REFERENCES sales(id),
  type TEXT NOT NULL,
  amount REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customer_credit_ledger (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  sale_id INTEGER REFERENCES sales(id),
  amount REAL NOT NULL,
  type TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchases (
  id INTEGER PRIMARY KEY,
  purchase_no TEXT UNIQUE NOT NULL,
  supplier_name TEXT,
  supplier_invoice_no TEXT,
  total_cost REAL NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS purchase_items (
  id INTEGER PRIMARY KEY,
  purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  sku TEXT,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  quantity REAL NOT NULL,
  unit_cost REAL NOT NULL DEFAULT 0,
  line_total REAL NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_sales_created ON sales(created_at);
CREATE INDEX IF NOT EXISTS idx_stock_product ON stock(product_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode) WHERE barcode IS NOT NULL;
"#;

fn table_exists(conn: &Connection, table: &str) -> Result<bool, String> {
    let mut stmt = conn
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1")
        .map_err(|e| e.to_string())?;
    let exists = stmt.exists(params![table]).map_err(|e| e.to_string())?;
    Ok(exists)
}

fn table_columns(conn: &Connection, table: &str) -> Result<HashSet<String>, String> {
    let sql = format!("PRAGMA table_info({table})");
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| e.to_string())?;
    let mut cols = HashSet::new();
    for r in rows {
        cols.insert(r.map_err(|e| e.to_string())?);
    }
    Ok(cols)
}

fn ensure_sales_discount_columns(conn: &Connection) -> Result<(), String> {
    if !table_exists(conn, "sales")? {
        return Ok(());
    }
    let cols = table_columns(conn, "sales")?;
    if !cols.contains("discount_type") {
        conn.execute("ALTER TABLE sales ADD COLUMN discount_type TEXT", [])
            .map_err(|e| e.to_string())?;
    }
    if !cols.contains("discount_value") {
        conn.execute("ALTER TABLE sales ADD COLUMN discount_value REAL", [])
            .map_err(|e| e.to_string())?;
    }
    if !cols.contains("discount_amount") {
        conn.execute(
            "ALTER TABLE sales ADD COLUMN discount_amount REAL NOT NULL DEFAULT 0",
            [],
        )
        .map_err(|e| e.to_string())?;
    }
    if !cols.contains("round_off") {
        conn.execute(
            "ALTER TABLE sales ADD COLUMN round_off REAL NOT NULL DEFAULT 0",
            [],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn generate_ean13(seed_id: i64) -> String {
    let clamped = seed_id.max(1);
    let padded = format!("{clamped:09}");
    let tail = &padded[padded.len() - 9..];
    let base = format!("200{tail}");
    let sum: u32 = base
        .bytes()
        .enumerate()
        .map(|(i, b)| {
            let d = (b - b'0') as u32;
            d * if i % 2 == 0 { 1 } else { 3 }
        })
        .sum();
    let check = (10 - (sum % 10)) % 10;
    format!("{base}{check}")
}

pub fn next_unique_barcode(conn: &Connection, preferred_seed: Option<i64>) -> Result<String, String> {
    let max_id: i64 = conn
        .query_row("SELECT COALESCE(MAX(id), 0) FROM products", [], |r| r.get(0))
        .unwrap_or(0);
    let seed = match preferred_seed {
        Some(s) if s > 0 => s,
        _ => max_id + 1,
    };
    let mut check_stmt = conn
        .prepare("SELECT 1 FROM products WHERE barcode = ?1")
        .map_err(|e| e.to_string())?;
    for tries in 0..1000 {
        let code = generate_ean13(seed + tries);
        if !check_stmt.exists(params![&code]).map_err(|e| e.to_string())? {
            return Ok(code);
        }
    }
    let ts = Utc::now().timestamp_millis() % 1_000_000_000;
    Ok(generate_ean13(ts))
}

fn ensure_product_columns(conn: &Connection) -> Result<(), String> {
    if !table_exists(conn, "products")? {
        return Ok(());
    }
    let cols = table_columns(conn, "products")?;
    if !cols.contains("hsn_code") {
        conn.execute("ALTER TABLE products ADD COLUMN hsn_code TEXT", [])
            .map_err(|e| e.to_string())?;
    }
    if !cols.contains("bin_location") {
        conn.execute("ALTER TABLE products ADD COLUMN bin_location TEXT", [])
            .map_err(|e| e.to_string())?;
    }
    if !cols.contains("icon") {
        conn.execute("ALTER TABLE products ADD COLUMN icon TEXT", [])
            .map_err(|e| e.to_string())?;
    }
    let added_barcode = !cols.contains("barcode");
    if added_barcode {
        conn.execute("ALTER TABLE products ADD COLUMN barcode TEXT", [])
            .map_err(|e| e.to_string())?;
    }
    conn.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode) WHERE barcode IS NOT NULL",
        [],
    )
    .map_err(|e| e.to_string())?;

    if added_barcode {
        let mut stmt = conn
            .prepare("SELECT id FROM products WHERE barcode IS NULL ORDER BY id")
            .map_err(|e| e.to_string())?;
        let ids: Vec<i64> = stmt
            .query_map([], |r| r.get(0))
            .map_err(|e| e.to_string())?
            .filter_map(Result::ok)
            .collect();
        for id in ids {
            let code = next_unique_barcode(conn, Some(id))?;
            conn.execute(
                "UPDATE products SET barcode = ?1 WHERE id = ?2",
                params![code, id],
            )
            .map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

fn ensure_purchases_tables(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS purchases (
          id INTEGER PRIMARY KEY,
          purchase_no TEXT UNIQUE NOT NULL,
          supplier_name TEXT,
          supplier_invoice_no TEXT,
          total_cost REAL NOT NULL DEFAULT 0,
          notes TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE TABLE IF NOT EXISTS purchase_items (
          id INTEGER PRIMARY KEY,
          purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
          product_id INTEGER REFERENCES products(id),
          sku TEXT,
          name TEXT NOT NULL,
          unit TEXT NOT NULL,
          quantity REAL NOT NULL,
          unit_cost REAL NOT NULL DEFAULT 0,
          line_total REAL NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_purchases_created ON purchases(created_at);
        "#,
    )
    .map_err(|e| e.to_string())
}

pub fn ensure_default_units(conn: &Connection) -> Result<(), String> {
    if !table_exists(conn, "units")? {
        return Ok(());
    }
    let mut stmt = conn
        .prepare("INSERT OR IGNORE INTO units (name, symbol, sells_by_weight) VALUES (?1, ?2, ?3)")
        .map_err(|e| e.to_string())?;
    for &(name, symbol, sells_by_weight) in DEFAULT_UNITS {
        stmt.execute(params![name, symbol, sells_by_weight])
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn hash_user_pin(pin: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(format!("fastbill-user-pin:{pin}").as_bytes());
    hex::encode(hasher.finalize())
}

fn ensure_users_tables(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY,
          username TEXT UNIQUE NOT NULL,
          display_name TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('cashier', 'stock_refiller', 'stock_manager', 'owner', 'admin')),
          pin_hash TEXT NOT NULL,
          active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE TABLE IF NOT EXISTS user_sessions (
          token TEXT PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          expires_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_id);
        "#,
    )
    .map_err(|e| e.to_string())?;

    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0))
        .unwrap_or(0);
    if count == 0 {
        conn.execute(
            "INSERT INTO users (username, display_name, role, pin_hash, active) VALUES ('admin', 'Admin', 'admin', ?1, 1)",
            params![hash_user_pin("1234")],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn open_db() -> Result<Connection, String> {
    ensure_dirs()?;
    let conn = Connection::open(db_path()).map_err(|e| format!("open db: {e}"))?;
    conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")
        .map_err(|e| format!("pragma: {e}"))?;
    ensure_sales_discount_columns(&conn)?;
    ensure_product_columns(&conn)?;
    ensure_purchases_tables(&conn)?;
    ensure_default_units(&conn)?;
    ensure_users_tables(&conn)?;
    Ok(conn)
}

pub fn init_db() -> Result<(), String> {
    let conn = open_db()?;
    conn.execute_batch(SCHEMA).map_err(|e| format!("schema: {e}"))?;
    ensure_default_units(&conn)?;

    conn.execute(
        "INSERT OR IGNORE INTO tax_rates (name, rate_percent, inclusive, active) VALUES (?1, ?2, 1, 1)",
        params!["GST", 0.0],
    )
    .map_err(|e| e.to_string())?;

    conn.execute(
        "INSERT OR IGNORE INTO shop_profile (id, name, currency) VALUES (1, 'My Shop', 'INR')",
        [],
    )
    .map_err(|e| e.to_string())?;

    conn.execute(
        "INSERT OR IGNORE INTO settings (key, value) VALUES ('default_low_stock', '5')",
        [],
    )
    .map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT OR IGNORE INTO settings (key, value) VALUES ('credit_allowed', 'false')",
        [],
    )
    .map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT OR IGNORE INTO settings (key, value) VALUES ('default_credit_limit', '0')",
        [],
    )
    .map_err(|e| e.to_string())?;

    println!("Database initialized at {}", db_path().display());
    Ok(())
}

pub struct BackupResult {
    pub file: String,
    pub size_bytes: u64,
}

pub fn create_db_backup(conn: &Connection, dest_dir: Option<&str>) -> Result<BackupResult, String> {
    let backup_dir = match dest_dir {
        Some(d) if !d.trim().is_empty() => PathBuf::from(d),
        _ => data_dir().join("backups"),
    };
    fs::create_dir_all(&backup_dir).map_err(|e| e.to_string())?;
    let stamp = Utc::now().format("%Y-%m-%dT%H-%M-%S").to_string();
    let out_file = backup_dir.join(format!("fastbill-{stamp}.sqlite"));
    let escaped = out_file.to_string_lossy().replace('\'', "''");
    conn.execute_batch(&format!("VACUUM INTO '{escaped}'"))
        .map_err(|e| format!("backup vacuum: {e}"))?;
    let size_bytes = fs::metadata(&out_file).map_err(|e| e.to_string())?.len();

    if dest_dir.is_none() {
        if let Ok(entries) = fs::read_dir(&backup_dir) {
            let mut files: Vec<String> = entries
                .filter_map(|e| e.ok())
                .filter_map(|e| e.file_name().into_string().ok())
                .filter(|f| f.starts_with("fastbill-") && f.ends_with(".sqlite"))
                .collect();
            files.sort();
            files.reverse();
            for old in files.into_iter().skip(30) {
                let _ = fs::remove_file(backup_dir.join(old));
            }
        }
    }

    Ok(BackupResult {
        file: out_file.to_string_lossy().to_string(),
        size_bytes,
    })
}

pub struct CsvImportResult {
    pub imported: usize,
    pub skipped: usize,
    pub total: usize,
}

fn parse_csv(text: &str) -> Vec<HashMap<String, String>> {
    let lines: Vec<&str> = text
        .lines()
        .filter(|l| !l.trim().is_empty())
        .collect();
    if lines.len() < 2 {
        return Vec::new();
    }
    let header: Vec<String> = lines[0].split(',').map(|h| h.trim().to_string()).collect();
    let mut rows = Vec::with_capacity(lines.len() - 1);
    for line in &lines[1..] {
        let vals: Vec<&str> = line.split(',').collect();
        let mut row = HashMap::new();
        for (idx, h) in header.iter().enumerate() {
            let val = vals.get(idx).map(|s| s.trim()).unwrap_or("");
            row.insert(h.clone(), val.to_string());
        }
        rows.push(row);
    }
    rows
}

pub fn import_products_from_csv(
    conn: &mut Connection,
    csv_text: &str,
) -> Result<CsvImportResult, String> {
    let rows = parse_csv(csv_text);
    if rows.is_empty() {
        return Ok(CsvImportResult {
            imported: 0,
            skipped: 0,
            total: 0,
        });
    }

    let mut unit_map: HashMap<String, i64> = HashMap::new();
    {
        let mut stmt = conn
            .prepare("SELECT id, name FROM units")
            .map_err(|e| e.to_string())?;
        let unit_rows = stmt
            .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))
            .map_err(|e| e.to_string())?;
        for ur in unit_rows {
            let (id, name) = ur.map_err(|e| e.to_string())?;
            unit_map.insert(name.to_lowercase(), id);
        }
    }

    let total = rows.len();
    let mut imported = 0usize;
    let mut skipped = 0usize;

    let tx = conn.transaction().map_err(|e| e.to_string())?;
    {
        for row in &rows {
            let unit_key = row
                .get("unit")
                .map(|s| s.to_lowercase())
                .unwrap_or_default();
            let unit_id = *unit_map
                .get(&unit_key)
                .or_else(|| unit_map.get("piece"))
                .unwrap_or(&1);

            let barcode = match row.get("barcode").map(|s| s.trim()) {
                Some(b) if !b.is_empty() => b.to_string(),
                _ => next_unique_barcode(&tx, None)?,
            };

            let sku = row
                .get("sku")
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            let name = row
                .get("name")
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .unwrap_or("Unnamed");
            let category = row
                .get("category")
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            let purchase_price: f64 = row
                .get("purchase_price")
                .and_then(|s| s.parse().ok())
                .unwrap_or(0.0);
            let sale_price: f64 = row
                .get("sale_price")
                .and_then(|s| s.parse().ok())
                .unwrap_or(0.0);
            let low_stock_threshold: f64 = row
                .get("low_stock_threshold")
                .and_then(|s| s.parse().ok())
                .unwrap_or(0.0);
            let hsn_code = row
                .get("hsn_code")
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            let bin_location = row
                .get("bin_location")
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            let icon = row
                .get("icon")
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            let initial_stock: f64 = row
                .get("initial_stock")
                .and_then(|s| s.parse().ok())
                .unwrap_or(0.0);

            let changes = tx
                .execute(
                    "INSERT OR IGNORE INTO products (sku, barcode, name, category, unit_id, purchase_price, sale_price, low_stock_threshold, hsn_code, bin_location, icon, active) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 1)",
                    params![
                        sku,
                        barcode,
                        name,
                        category,
                        unit_id,
                        purchase_price,
                        sale_price,
                        low_stock_threshold,
                        hsn_code,
                        bin_location,
                        icon
                    ],
                )
                .map_err(|e| e.to_string())?;

            if changes > 0 {
                let prod_id = tx.last_insert_rowid();
                tx.execute(
                    "INSERT OR IGNORE INTO stock (product_id, quantity, updated_at) VALUES (?1, ?2, datetime('now'))",
                    params![prod_id, initial_stock],
                )
                .map_err(|e| e.to_string())?;
                imported += 1;
            } else {
                skipped += 1;
            }
        }
    }
    tx.commit().map_err(|e| e.to_string())?;

    Ok(CsvImportResult {
        imported,
        skipped,
        total,
    })
}
