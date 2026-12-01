#!/usr/bin/env bun
/**
 * FastBill — local-first POS, inventory and customer management for Arch Linux.
 * Single-file CLI + HTTP server. SQLite database, serial scale, ESC/POS printer.
 *
 * Usage:
 *   bun FastBillApp.ts init-db        # create the SQLite schema
 *   bun FastBillApp.ts doctor         # verify install health
 *   bun FastBillApp.ts scale          # probe and test the weight scale
 *   bun FastBillApp.ts serve          # start the HTTP API + POS screen
 *   bun FastBillApp.ts pos            # open the POS in a browser
 *   bun FastBillApp.ts --help
 */

import { execSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir, platform, arch } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { Database } from "bun:sqlite";
import SerialPort from "serialport";
const { ReadlineParser } = SerialPort;

import { Command } from "commander";
import { ITEM_ICONS } from "./items-icons.js";
import { generateQrSvg } from "./qr.js";
import { generateBarcodeSvg } from "./barcode.js";
const ITEM_ICONS_JSON = JSON.stringify(ITEM_ICONS);

// ---------------------------------------------------------------------------
// Inline SVG icons (Lucide v1.84.0 paths)
// ---------------------------------------------------------------------------

const ICON_SCALE = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"></path><path d="m19 8 3 8a5 5 0 0 1-6 0zV7"></path><path d="M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1"></path><path d="m5 8 3 8a5 5 0 0 1-6 0zV7"></path><path d="M7 21h10"></path></svg>`;

const ICON_TAG = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"></path><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"></circle></svg>`;

const ICON_PACKAGE = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"></path><path d="M12 22V12"></path><polyline points="3.29 7 12 12 20.71 7"></polyline><path d="m7.5 4.27 9 5.15"></path></svg>`;

const ICON_MORE = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"></circle><circle cx="12" cy="5" r="1"></circle><circle cx="12" cy="19" r="1"></circle></svg>`;

const ICON_PRINTER = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"></path><rect x="6" y="14" width="12" height="8" rx="1"></rect></svg>`;

const ICON_BARCODE = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5v14"></path><path d="M8 5v14"></path><path d="M12 5v14"></path><path d="M17 5v14"></path><path d="M21 5v14"></path></svg>`;

const ICON_USERS = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>`;

const ICON_ALERT = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path></svg>`;

const ICON_CLOSE = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>`;

const ICON_EDIT = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"></path></svg>`;

const ICON_TRASH = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>`;

const ICON_SEARCH = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path></svg>`;

const ICON_ARROW_LEFT = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"></path><path d="M19 12H5"></path></svg>`;

const ICON_CHART = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v16a2 2 0 0 0 2 2h16"></path><path d="M18 17V9"></path><path d="M13 17V5"></path><path d="M8 17v-3"></path></svg>`;

// ---------------------------------------------------------------------------
// Paths & constants
// ---------------------------------------------------------------------------

const HOME = homedir();
const CONFIG_DIR = join(HOME, ".config", "fastbill");
const DATA_DIR = join(HOME, ".local", "share", "fastbill");
const DB_PATH = join(DATA_DIR, "fastbill.sqlite");
const CONFIG_PATH = join(CONFIG_DIR, "config.toml");
const LOG_DIR = join(DATA_DIR, "logs");
const PORT = 8080;

export interface FastBillConfig {
  gst_enabled: boolean;
  shop_name: string;
  currency: string;
  tax_rate_percent: number;
  tax_inclusive: boolean;
  tax_name: string;
  scale_port: string | null;
  scale_baud: number;
  scale_unit_multiplier: number;
  printer_path: string | null;
  receipt_width: number;
  receipt_header: string;
  receipt_footer: string;
  default_low_stock: number;
  credit_allowed: boolean;
  default_credit_limit: number;
}

const DEFAULT_CONFIG: FastBillConfig = {
  gst_enabled: false,
  shop_name: "My Shop",
  currency: "INR",
  tax_rate_percent: 18,
  tax_inclusive: true,
  tax_name: "GST",
  scale_port: null,
  scale_baud: 9600,
  scale_unit_multiplier: 1,
  printer_path: null,
  receipt_width: 48,
  receipt_header: "",
  receipt_footer: "Thank you for visiting!",
  default_low_stock: 10,
  credit_allowed: false,
  default_credit_limit: 0,
};

function ensureDirs() {
  mkdirSync(CONFIG_DIR, { recursive: true });
  mkdirSync(DATA_DIR, { recursive: true });
  mkdirSync(LOG_DIR, { recursive: true });
}

function loadConfig(): FastBillConfig {
  ensureDirs();
  if (!existsSync(CONFIG_PATH)) {
    writeFileSync(CONFIG_PATH, serializeConfig(DEFAULT_CONFIG));
    return { ...DEFAULT_CONFIG };
  }
  const raw = readFileSync(CONFIG_PATH, "utf8");
  return { ...DEFAULT_CONFIG, ...parseToml(raw) };
}

function saveConfig(cfg: FastBillConfig) {
  ensureDirs();
  writeFileSync(CONFIG_PATH, serializeConfig(cfg));
}

function serializeConfig(cfg: FastBillConfig): string {
  return [
    "[gst]",
    `gst_enabled = ${cfg.gst_enabled}`,
    "",
    "[shop]",
    `shop_name = "${cfg.shop_name}"`,
    `currency = "${cfg.currency}"`,
    "",
    "[tax]",
    `tax_rate_percent = ${cfg.tax_rate_percent}`,
    `tax_inclusive = ${cfg.tax_inclusive}`,
    `tax_name = "${cfg.tax_name}"`,
    "",
    "[scale]",
    `scale_port = ${cfg.scale_port ? `"` + cfg.scale_port + `"` : "null"}`,
    `scale_baud = ${cfg.scale_baud}`,
    `scale_unit_multiplier = ${cfg.scale_unit_multiplier}`,
    "",
    "[printer]",
    `printer_path = ${cfg.printer_path ? `"` + cfg.printer_path + `"` : "null"}`,
    "",
    "[receipt]",
    `receipt_width = ${cfg.receipt_width}`,
    `receipt_header = "${cfg.receipt_header}"`,
    `receipt_footer = "${cfg.receipt_footer}"`,
    "",
    "[stock]",
    `default_low_stock = ${cfg.default_low_stock}`,
    "",
    "[credit]",
    `credit_allowed = ${cfg.credit_allowed}`,
    `default_credit_limit = ${cfg.default_credit_limit}`,
  ].join("\n") + "\n";
}

function parseToml(raw: string): Record<string, unknown> {
  // Minimal TOML parse: flat keys (section prefix ignored — keys are unique across sections).
  const out: Record<string, unknown> = {};
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (trimmed.match(/^\[.+\]$/)) continue; // section headers ignored
    const kv = trimmed.match(/^([a-z_]+)\s*=\s*(.+)$/);
    if (!kv) continue;
    const key = kv[1];
    let val: unknown = kv[2].trim();
    if (val === "null") val = null;
    else if (val === "true") val = true;
    else if (val === "false") val = false;
    else if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
    else {
      const n = Number(val);
      if (!Number.isNaN(n)) val = n;
    }
    out[key] = val;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------

let db: Database.Database | null = null;

function ensureSalesDiscountColumns(database: Database.Database) {
  const tableExists = database.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sales'"
  ).get();
  if (!tableExists) return;
  const cols = new Set(
    (database.prepare("PRAGMA table_info(sales)").all() as Array<{ name: string }>).map((c) => c.name)
  );
  if (!cols.has("discount_type")) database.exec("ALTER TABLE sales ADD COLUMN discount_type TEXT");
  if (!cols.has("discount_value")) database.exec("ALTER TABLE sales ADD COLUMN discount_value REAL");
  if (!cols.has("discount_amount")) database.exec("ALTER TABLE sales ADD COLUMN discount_amount REAL NOT NULL DEFAULT 0");
  if (!cols.has("round_off")) database.exec("ALTER TABLE sales ADD COLUMN round_off REAL NOT NULL DEFAULT 0");
}

function generateEan13(seedId: number): string {
  const base = "200" + String(Math.max(1, Math.floor(seedId))).padStart(9, "0").slice(-9);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(base[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return base + String(check);
}

function nextUniqueBarcode(database: Database.Database, preferredSeed?: number): string {
  const maxRow = database.prepare("SELECT COALESCE(MAX(id), 0) AS max_id FROM products").get() as { max_id: number };
  let seed = preferredSeed && preferredSeed > 0 ? preferredSeed : (Number(maxRow?.max_id || 0) + 1);
  const checkStmt = database.prepare("SELECT 1 FROM products WHERE barcode = ?");
  for (let tries = 0; tries < 1000; tries++) {
    const code = generateEan13(seed + tries);
    if (!checkStmt.get(code)) return code;
  }
  return generateEan13(Date.now() % 1000000000);
}

function ensureProductColumns(database: Database.Database) {
  const tableExists = database.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'products'"
  ).get();
  if (!tableExists) return;
  const cols = new Set(
    (database.prepare("PRAGMA table_info(products)").all() as Array<{ name: string }>).map((c) => c.name)
  );
  if (!cols.has("hsn_code")) database.exec("ALTER TABLE products ADD COLUMN hsn_code TEXT");
  if (!cols.has("bin_location")) database.exec("ALTER TABLE products ADD COLUMN bin_location TEXT");
  if (!cols.has("icon")) database.exec("ALTER TABLE products ADD COLUMN icon TEXT");
  const addedBarcode = !cols.has("barcode");
  if (addedBarcode) database.exec("ALTER TABLE products ADD COLUMN barcode TEXT");
  database.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode) WHERE barcode IS NOT NULL");
  if (addedBarcode) {
    const rows = database.prepare("SELECT id FROM products WHERE barcode IS NULL ORDER BY id").all() as Array<{ id: number }>;
    const upd = database.prepare("UPDATE products SET barcode = ? WHERE id = ?");
    for (const r of rows) {
      upd.run(nextUniqueBarcode(database, r.id), r.id);
    }
  }
}

function ensurePurchasesTables(database: Database.Database) {
  database.exec(`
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
  `);
}

const DEFAULT_UNITS: ReadonlyArray<readonly [string, string, number]> = [
  ["piece", "pcs", 0],
  ["kg", "kg", 1],
  ["gram", "g", 1],
  ["liter", "l", 0],
  ["meter", "m", 0],
  ["packet", "pkt", 0],
  ["box", "box", 0],
];

function ensureDefaultUnits(database: Database.Database) {
  const tableExists = database.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'units'"
  ).get();
  if (!tableExists) return;
  const upsertUnit = database.prepare(
    "INSERT OR IGNORE INTO units (name, symbol, sells_by_weight) VALUES (?, ?, ?)"
  );
  for (const [name, symbol, sellsByWeight] of DEFAULT_UNITS) {
    upsertUnit.run(name, symbol, sellsByWeight);
  }
}

function openDb(): Database.Database {
  if (db) return db;
  ensureDirs();
  db = new Database(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  ensureSalesDiscountColumns(db);
  ensureProductColumns(db);
  ensurePurchasesTables(db);
  ensureDefaultUnits(db);
  return db;
}

function closeDb() {
  if (db) { db.close(); db = null; }
}

const SCHEMA = `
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
  weight REAL,                    -- for weight-sold items
  unit_price REAL NOT NULL,
  line_total REAL NOT NULL,
  tax_amount REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  sale_id INTEGER NOT NULL REFERENCES sales(id),
  type TEXT NOT NULL,             -- cash, card, upi, wallet, credit
  amount REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customer_credit_ledger (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  sale_id INTEGER REFERENCES sales(id),
  amount REAL NOT NULL,
  type TEXT NOT NULL,             -- charge, payment, adjustment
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
`;

function initDb() {
  const database = openDb();
  database.exec(SCHEMA);

  // Seed units
  ensureDefaultUnits(database);

  // Seed default tax rate
  const upsertTax = database.prepare(
    "INSERT OR IGNORE INTO tax_rates (name, rate_percent, inclusive, active) VALUES (?, ?, 1, 1)"
  );
  upsertTax.run("GST", 0);

  // Seed shop profile placeholder
  const upsertShop = database.prepare(
    "INSERT OR IGNORE INTO shop_profile (id, name, currency) VALUES (1, 'My Shop', 'INR')"
  );
  upsertShop.run();

  // Seed settings
  const upsertSetting = database.prepare(
    "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)"
  );
  upsertSetting.run("default_low_stock", "5");
  upsertSetting.run("credit_allowed", "false");
  upsertSetting.run("default_credit_limit", "0");

  console.log(`Database initialized at ${DB_PATH}`);
  closeDb();
}

function cmdInitDb() {
  initDb();
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

function cmdConfigShow() {
  const cfg = loadConfig();
  console.log(JSON.stringify(cfg, null, 2));
}

function cmdConfigSet(key: string, value: string) {
  const cfg = loadConfig();
  const target = cfg as Record<string, unknown>;
  if (!(key in target)) {
    console.error(`Unknown config key: ${key}`);
    console.error(`Valid keys: ${Object.keys(DEFAULT_CONFIG).join(", ")}`);
    process.exit(1);
  }
  // Coerce type to match existing
  const existing = target[key];
  let coerced: unknown = value;
  if (typeof existing === "number") coerced = Number(value);
  else if (typeof existing === "boolean") coerced = value === "true";
  else if (existing === null) coerced = value === "null" ? null : value;
  target[key] = coerced;
  saveConfig(cfg as FastBillConfig);
  console.log(`Set ${key} = ${JSON.stringify(coerced)}`);
}

// ---------------------------------------------------------------------------
// Printer helpers (ESC/POS direct & CUPS raw)
// ---------------------------------------------------------------------------

function listAvailablePrinters(): Array<{ value: string; label: string }> {
  const out: Array<{ value: string; label: string }> = [];
  const seen = new Set<string>();
  const add = (value: string, label: string) => {
    if (!value || seen.has(value)) return;
    seen.add(value);
    out.push({ value, label });
  };
  try {
    if (existsSync("/dev/usb")) {
      for (const name of readdirSync("/dev/usb")) {
        if (name.startsWith("lp")) add(`/dev/usb/${name}`, `/dev/usb/${name}`);
      }
    }
  } catch {}
  try {
    const res = spawnSync("lpstat", ["-e"], { encoding: "utf8", timeout: 2000 });
    if (res.status === 0 && res.stdout) {
      for (const line of res.stdout.split(/\r?\n/)) {
        const q = line.trim();
        if (q) add(q, `CUPS: ${q}`);
      }
    }
  } catch {}
  add("/dev/usb/lp0", "/dev/usb/lp0");
  add("/dev/usb/lp1", "/dev/usb/lp1");
  add("cups:Default", "CUPS Default");
  return out;
}

function buildEscPosPayload(text: string): Buffer {
  const clean = String(text || "")
    .replace(/\r\n?/g, "\n")
    .replace(/₹/g, "Rs.")
    .replace(/[^\x09\x0a\x20-\x7e]/g, " ");
  return Buffer.from("\x1b\x40" + clean + "\n\n\n\n\n\n\n\x1d\x56\x00", "ascii");
}

function printEscPosReceipt(text: string, target: string) {
  const payload = buildEscPosPayload(text);
  if (target.startsWith("/dev/")) {
    writeFileSync(target, payload);
    return;
  }
  const args = target === "cups:Default" ? ["-o", "raw"] : ["-d", target, "-o", "raw"];
  const res = spawnSync("lp", args, { input: payload, encoding: "utf8", timeout: 5000 });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error((res.stderr || res.stdout || `lp exited with code ${res.status}`).trim());
  }
}

// ---------------------------------------------------------------------------
// Doctor
// ---------------------------------------------------------------------------

async function cmdDoctor() {
  let ok = true;
  const check = (name: string, pass: boolean, detail?: string) => {
    console.log(`${pass ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
    if (!pass) ok = false;
  };

  ensureDirs();

  check("binary", existsSync(join("/opt", "fastbill", "fastbill")) || existsSync(join(HOME, ".local", "bin", "fastbill")));
  check("database file", existsSync(DB_PATH), DB_PATH);
  check("config file", existsSync(CONFIG_PATH), CONFIG_PATH);

  // Config parseable
  let cfg: FastBillConfig;
  try {
    cfg = loadConfig();
    check("config parses", true);
  } catch (e) {
    check("config parses", false, (e as Error).message);
    cfg = DEFAULT_CONFIG;
  }

  // Database schema
  try {
    const database = openDb();
    const tables = database.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
    ).all() as Array<{ name: string }>;
    const expected = [
      "shop_profile","tax_rates","units","products","stock",
      "stock_movements","customers","sales","sale_items","payments",
      "customer_credit_ledger","settings",
    ];
    const missing = expected.filter(t => !tables.some(x => x.name === t));
    check("database schema", missing.length === 0, missing.length ? `missing: ${missing.join(", ")}` : `${tables.length} tables`);
    closeDb();
  } catch (e) {
    check("database schema", false, (e as Error).message);
    ok = false;
  }

  // Systemd service
  try {
    const active = execSync("systemctl --user is-active fastbill 2>/dev/null", { encoding: "utf8" }).trim();
    check("systemd service active", active === "active", active || "inactive");
  } catch {
    check("systemd service active", false, "not running or not installed");
  }

  // Health endpoint
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/healthz`);
    check("health endpoint", res.ok, `HTTP ${res.status}`);
  } catch {
    check("health endpoint", false, `nothing on :${PORT} (run 'fastbill serve')`);
  }

  // Scale port
  if (cfg.scale_port) {
    try {
      await testScalePort(cfg.scale_port, cfg.scale_baud);
      check(`scale port ${cfg.scale_port}`, true, "readable");
    } catch (e) {
      check(`scale port ${cfg.scale_port}`, false, (e as Error).message);
    }
  } else {
    check("scale port", true, "not configured (optional)");
  }

  // Printer path
  if (cfg.printer_path) {
    if (cfg.printer_path.startsWith("/")) {
      check(`printer ${cfg.printer_path}`, existsSync(cfg.printer_path), "exists");
    } else {
      const printers = listAvailablePrinters().map((p) => p.value);
      const found = cfg.printer_path === "cups:Default" || printers.includes(cfg.printer_path);
      check(`printer ${cfg.printer_path}`, found, found ? "CUPS queue available" : "CUPS queue not found");
    }
  } else {
    check("printer", true, "not configured (PDF fallback)");
  }

  // Serial groups on Arch
  try {
    const groups = execSync("groups", { encoding: "utf8" });
    const inUucp = groups.includes("uucp") || groups.includes("lock");
    check("serial group access", inUucp, inUucp ? "uucp/lock present" : "add user to uucp/lock group");
  } catch {
    check("serial group access", true, "could not check groups");
  }

  console.log(ok ? "\nAll checks passed." : "\nSome checks failed. See above.");
  process.exit(ok ? 0 : 1);
}

async function testScalePort(port: string, baud: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const portObj = new SerialPort(port, { baudRate: baud, autoOpen: false });
    const parser = portObj.pipe(new ReadlineParser({ delimiter: "\n" }));
    let resolved = false;
    const timer = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        portObj.close();
        reject(new Error(`timeout: no stable weight on ${port}@${baud}`));
      }
    }, 5000);
    portObj.open((err) => {
      if (err) { if (!resolved) { resolved = true; clearTimeout(timer); reject(err); } return; }
      parser.on("data", (line: string) => {
        const w = parseWeight(line);
        if (w !== null) {
          if (!resolved) {
            resolved = true;
            clearTimeout(timer);
            portObj.close();
            resolve(w.toString());
          }
        }
      });
    });
  });
}

function parseWeight(line: string): number | null {
  const m = line.match(/([-+]?\d*\.?\d+)\s*(kg|g|lb)?/i);
  if (!m) return null;
  return Number(m[1]);
}

// ---------------------------------------------------------------------------
// Scale
// ---------------------------------------------------------------------------

async function cmdScale() {
  const cfg = loadConfig();
  const port = cfg.scale_port || "/dev/ttyUSB0";
  const baud = cfg.scale_baud;
  console.log(`Probing scale on ${port}@${baud}...`);
  try {
    const weight = await testScalePort(port, baud);
    console.log(`Stable weight: ${weight}`);
    const set = confirmPrompt(`Save port ${port} baud ${baud} to config? (y/N) `);
    if (set) {
      cfg.scale_port = port;
      cfg.scale_baud = baud;
      saveConfig(cfg);
      console.log("Scale config saved.");
    }
  } catch (e) {
    console.error(`Scale probe failed: ${(e as Error).message}`);
    process.exit(1);
  }
}

function confirmPrompt(msg: string): boolean {
  const input = readFileSync("/dev/stdin", "utf8").trim();
  return input.toLowerCase() === "y" || input.toLowerCase() === "yes";
}

// ---------------------------------------------------------------------------
// HTTP server + POS
// ---------------------------------------------------------------------------

function json(res: any, status: number, obj: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(obj));
}

function htmlPage(body: string) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><title>FastBill POS</title><style>
:root {
  --color-primary: #334155;
  --color-primary-dark: #1E293B;
  --color-on-primary: #FFFFFF;
  --color-secondary: #475569;
  --color-accent: #059669;
  --color-accent-hover: #047857;
  --color-accent-soft: #ECFDF5;
  --color-accent-border: #A7F3D0;
  --color-bg: #F8FAFC;
  --color-fg: #0F172A;
  --color-card: #FFFFFF;
  --color-muted: #F1F5F9;
  --color-muted-fg: #475569;
  --color-border: #E2E8F0;
  --color-destructive: #DC2626;
  --color-destructive-bg: #FEE2E2;
  --color-warning: #D97706;
  --color-warning-bg: #FEF3C7;
  --color-warning-fg: #92400E;
  --color-success-fg: #065F46;
  --radius-sm: 6px;
  --radius-md: 8px;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
}
*, *::before, *::after { box-sizing: border-box; }
html { overflow-x: hidden; scroll-padding-top: 72px; }
body {
  font-family: 'Rubik', 'Nunito Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  margin: 0;
  padding: 0;
  background: var(--color-bg);
  color: var(--color-fg);
  overflow-x: hidden;
  max-width: 100vw;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}
#app { max-width: none; width: 100%; margin: 0; padding: 0; }
.tnum { font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
</style></head><body><div id="app">${body}</div></body></html>`;
}

const DASHBOARD_HTML = htmlPage(`
<header class="topbar">
  <div class="brand">
    <h1 id="shopName">FastBill</h1>
    <span class="tag">Dashboard</span>
  </div>
  <div class="topbar-right">
    <button type="button" class="btn ghost" id="backupBtn" title="Save local database backup">Backup DB</button>
    <a href="/api/backup/download" class="btn ghost" title="Download SQLite database snapshot">Download DB</a>
    <a href="/" class="btn ghost">${ICON_ARROW_LEFT} Back to POS</a>
  </div>
</header>
<main class="dashboard-wrap">
  <div class="alert-row" id="alert-row" style="display:none" role="alert">
    <div class="alert alert-warning">${ICON_ALERT} <div><strong>Low Stock:</strong> <span id="alert-msg"></span></div></div>
  </div>
  <div class="kpi-row">
    <div class="kpi-card">
      <div class="kpi-label">Today's Sales</div>
      <div class="kpi-value tnum" id="today-sales">₹0.00</div>
      <div class="kpi-delta" id="today-count">0 sales</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Low Stock Alerts</div>
      <div class="kpi-value tnum" id="low-stock-count">0</div>
      <div class="kpi-delta" id="low-stock-label">items need restock</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Customer Dues</div>
      <div class="kpi-value tnum" id="customer-dues-total">₹0.00</div>
      <div class="kpi-delta" id="customer-dues-count">0 customers</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Avg Order Value</div>
      <div class="kpi-value tnum" id="avg-order">₹0.00</div>
      <div class="kpi-delta" id="avg-order-label">per transaction</div>
    </div>
  </div>
  <div class="chart-row">
    <div class="card chart-card">
      <div class="card-header">
        <h3>Sales Trend (Today)</h3>
        <span class="badge" id="chart-badge">—</span>
      </div>
      <div class="chart-body" id="sales-chart">Loading chart…</div>
    </div>
    <div class="card table-card">
      <div class="card-header">
        <h3>Recent Sales</h3>
        <span class="badge" id="recent-count-badge">0</span>
      </div>
      <div class="table-wrap" id="recent-sales-wrap">Loading…</div>
    </div>
  </div>
  <div class="card" id="low-stock-card">
    <div class="card-header" style="flex-wrap:wrap;gap:10px">
      <div style="display:flex;align-items:center;gap:8px">
        <h3>Low Stock Alerts</h3>
        <span class="badge" id="low-stock-badge">0</span>
      </div>
      <div class="low-stock-toolbar">
        <div class="filter-pills" id="low-stock-filters">
          <button type="button" class="filter-pill active" data-filter="all">All</button>
          <button type="button" class="filter-pill" data-filter="out">Out of Stock</button>
          <button type="button" class="filter-pill" data-filter="low">Low</button>
        </div>
        <input id="low-stock-search" class="dash-search" placeholder="Search low stock…" aria-label="Search low stock items">
      </div>
    </div>
    <div class="table-wrap" id="low-stock-wrap">Loading…</div>
  </div>
</main>
<div id="dash-modal-backdrop" class="dash-modal-backdrop" style="display:none">
  <div class="dash-modal" role="dialog" aria-modal="true" aria-labelledby="dash-modal-title">
    <div class="card-header">
      <h3 id="dash-modal-title">Restock Item</h3>
      <button type="button" class="btn sm secondary" id="dash-modal-close" aria-label="Close">×</button>
    </div>
    <form id="dash-modal-form" style="padding:16px;display:flex;flex-direction:column;gap:12px">
      <div id="dash-modal-sub" style="font-size:0.875rem;color:var(--color-muted-fg)"></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <div style="display:flex;flex-direction:column;gap:4px">
          <label for="restock-qty" style="font-size:0.72rem;font-weight:700;color:var(--color-muted-fg);text-transform:uppercase">Quantity (+)</label>
          <input id="restock-qty" type="number" step="any" min="0.001" required style="padding:8px 10px;border:1px solid var(--color-border);border-radius:var(--radius-sm);font-size:0.95rem;min-height:42px">
        </div>
        <div style="display:flex;flex-direction:column;gap:4px">
          <label for="restock-cost" style="font-size:0.72rem;font-weight:700;color:var(--color-muted-fg);text-transform:uppercase">Unit Cost (₹)</label>
          <input id="restock-cost" type="number" step="0.01" min="0" placeholder="0.00" style="padding:8px 10px;border:1px solid var(--color-border);border-radius:var(--radius-sm);font-size:0.95rem;min-height:42px">
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <div style="display:flex;flex-direction:column;gap:4px">
          <label for="restock-supplier" style="font-size:0.72rem;font-weight:700;color:var(--color-muted-fg);text-transform:uppercase">Supplier (Optional)</label>
          <input id="restock-supplier" placeholder="Supplier name" style="padding:8px 10px;border:1px solid var(--color-border);border-radius:var(--radius-sm);font-size:0.95rem;min-height:42px">
        </div>
        <div style="display:flex;flex-direction:column;gap:4px">
          <label for="restock-ref" style="font-size:0.72rem;font-weight:700;color:var(--color-muted-fg);text-transform:uppercase">Bill / Ref #</label>
          <input id="restock-ref" placeholder="PO / Bill #" style="padding:8px 10px;border:1px solid var(--color-border);border-radius:var(--radius-sm);font-size:0.95rem;min-height:42px">
        </div>
      </div>
      <div id="dash-modal-err" style="display:none;color:var(--color-destructive);font-size:0.85rem;font-weight:600"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px">
        <button type="button" class="btn sm secondary" id="dash-modal-cancel">Cancel</button>
        <button type="submit" class="btn sm primary">Add Stock</button>
      </div>
    </form>
  </div>
</div>
<style>
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: var(--color-primary);
  color: var(--color-on-primary);
  padding: var(--space-3) var(--space-5);
  border-bottom: 1px solid var(--color-primary-dark);
  margin-bottom: var(--space-5);
}
.brand { display: flex; align-items: center; gap: var(--space-2); }
.brand h1 { margin: 0; font-size: 1.15rem; font-weight: 700; letter-spacing: -0.02em; }
.tag {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  background: rgba(255,255,255,0.14);
  color: #E2E8F0;
}
.topbar-right { display: flex; gap: var(--space-2); align-items: center; }
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
  text-decoration: none;
  min-height: 40px;
}
.btn svg { width: 16px; height: 16px; flex: none; }
.btn.ghost { background: rgba(255,255,255,0.12); color: #fff; border-color: rgba(255,255,255,0.22); }
.btn.ghost:hover { background: rgba(255,255,255,0.22); }
.btn:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
.topbar .btn:focus-visible { outline-color: #FFFFFF; }
.dashboard-wrap { max-width: 1280px; margin: 0 auto; padding: 0 var(--space-4) var(--space-6); }
.kpi-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--space-3); margin-bottom: var(--space-5); }
.kpi-card {
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
.kpi-label { font-size: 0.75rem; font-weight: 700; color: var(--color-muted-fg); text-transform: uppercase; letter-spacing: 0.04em; }
.kpi-value { font-size: 1.75rem; font-weight: 700; color: var(--color-fg); line-height: 1.2; }
.kpi-delta { font-size: 0.825rem; color: var(--color-accent); font-weight: 600; }
.kpi-delta.warn { color: var(--color-warning); }
.chart-row { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-4); margin-bottom: var(--space-5); }
@media (max-width: 900px) { .chart-row { grid-template-columns: 1fr; } }
.card {
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
}
.card-header {
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--color-bg);
}
.card-header h3 { margin: 0; font-size: 0.95rem; font-weight: 700; color: var(--color-fg); }
.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.72rem;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: var(--radius-sm);
  background: var(--color-muted);
  color: var(--color-primary);
}
.badge svg { width: 14px; height: 14px; }
.chart-body { padding: var(--space-4); color: var(--color-muted-fg); font-size: 0.875rem; }
.bar-chart { display: flex; align-items: flex-end; gap: var(--space-2); height: 180px; padding: var(--space-4) 0 var(--space-1); border-bottom: 1px solid var(--color-border); }
.bar-col { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; min-width: 28px; }
.bar-fill { width: 100%; max-width: 40px; background: var(--color-accent); border-radius: 4px 4px 0 0; transition: background-color 150ms ease, height 200ms ease; }
.bar-col:hover .bar-fill { background: var(--color-accent-hover); }
.bar-val { font-size: 0.7rem; font-weight: 700; color: var(--color-fg); margin-bottom: 4px; }
.bar-time { font-size: 0.7rem; color: var(--color-muted-fg); margin-top: 6px; white-space: nowrap; }
.table-wrap { padding: 0; overflow-x: auto; max-height: 340px; }
table { width: 100%; border-collapse: collapse; font-size: 0.875rem; }
th, td { padding: 10px var(--space-4); text-align: left; border-bottom: 1px solid var(--color-border); }
th { font-weight: 700; color: var(--color-muted-fg); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.04em; background: var(--color-bg); position: sticky; top: 0; }
tbody tr:hover { background: var(--color-bg); }
.alert-row { margin-bottom: var(--space-4); }
.alert { padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); display: flex; align-items: flex-start; gap: 10px; font-size: 0.875rem; }
.alert svg { width: 18px; height: 18px; flex: none; margin-top: 1px; }
.alert-warning { background: var(--color-warning-bg); color: var(--color-warning-fg); border: 1px solid #FDE68A; }
.empty-state { padding: var(--space-6) var(--space-4); text-align: center; color: var(--color-muted-fg); font-size: 0.875rem; }
.btn.sm { min-height: 32px; padding: 4px 10px; font-size: 0.78rem; }
.btn.primary { background: var(--color-accent); color: #fff; border-color: var(--color-accent); }
.btn.primary:hover { background: var(--color-accent-hover); }
.btn.secondary { background: var(--color-card); color: var(--color-fg); border-color: var(--color-border); }
.btn.secondary:hover { background: var(--color-muted); }
.low-stock-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.filter-pills { display: inline-flex; gap: 4px; }
.filter-pill { padding: 5px 10px; border: 1px solid var(--color-border); border-radius: var(--radius-sm); background: var(--color-card); color: var(--color-fg); font-size: 0.78rem; font-weight: 600; cursor: pointer; min-height: 32px; }
.filter-pill.active { background: var(--color-primary); color: #fff; border-color: var(--color-primary); }
.dash-search { padding: 5px 10px; border: 1px solid var(--color-border); border-radius: var(--radius-sm); font-size: 0.85rem; min-height: 32px; background: var(--color-card); color: var(--color-fg); }
.badge.out { background: var(--color-destructive-bg); color: var(--color-destructive); }
.badge.low { background: var(--color-warning-bg); color: var(--color-warning-fg); }
.dash-modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.5); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 100; }
.dash-modal { width: 100%; max-width: 400px; background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-md); overflow: hidden; }
</style>
<script>
const ICON_ALERT_JS = ${JSON.stringify(ICON_ALERT)};
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
async function api(path, opts={}){const o={method:'GET',headers:{'Content-Type':'application/json'},...opts};if(o.body)o.body=JSON.stringify(o.body);const r=await fetch(path,o);const text=await r.text();if(!r.ok)throw new Error(text||('HTTP '+r.status));return text?JSON.parse(text):null;}
async function load(){
  const today=new Date().toISOString().slice(0,10);
  const [shop,daily,low,customers]=await Promise.all([
    api('/api/shop').catch(()=>null),
    api('/api/reports/daily?date='+today),
    api('/api/reports/low-stock'),
    api('/api/customers')
  ]);
  if(shop && shop.shop_name){document.getElementById('shopName').textContent=shop.shop_name;}
  const sales=daily.summary.total_sales||0;
  const count=daily.summary.count||0;
  document.getElementById('today-sales').textContent='₹'+sales.toFixed(2);
  document.getElementById('today-count').textContent=count+(count===1?' sale':' sales');
  const avg = count ? (sales/count).toFixed(2) : '0.00';
  document.getElementById('avg-order').textContent='₹'+avg;
  const lowItems=low.filter(function(i){return i.quantity<=i.low_stock_threshold;});
  const lowCountEl=document.getElementById('low-stock-count');
  const lowLabelEl=document.getElementById('low-stock-label');
  lowCountEl.textContent=lowItems.length;
  lowLabelEl.textContent=lowItems.length===1?'item needs restock':'items need restock';
  if(lowItems.length>0){lowLabelEl.classList.add('warn');}else{lowLabelEl.classList.remove('warn');}
  const dues=customers.filter(function(c){return c.credit_balance>0;});
  const duesTotal=dues.reduce(function(s,c){return s+c.credit_balance;},0);
  const duesCountEl=document.getElementById('customer-dues-count');
  document.getElementById('customer-dues-total').textContent='₹'+duesTotal.toFixed(2);
  duesCountEl.textContent=dues.length+(dues.length===1?' customer':' customers');
  if(duesTotal>0){duesCountEl.classList.add('warn');}else{duesCountEl.classList.remove('warn');}
  const alertRow=document.getElementById('alert-row');
  const alertMsg=document.getElementById('alert-msg');
  const badge=document.getElementById('chart-badge');
  const outCount=lowItems.filter(function(i){return Number(i.quantity||0)<=0;}).length;
  window.__lowStockItems=lowItems.slice().sort(function(a,b){return Number(a.quantity||0)-Number(b.quantity||0);});
  if(lowItems.length>0){
    alertRow.style.display='block';
    alertMsg.textContent=lowItems.length+(lowItems.length===1?' item needs restock':' items need restock')+(outCount>0?' ('+outCount+' out of stock)':'')+' — see Low Stock Alerts below.';
    badge.innerHTML=ICON_ALERT_JS+' '+lowItems.length+' low stock';
    badge.style.background='var(--color-warning-bg)';
    badge.style.color='var(--color-warning-fg)';
  }else{
    alertRow.style.display='none';
    badge.textContent='All stock OK';
    badge.style.background='var(--color-accent-soft)';
    badge.style.color='var(--color-success-fg)';
  }
  renderLowStockTable();
  const chartEl=document.getElementById('sales-chart');
  const salesList=daily.sales||[];
  document.getElementById('recent-count-badge').textContent=salesList.length;
  if(salesList.length===0){chartEl.innerHTML='<div class="empty-state">No sales recorded today</div>';}
  else{chartEl.innerHTML=renderSimpleBarChart(salesList.slice(-12));}
  const wrap=document.getElementById('recent-sales-wrap');
  if(salesList.length===0){wrap.innerHTML='<div class="empty-state">No sales recorded today</div>';}
  else{wrap.innerHTML='<table><thead><tr><th>Invoice</th><th>Time</th><th>Payment</th><th>Total</th></tr></thead><tbody>'+salesList.map(function(s){var dt=(s.created_at||'').replace(' ','T');var t=dt.split('T')[1];t=t?t.slice(0,5):'--';var isCredit=s.payment_type==='credit';return '<tr><td class="tnum"><a href="/?invoice='+encodeURIComponent(s.id)+'" style="color:var(--color-accent);font-weight:700;text-decoration:none" title="View & print receipt">'+esc(s.invoice_no)+'</a></td><td class="tnum">'+esc(t)+'</td><td><span class="badge" style="background:'+(isCredit?'var(--color-warning-bg)':'var(--color-accent-soft)')+';color:'+(isCredit?'var(--color-warning-fg)':'var(--color-success-fg)')+';">'+esc(s.payment_type)+'</span></td><td class="tnum"><strong>₹'+s.total.toFixed(2)+'</strong></td></tr>';}).join('')+'</tbody></table>';}
}
function renderSimpleBarChart(sales){
  var max=Math.max.apply(null,sales.map(function(s){return s.total;}))||1;
  var html='<div class="bar-chart" role="img" aria-label="Bar chart of recent sales today">';
  sales.forEach(function(s){
    var pct=Math.max(6, Math.round((s.total/max)*100));
    var dt=(s.created_at||'').replace(' ','T');var t=dt.split('T')[1];t=t?t.slice(0,5):'--';
    html+='<div class="bar-col" title="'+esc(s.invoice_no)+' — ₹'+s.total.toFixed(2)+'"><div class="bar-val tnum">₹'+s.total.toFixed(0)+'</div><div class="bar-fill" style="height:'+pct+'%"></div><div class="bar-time tnum">'+esc(t)+'</div></div>';
  });
  html+='</div>';
  return html;
}
var lowFilter='all';
function renderLowStockTable(){
  var all=window.__lowStockItems||[];
  var q=(document.getElementById('low-stock-search').value||'').trim().toLowerCase();
  var list=all.filter(function(i){
    var qty=Number(i.quantity||0);
    if(lowFilter==='out'&&qty>0)return false;
    if(lowFilter==='low'&&qty<=0)return false;
    if(q&&!((i.name||'').toLowerCase().includes(q)||(i.sku||'').toLowerCase().includes(q)||(i.barcode||'').toLowerCase().includes(q)))return false;
    return true;
  });
  var b=document.getElementById('low-stock-badge');
  b.textContent=list.length;
  var wrap=document.getElementById('low-stock-wrap');
  if(list.length===0){
    wrap.innerHTML='<div class="empty-state">'+(all.length===0?'All items are well stocked.':'No matching low stock items.')+'</div>';
    return;
  }
  wrap.innerHTML='<table><thead><tr><th>Product</th><th>In Stock</th><th>Min</th><th>Status</th><th></th></tr></thead><tbody>'+list.map(function(i){
    var qty=Number(i.quantity||0);
    var isOut=qty<=0;
    return '<tr>'+
      '<td><strong>'+esc(i.name)+'</strong>'+(i.sku?'<div style="font-size:0.75rem;color:var(--color-muted-fg)">'+esc(i.sku)+'</div>':'')+'</td>'+
      '<td class="tnum" style="font-weight:700;color:'+(isOut?'var(--color-destructive)':'var(--color-warning-fg)')+'">'+qty+' '+esc(i.unit)+'</td>'+
      '<td class="tnum">'+Number(i.low_stock_threshold||0)+' '+esc(i.unit)+'</td>'+
      '<td><span class="badge '+(isOut?'out':'low')+'">'+(isOut?'OUT':'LOW')+'</span></td>'+
      '<td style="text-align:right"><button type="button" class="btn sm secondary" data-id="'+i.id+'" data-name="'+esc(i.name)+'" data-unit="'+esc(i.unit)+'" data-qty="'+qty+'" onclick="openRestockModal(this.dataset.id,this.dataset.name,this.dataset.unit,this.dataset.qty)">+ Restock</button></td>'+
    '</tr>';
  }).join('')+'</tbody></table>';
}
document.querySelectorAll('#low-stock-filters .filter-pill').forEach(function(btn){
  btn.onclick=function(){
    lowFilter=btn.dataset.filter||'all';
    document.querySelectorAll('#low-stock-filters .filter-pill').forEach(function(b){b.classList.toggle('active',b===btn);});
    renderLowStockTable();
  };
});
document.getElementById('low-stock-search').oninput=renderLowStockTable;

var restockPid=null;
function closeRestockModal(){document.getElementById('dash-modal-backdrop').style.display='none';restockPid=null;}
window.openRestockModal=function(id,name,unit,qty){
  restockPid=Number(id);
  document.getElementById('dash-modal-title').textContent='Restock — '+name;
  document.getElementById('dash-modal-sub').textContent='Current stock: '+qty+' '+unit;
  document.getElementById('restock-qty').value='';
  document.getElementById('restock-cost').value='';
  document.getElementById('restock-supplier').value='';
  document.getElementById('restock-ref').value='';
  document.getElementById('dash-modal-err').style.display='none';
  document.getElementById('dash-modal-backdrop').style.display='flex';
  document.getElementById('restock-qty').focus();
};
document.getElementById('dash-modal-close').onclick=closeRestockModal;
document.getElementById('dash-modal-cancel').onclick=closeRestockModal;
document.getElementById('dash-modal-backdrop').onclick=function(e){if(e.target===this)closeRestockModal();};
document.getElementById('dash-modal-form').onsubmit=async function(e){
  e.preventDefault();
  var q=parseFloat(document.getElementById('restock-qty').value);
  var costRaw=document.getElementById('restock-cost').value;
  var errEl=document.getElementById('dash-modal-err');
  if(isNaN(q)||q<=0){errEl.textContent='Enter a positive quantity.';errEl.style.display='block';return;}
  try{
    var res=await api('/api/purchases',{method:'POST',body:{
      supplier_name:document.getElementById('restock-supplier').value.trim()||null,
      supplier_invoice_no:document.getElementById('restock-ref').value.trim()||null,
      items:[{product_id:restockPid,quantity:q,unit_cost:costRaw!==''?parseFloat(costRaw):undefined}]
    }});
    closeRestockModal();
    await load();
    var ar=document.getElementById('alert-row');
    var am=document.getElementById('alert-msg');
    if(res&&res.purchase&&ar&&am){
      ar.style.display='block';
      am.innerHTML='Restocked! Purchase receipt <strong>'+esc(res.purchase.purchase_no)+'</strong> created. <a href="/?purchase='+encodeURIComponent(res.purchase.id)+'" style="color:var(--color-accent);font-weight:700">View / Print Receipt →</a>';
    }
  }catch(err){
    errEl.textContent=err.message;errEl.style.display='block';
  }
};
document.getElementById('backupBtn').onclick=async function(){
  var b=this;b.disabled=true;b.textContent='Backing up…';
  try{
    var r=await api('/api/backup',{method:'POST'});
    b.textContent='Saved ('+(r.size_bytes/1024).toFixed(0)+' KB)';
    setTimeout(function(){b.textContent='Backup DB';b.disabled=false;},3000);
  }catch(e){
    b.textContent='Backup failed';
    setTimeout(function(){b.textContent='Backup DB';b.disabled=false;},3000);
  }
};
load().catch(e=>{console.error(e);document.body.innerHTML+='<div class="dashboard-wrap"><div class="alert alert-warning" role="alert">Error loading dashboard: '+esc(e.message)+'</div></div>';});
</script>
`);

const UPI_QRCODE_HTML = htmlPage(`
<main class="cd-wrap">
  <div class="cd-card">
    <div class="cd-header">
      <h1 id="cd-shop">FastBill</h1>
      <span class="cd-badge" id="cd-badge">Ready</span>
    </div>
    <div class="cd-body" id="cd-body">
      <div class="cd-idle">Welcome! Ready for checkout.</div>
    </div>
  </div>
</main>
<style>
.cd-wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: var(--space-5); background: var(--color-bg); }
.cd-card { width: 100%; max-width: 440px; background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-md); overflow: hidden; text-align: center; }
.cd-header { display: flex; justify-content: space-between; align-items: center; padding: var(--space-4) var(--space-5); background: var(--color-primary); color: #fff; }
.cd-header h1 { margin: 0; font-size: 1.25rem; font-weight: 700; }
.cd-badge { font-size: 0.75rem; font-weight: 700; padding: 4px 10px; border-radius: var(--radius-sm); background: rgba(255,255,255,0.16); color: #fff; text-transform: uppercase; letter-spacing: 0.04em; }
.cd-badge.paying { background: var(--color-accent); }
.cd-badge.paid { background: #16A34A; }
.cd-body { padding: var(--space-6) var(--space-5); display: flex; flex-direction: column; align-items: center; gap: var(--space-4); }
.cd-amount { font-size: 2.5rem; font-weight: 800; color: var(--color-fg); line-height: 1.1; }
.cd-qr { padding: var(--space-3); background: #fff; border: 1px solid var(--color-border); border-radius: var(--radius-md); display: inline-flex; }
.cd-upi { font-size: 0.9rem; color: var(--color-muted-fg); word-break: break-all; }
.cd-idle { padding: var(--space-6) var(--space-3); font-size: 1.1rem; font-weight: 600; color: var(--color-muted-fg); }
.cd-paid { padding: var(--space-5) var(--space-3); font-size: 1.25rem; font-weight: 700; color: var(--color-accent); }
</style>
<script>
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let lastUpdated = 0;
async function pollDisplay() {
  try {
    const r = await fetch('/api/upi-display');
    if (!r.ok) return;
    const d = await r.json();
    if (d.updated_at === lastUpdated) return;
    lastUpdated = d.updated_at;
    document.getElementById('cd-shop').textContent = d.shop_name || 'FastBill';
    const badge = document.getElementById('cd-badge');
    const body = document.getElementById('cd-body');
    badge.className = 'cd-badge ' + (d.status || 'idle');
    if (d.status === 'paying') {
      badge.textContent = 'Scan to Pay';
      body.innerHTML =
        '<div class="cd-amount tnum">₹' + Number(d.amount || 0).toFixed(2) + '</div>' +
        (d.qr_svg ? '<div class="cd-qr">' + d.qr_svg + '</div>' : '<div class="cd-idle">Pay via UPI</div>') +
        (d.upi_id ? '<div class="cd-upi">UPI ID: <strong>' + esc(d.upi_id) + '</strong></div>' : '');
    } else if (d.status === 'paid') {
      badge.textContent = 'Paid';
      body.innerHTML =
        '<div class="cd-amount tnum">₹' + Number(d.amount || 0).toFixed(2) + '</div>' +
        '<div class="cd-paid">Payment Received! Thank you!</div>';
    } else {
      badge.textContent = 'Ready';
      body.innerHTML = '<div class="cd-idle">Welcome! Ready for checkout.</div>';
    }
  } catch (e) {}
}
pollDisplay();
setInterval(pollDisplay, 800);
</script>
`);

const LABELS_HTML = htmlPage(`
<style id="lDynamicPageStyle">@page { size: A4 portrait; margin: 0; }</style>
<header class="topbar no-print">
  <div class="brand">
    <h1>FastBill</h1>
    <span class="tag">Labels</span>
  </div>
  <div class="topbar-right">
    <a href="/dashboard" class="btn ghost">${ICON_CHART} Dashboard</a>
    <a href="/" class="btn ghost">${ICON_ARROW_LEFT} Back to POS</a>
    <button type="button" class="btn primary" id="lPrintBtn">${ICON_PRINTER} Print Sheet</button>
  </div>
</header>

<main class="labels-wrap">
  <section class="labels-controls no-print" aria-label="Label sheet configuration and queue">
    <div class="lcard">
      <div class="lcard-hdr">
        <h2>Sheet Layout</h2>
        <div style="display:flex;gap:6px">
          <button type="button" class="btn secondary sm" id="lTestBtn">Calibration Grid</button>
          <button type="button" class="btn secondary sm" id="lClearBtn">Clear Queue</button>
        </div>
      </div>
      <div class="lform-grid">
        <div class="lfld span-2">
          <label for="lPreset">Sticker Sheet Preset</label>
          <select id="lPreset">
            <option value="a4-3x8">A4 — 3 × 8 (24 stickers · 63.5 × 33.9 mm)</option>
            <option value="a4-4x10">A4 — 4 × 10 (40 stickers · 48.5 × 25.4 mm)</option>
            <option value="a4-3x10">A4 — 3 × 10 (30 stickers · 63.5 × 29.6 mm)</option>
            <option value="a4-2x5">A4 — 2 × 5 (10 stickers · 99.1 × 57 mm)</option>
            <option value="letter-3x10">Letter — 3 × 10 (30 stickers · 66.7 × 25.4 mm)</option>
            <option value="custom">Custom Dimensions…</option>
          </select>
        </div>
        <div class="lfld">
          <label for="lSkip">Skip Slots (Sheet 1)</label>
          <input id="lSkip" type="number" min="0" max="99" value="0">
        </div>
        <div class="lfld">
          <label for="lPageSize">Paper Size</label>
          <select id="lPageSize">
            <option value="a4">A4 (210 × 297 mm)</option>
            <option value="letter">Letter (215.9 × 279.4 mm)</option>
          </select>
        </div>
      </div>

      <div id="lCustomBox" class="lform-grid" style="margin-top:var(--space-2);display:none">
        <div class="lfld"><label for="lCols">Columns</label><input id="lCols" type="number" min="1" max="8" value="3"></div>
        <div class="lfld"><label for="lRows">Rows</label><input id="lRows" type="number" min="1" max="20" value="8"></div>
        <div class="lfld"><label for="lPadTop">Top Margin (mm)</label><input id="lPadTop" type="number" step="0.5" min="0" max="40" value="12"></div>
        <div class="lfld"><label for="lPadBottom">Bottom Margin (mm)</label><input id="lPadBottom" type="number" step="0.5" min="0" max="40" value="12"></div>
        <div class="lfld"><label for="lPadX">Side Margin (mm)</label><input id="lPadX" type="number" step="0.5" min="0" max="40" value="7"></div>
        <div class="lfld"><label for="lGapX">Col Gap (mm)</label><input id="lGapX" type="number" step="0.5" min="0" max="20" value="2.5"></div>
        <div class="lfld"><label for="lGapY">Row Gap (mm)</label><input id="lGapY" type="number" step="0.5" min="0" max="20" value="2"></div>
      </div>

      <div class="lchecks">
        <label class="lcheck"><input type="checkbox" id="lPrintBorders"> Print cut-guide borders</label>
      </div>
      <p class="lhint">In the print dialog, choose <strong>Scale: 100% (Actual size)</strong> and <strong>Margins: None</strong>.</p>
    </div>

    <div class="lcard">
      <div class="lcard-hdr">
        <h2>Sticker Queue</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn secondary sm" id="lAddLowBtn">+ Low Stock</button>
          <button type="button" class="btn secondary sm" id="lGenMissingBtn">Gen Missing Barcodes</button>
        </div>
      </div>
      <div class="lsearch-wrap">
        <input id="lSearch" placeholder="Search or scan product by name, SKU, barcode, bin…" autocomplete="off" aria-label="Search products for labels">
        <div id="lSearchResults" class="lsearch-results" style="display:none"></div>
      </div>
      <div id="lQueueList" class="lqueue-list">
        <div class="lqueue-empty">Search and add products above, or open from Stock / Purchase Bill.</div>
      </div>
      <div id="lSummary" class="lsummary">0 stickers queued</div>
    </div>
  </section>

  <section class="labels-preview-pane" aria-label="Sticker sheet print preview">
    <div class="lpreview-bar no-print">
      <strong id="lPreviewTitle">Sheet Preview</strong>
      <span id="lPreviewInfo" class="tnum"></span>
    </div>
    <div id="lSheetContainer" class="lsheet-container"></div>
  </section>
</main>

<div id="lToastContainer" class="toast-container no-print" aria-live="polite" aria-atomic="true"></div>

<style>
.topbar {
  display: flex; align-items: center; justify-content: space-between;
  background: var(--color-primary); color: var(--color-on-primary);
  padding: var(--space-2) var(--space-4); border-bottom: 1px solid var(--color-primary-dark);
  margin-bottom: var(--space-4); gap: var(--space-3); flex-wrap: wrap;
}
.brand { display: flex; align-items: center; gap: var(--space-2); }
.brand h1 { margin: 0; font-size: 1.15rem; font-weight: 700; letter-spacing: -0.02em; }
.tag {
  font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em;
  padding: 2px 8px; background: rgba(255,255,255,0.14); color: #E2E8F0; border-radius: var(--radius-sm);
}
.topbar-right { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; }
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  padding: 8px 14px; border-radius: var(--radius-sm); border: 1px solid transparent;
  font-size: 0.875rem; font-weight: 600; cursor: pointer; text-decoration: none;
  min-height: 40px; white-space: nowrap;
}
.btn.sm { min-height: 32px; padding: 4px 10px; font-size: 0.78rem; }
.btn svg { width: 16px; height: 16px; flex: none; }
.btn.primary { background: var(--color-accent); color: #fff; border-color: var(--color-accent); }
.btn.primary:hover { background: var(--color-accent-hover); }
.btn.secondary { background: var(--color-card); color: var(--color-fg); border-color: var(--color-border); }
.btn.secondary:hover { background: var(--color-muted); }
.btn.ghost { background: rgba(255,255,255,0.12); color: #fff; border-color: rgba(255,255,255,0.22); min-height: 36px; padding: 6px 12px; }
.btn.ghost:hover { background: rgba(255,255,255,0.22); }
.btn.danger-outline { background: #fff; color: var(--color-destructive); border-color: #FECACA; }
.btn.danger-outline:hover { background: var(--color-destructive-bg); }

.labels-wrap {
  max-width: 1520px; margin: 0 auto; padding: 0 var(--space-4) var(--space-6);
  display: grid; grid-template-columns: 420px minmax(0, 1fr); gap: var(--space-4); align-items: start;
}
@media (max-width: 980px) { .labels-wrap { grid-template-columns: 1fr; } }
.labels-controls { display: flex; flex-direction: column; gap: var(--space-3); min-width: 0; }
.lcard {
  background: var(--color-card); border: 1px solid var(--color-border);
  border-radius: var(--radius-md); padding: var(--space-4);
}
.lcard-hdr { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: var(--space-3); }
.lcard-hdr h2 { margin: 0; font-size: 0.95rem; font-weight: 700; }
.lform-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-2); }
.lfld { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.lfld.span-2 { grid-column: span 2; }
.lfld label { font-size: 0.72rem; font-weight: 700; color: var(--color-muted-fg); text-transform: uppercase; letter-spacing: 0.03em; }
.lfld input, .lfld select {
  width: 100%; min-width: 0; padding: 7px 10px; border: 1px solid var(--color-border);
  border-radius: var(--radius-sm); font-size: 0.875rem; background: #fff; color: var(--color-fg); min-height: 38px;
}
.lchecks { display: flex; flex-wrap: wrap; gap: 12px; margin-top: var(--space-3); }
.lcheck { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; font-weight: 600; color: var(--color-fg); cursor: pointer; }
.lcheck input { width: 16px; height: 16px; accent-color: var(--color-accent); }
.lhint { margin: var(--space-2) 0 0; font-size: 0.78rem; color: var(--color-muted-fg); }

.lsearch-wrap { position: relative; margin-bottom: var(--space-2); }
.lsearch-wrap input {
  width: 100%; padding: 8px 12px; border: 1px solid var(--color-border);
  border-radius: var(--radius-sm); font-size: 0.88rem; min-height: 40px;
}
.lsearch-results {
  position: absolute; left: 0; right: 0; top: calc(100% + 4px); z-index: 25;
  background: #fff; border: 1px solid var(--color-border); border-radius: var(--radius-sm);
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.12); max-height: 240px; overflow-y: auto;
}
.lsearch-item {
  width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 8px;
  padding: 8px 10px; border: none; border-bottom: 1px solid var(--color-border);
  background: #fff; text-align: left; cursor: pointer; font-size: 0.84rem;
}
.lsearch-item:last-child { border-bottom: none; }
.lsearch-item:hover { background: var(--color-accent-soft); }

.lqueue-list { border: 1px solid var(--color-border); border-radius: var(--radius-sm); max-height: 360px; overflow-y: auto; }
.lqueue-empty { padding: 18px 12px; text-align: center; font-size: 0.84rem; color: var(--color-muted-fg); }
.lqueue-row {
  display: flex; align-items: center; gap: 8px; padding: 8px 10px;
  border-bottom: 1px solid var(--color-border);
}
.lqueue-row:last-child { border-bottom: none; }
.lqueue-info { flex: 1; min-width: 0; }
.lqueue-name { font-size: 0.85rem; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lqueue-sub { font-size: 0.74rem; color: var(--color-muted-fg); display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.lqueue-warn { color: var(--color-warning-fg); font-weight: 700; }
.lqueue-qty { width: 64px; padding: 5px 6px; border: 1px solid var(--color-border); border-radius: var(--radius-sm); font-size: 0.85rem; text-align: center; min-height: 34px; }
.lsummary { margin-top: var(--space-2); font-size: 0.82rem; font-weight: 600; color: var(--color-muted-fg); }

.labels-preview-pane {
  background: var(--color-muted); border: 1px solid var(--color-border);
  border-radius: var(--radius-md); padding: var(--space-3); min-width: 0;
}
.lpreview-bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-3); font-size: 0.85rem; color: var(--color-secondary); }
.lsheet-container { display: flex; flex-direction: column; align-items: center; gap: var(--space-4); overflow-x: auto; }

.sheet-page {
  width: var(--page-w, 210mm);
  height: var(--page-h, 297mm);
  padding: var(--pad-top, 12mm) var(--pad-x, 7mm) var(--pad-bottom, 12mm);
  background: #FFFFFF;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.12);
  display: grid;
  grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr));
  grid-template-rows: repeat(var(--rows, 8), minmax(0, 1fr));
  column-gap: var(--gap-x, 2.5mm);
  row-gap: var(--gap-y, 2mm);
  overflow: hidden;
  flex: none;
}

.sticker-cell {
  border: 1px dashed #CBD5E1;
  border-radius: 2px;
  padding: 1.8mm 2.2mm;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
  min-width: 0;
  min-height: 0;
  background: #FFFFFF;
}
.sticker-cell.blank { border-color: transparent; background: transparent; }
.sticker-cell.calib {
  border: 1px solid #334155;
  align-items: center;
  justify-content: center;
  font-size: 8pt;
  font-weight: 700;
  color: #334155;
}
.st-name {
  font-size: 7.8pt;
  font-weight: 700;
  line-height: 1.15;
  color: #0F172A;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.st-barcode {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.6mm 0;
  overflow: hidden;
}
.st-barcode svg { width: 100%; height: 100%; max-height: 100%; display: block; }
.st-nobarcode {
  font-size: 7pt; color: #92400E; background: #FEF3C7;
  padding: 2px 6px; border-radius: 3px; font-weight: 600;
}
.st-meta {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 4px;
  min-width: 0;
  border-top: 0.25mm solid #E2E8F0;
  padding-top: 0.6mm;
}
.st-price { font-size: 8.8pt; font-weight: 800; color: #0F172A; white-space: nowrap; }
.st-right {
  display: flex;
  align-items: baseline;
  gap: 4px;
  min-width: 0;
  font-size: 6.8pt;
  font-weight: 600;
  color: #334155;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.st-bin {
  font-family: ui-monospace, monospace;
  font-weight: 700;
  color: #0F172A;
  overflow: hidden;
  text-overflow: ellipsis;
}

.toast-container { position: fixed; bottom: var(--space-4); right: var(--space-4); display: flex; flex-direction: column; gap: var(--space-2); z-index: 120; max-width: 360px; }
.toast { padding: 10px 14px; border-radius: var(--radius-sm); font-size: 0.875rem; font-weight: 600; background: var(--color-primary-dark); color: #fff; }
.toast.success { background: var(--color-accent-hover); }
.toast.error { background: var(--color-destructive); }
.toast.info { background: var(--color-primary-dark); }

@media screen and (max-width: 1200px) {
  .sheet-page { zoom: 0.72; }
}
@media screen and (max-width: 640px) {
  .sheet-page { zoom: 0.45; }
}

@media print {
  body { background: #FFFFFF !important; margin: 0 !important; padding: 0 !important; }
  .no-print { display: none !important; }
  .labels-wrap { display: block !important; max-width: none !important; padding: 0 !important; margin: 0 !important; }
  .labels-preview-pane { border: none !important; background: transparent !important; padding: 0 !important; margin: 0 !important; }
  .lsheet-container { display: block !important; overflow: visible !important; }
  .sheet-page {
    zoom: 1 !important;
    box-shadow: none !important;
    margin: 0 !important;
    height: calc(var(--page-h, 297mm) - 0.5mm) !important;
    page-break-after: always;
    break-after: page;
  }
  .sheet-page:last-child { page-break-after: auto; break-after: auto; }
  body:not(.print-borders) .sticker-cell:not(.calib) { border-color: transparent !important; }
  body.print-borders .sticker-cell:not(.blank) { border: 0.25mm dashed #94A3B8 !important; }
}
</style>

<script>
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const PRESETS = {
  'a4-3x8':    { page: 'a4',     cols: 3, rows: 8,  padTop: 12,   padBottom: 12,   padX: 7,   gapX: 2.5, gapY: 2   },
  'a4-4x10':   { page: 'a4',     cols: 4, rows: 10, padTop: 10,   padBottom: 10,   padX: 6,   gapX: 2,   gapY: 1.5 },
  'a4-3x10':   { page: 'a4',     cols: 3, rows: 10, padTop: 8,    padBottom: 8,    padX: 7,   gapX: 2.5, gapY: 0   },
  'a4-2x5':    { page: 'a4',     cols: 2, rows: 5,  padTop: 6,    padBottom: 6,    padX: 4.5, gapX: 2.5, gapY: 1   },
  'letter-3x10': { page: 'letter', cols: 3, rows: 10, padTop: 12.7, padBottom: 12.7, padX: 4.8, gapX: 3.2, gapY: 0 }
};

let allProducts = [];
let queue = []; // Array<{ product, qty }>
let svgCache = Object.create(null);
let calibrationMode = false;

function showToast(msg, type = 'info') {
  const c = $('lToastContainer');
  if (!c) return;
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  c.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

async function api(url, opts = {}) {
  const r = await fetch(url, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || ('HTTP ' + r.status));
  return data;
}

function getLayoutConfig() {
  const page = $('lPageSize').value === 'letter' ? 'letter' : 'a4';
  const pageW = page === 'letter' ? 215.9 : 210;
  const pageH = page === 'letter' ? 279.4 : 297;
  const cols = Math.max(1, Math.min(8, parseInt($('lCols').value, 10) || 3));
  const rows = Math.max(1, Math.min(20, parseInt($('lRows').value, 10) || 8));
  const padTop = Math.max(0, parseFloat($('lPadTop').value) || 0);
  const padBottom = Math.max(0, parseFloat($('lPadBottom').value) || 0);
  const padX = Math.max(0, parseFloat($('lPadX').value) || 0);
  const gapX = Math.max(0, parseFloat($('lGapX').value) || 0);
  const gapY = Math.max(0, parseFloat($('lGapY').value) || 0);
  const skip = Math.max(0, Math.min(cols * rows - 1, parseInt($('lSkip').value, 10) || 0));
  return { page, pageW, pageH, cols, rows, padTop, padBottom, padX, gapX, gapY, skip };
}

function applyPreset(name) {
  const p = PRESETS[name];
  $('lCustomBox').style.display = name === 'custom' ? 'grid' : 'none';
  if (p) {
    $('lPageSize').value = p.page;
    $('lCols').value = String(p.cols);
    $('lRows').value = String(p.rows);
    $('lPadTop').value = String(p.padTop);
    $('lPadBottom').value = String(p.padBottom);
    $('lPadX').value = String(p.padX);
    $('lGapX').value = String(p.gapX);
    $('lGapY').value = String(p.gapY);
  }
}

function savePrefs() {
  try {
    localStorage.setItem('fastbill_label_prefs', JSON.stringify({
      preset: $('lPreset').value,
      page: $('lPageSize').value,
      cols: $('lCols').value,
      rows: $('lRows').value,
      padTop: $('lPadTop').value,
      padBottom: $('lPadBottom').value,
      padX: $('lPadX').value,
      gapX: $('lGapX').value,
      gapY: $('lGapY').value,
      printBorders: $('lPrintBorders').checked
    }));
  } catch {}
}

function loadPrefs() {
  try {
    const raw = localStorage.getItem('fastbill_label_prefs');
    if (!raw) { applyPreset('a4-3x8'); return; }
    const p = JSON.parse(raw);
    if (p.preset && (PRESETS[p.preset] || p.preset === 'custom')) {
      $('lPreset').value = p.preset;
      applyPreset(p.preset);
    }
    if (p.preset === 'custom') {
      if (p.page) $('lPageSize').value = p.page;
      if (p.cols) $('lCols').value = p.cols;
      if (p.rows) $('lRows').value = p.rows;
      if (p.padTop != null) $('lPadTop').value = p.padTop;
      if (p.padBottom != null) $('lPadBottom').value = p.padBottom;
      if (p.padX != null) $('lPadX').value = p.padX;
      if (p.gapX != null) $('lGapX').value = p.gapX;
      if (p.gapY != null) $('lGapY').value = p.gapY;
    }
    $('lPrintBorders').checked = !!p.printBorders;
    document.body.classList.toggle('print-borders', !!p.printBorders);
  } catch {
    applyPreset('a4-3x8');
  }
}

function productCode(prod) {
  return (prod.barcode || '').trim() || (prod.sku || '').trim();
}

async function ensureBarcodesLoaded() {
  const missing = [];
  for (const item of queue) {
    const code = productCode(item.product);
    if (code && !svgCache[code]) missing.push(code);
  }
  if (missing.length === 0) return;
  const res = await api('/api/barcodes/svg', { method: 'POST', body: { codes: missing } });
  const svgs = res && res.svgs ? res.svgs : {};
  for (const [k, v] of Object.entries(svgs)) {
    svgCache[k] = v;
  }
}

function renderQueue() {
  const listEl = $('lQueueList');
  if (queue.length === 0) {
    listEl.innerHTML = '<div class="lqueue-empty">Search and add products above, or open from Stock / Purchase Bill.</div>';
    $('lSummary').textContent = '0 stickers queued';
    return;
  }
  listEl.innerHTML = queue.map((item, idx) => {
    const p = item.product;
    const code = productCode(p);
    const binTxt = p.bin_location ? (' · Bin: ' + esc(p.bin_location)) : '';
    const codeBadge = p.barcode
      ? '<span class="tnum">' + esc(p.barcode) + '</span>'
      : (p.sku
        ? '<span class="tnum">SKU: ' + esc(p.sku) + '</span> <button type="button" class="btn secondary sm" onclick="genItemBarcode(' + idx + ')">Gen EAN-13</button>'
        : '<span class="lqueue-warn">No barcode/SKU</span> <button type="button" class="btn secondary sm" onclick="genItemBarcode(' + idx + ')">Gen</button>');
    return '<div class="lqueue-row">' +
      '<div class="lqueue-info">' +
        '<div class="lqueue-name">' + esc(p.name) + '</div>' +
        '<div class="lqueue-sub"><span class="tnum">₹' + Number(p.sale_price || 0).toFixed(2) + '</span> · ' + esc(p.unit || 'piece') + binTxt + ' · ' + codeBadge + '</div>' +
      '</div>' +
      '<input type="number" class="lqueue-qty tnum" min="1" max="500" value="' + item.qty + '" aria-label="Sticker count for ' + esc(p.name) + '" onchange="setItemQty(' + idx + ', this.value)">' +
      '<button type="button" class="btn danger-outline sm" aria-label="Remove ' + esc(p.name) + '" onclick="removeQueueItem(' + idx + ')">×</button>' +
    '</div>';
  }).join('');

  const cfg = getLayoutConfig();
  const perPage = cfg.cols * cfg.rows;
  const totalStickers = queue.reduce((s, it) => s + it.qty, 0);
  const totalCells = totalStickers + cfg.skip;
  const pages = totalStickers > 0 ? Math.ceil(totalCells / perPage) : 0;
  const rem = pages > 0 ? (pages * perPage - totalCells) : 0;
  $('lSummary').textContent = totalStickers + ' sticker' + (totalStickers === 1 ? '' : 's') +
    ' · ' + pages + ' ' + cfg.page.toUpperCase() + ' page' + (pages === 1 ? '' : 's') +
    (pages > 0 ? (' (' + rem + ' empty slot' + (rem === 1 ? '' : 's') + ' on last page)') : '');
}

function buildStickerHtml(prod) {
  const code = productCode(prod);
  const bc = code && svgCache[code] ? svgCache[code].svg : '<div class="st-nobarcode">No barcode</div>';
  const binHtml = prod.bin_location ? '<span class="st-bin">' + esc(prod.bin_location) + '</span>' : '';
  return '<div class="sticker-cell">' +
    '<div class="st-name">' + esc(prod.name) + '</div>' +
    '<div class="st-barcode">' + bc + '</div>' +
    '<div class="st-meta">' +
      '<span class="st-price tnum">₹' + Number(prod.sale_price || 0).toFixed(2) + '</span>' +
      '<span class="st-right"><span class="st-unit">' + esc(prod.unit || 'piece') + '</span>' + (binHtml ? ' · ' + binHtml : '') + '</span>' +
    '</div>' +
  '</div>';
}

async function renderSheet() {
  const cfg = getLayoutConfig();
  const pageStyle = $('lDynamicPageStyle');
  if (pageStyle) {
    pageStyle.textContent = '@page { size: ' + (cfg.page === 'letter' ? 'letter' : 'A4') + ' portrait; margin: 0; }';
  }
  const perPage = cfg.cols * cfg.rows;
  const cellW = ((cfg.pageW - cfg.padX * 2 - cfg.gapX * (cfg.cols - 1)) / cfg.cols).toFixed(1);
  const cellH = ((cfg.pageH - cfg.padTop - cfg.padBottom - cfg.gapY * (cfg.rows - 1)) / cfg.rows).toFixed(1);
  const styleVars =
    '--page-w:' + cfg.pageW + 'mm;--page-h:' + cfg.pageH + 'mm;' +
    '--pad-top:' + cfg.padTop + 'mm;--pad-bottom:' + cfg.padBottom + 'mm;--pad-x:' + cfg.padX + 'mm;' +
    '--cols:' + cfg.cols + ';--rows:' + cfg.rows + ';--gap-x:' + cfg.gapX + 'mm;--gap-y:' + cfg.gapY + 'mm;';

  const container = $('lSheetContainer');

  if (calibrationMode) {
    $('lPreviewTitle').textContent = 'Calibration Grid (1 Page)';
    $('lPreviewInfo').textContent = cfg.page.toUpperCase() + ' · ' + cfg.cols + '×' + cfg.rows + ' (' + cellW + '×' + cellH + ' mm/cell)';
    const cells = [];
    for (let i = 0; i < perPage; i++) {
      const r = Math.floor(i / cfg.cols) + 1;
      const c = (i % cfg.cols) + 1;
      cells.push('<div class="sticker-cell calib">#' + (i + 1) + ' (R' + r + '·C' + c + ')<br>' + cellW + '×' + cellH + 'mm</div>');
    }
    container.innerHTML = '<div class="sheet-page" style="' + styleVars + '">' + cells.join('') + '</div>';
    return;
  }

  await ensureBarcodesLoaded();
  const expanded = [];
  for (let i = 0; i < cfg.skip; i++) expanded.push('<div class="sticker-cell blank"></div>');
  for (const item of queue) {
    const html = buildStickerHtml(item.product);
    for (let k = 0; k < item.qty; k++) expanded.push(html);
  }

  if (queue.length === 0) {
    $('lPreviewTitle').textContent = 'Sheet Preview';
    $('lPreviewInfo').textContent = cfg.page.toUpperCase() + ' · ' + cfg.cols + '×' + cfg.rows + ' (' + cellW + '×' + cellH + ' mm/cell)';
    const blanks = Array.from({ length: perPage }, () => '<div class="sticker-cell"></div>').join('');
    container.innerHTML = '<div class="sheet-page" style="' + styleVars + '">' + blanks + '</div>';
    return;
  }

  const pageCount = Math.ceil(expanded.length / perPage);
  $('lPreviewTitle').textContent = 'Sheet Preview (' + pageCount + ' page' + (pageCount === 1 ? '' : 's') + ')';
  $('lPreviewInfo').textContent = cfg.page.toUpperCase() + ' · ' + cfg.cols + '×' + cfg.rows + ' (' + cellW + '×' + cellH + ' mm/cell)';

  const pagesHtml = [];
  for (let p = 0; p < pageCount; p++) {
    const slice = expanded.slice(p * perPage, (p + 1) * perPage);
    while (slice.length < perPage) slice.push('<div class="sticker-cell blank"></div>');
    pagesHtml.push('<div class="sheet-page" style="' + styleVars + '">' + slice.join('') + '</div>');
  }
  container.innerHTML = pagesHtml.join('');
}

async function refreshAll() {
  renderQueue();
  await renderSheet();
}

function addProductToQueue(prod, qty = 1) {
  calibrationMode = false;
  $('lTestBtn').textContent = 'Calibration Grid';
  const existing = queue.find(it => it.product.id === prod.id);
  if (existing) existing.qty += qty;
  else queue.push({ product: prod, qty });
  refreshAll().catch(e => showToast(e.message, 'error'));
}

window.setItemQty = (idx, val) => {
  const n = Math.max(1, Math.min(500, parseInt(val, 10) || 1));
  if (queue[idx]) queue[idx].qty = n;
  refreshAll().catch(e => showToast(e.message, 'error'));
};

window.removeQueueItem = (idx) => {
  queue.splice(idx, 1);
  refreshAll().catch(e => showToast(e.message, 'error'));
};

window.genItemBarcode = async (idx) => {
  const item = queue[idx];
  if (!item) return;
  try {
    const res = await api('/api/products/next-barcode');
    if (!res.barcode) return;
    const updated = await api('/api/products/' + item.product.id, { method: 'PUT', body: { barcode: res.barcode } });
    item.product = updated;
    const found = allProducts.findIndex(p => p.id === updated.id);
    if (found >= 0) allProducts[found] = updated;
    await refreshAll();
    showToast('Generated barcode ' + updated.barcode, 'success');
  } catch (e) {
    showToast('Failed: ' + e.message, 'error');
  }
};

function renderSearchResults() {
  const box = $('lSearchResults');
  const q = ($('lSearch').value || '').trim().toLowerCase();
  if (!q) { box.style.display = 'none'; box.innerHTML = ''; return; }
  const hits = allProducts.filter(p =>
    (p.name || '').toLowerCase().includes(q) ||
    (p.sku || '').toLowerCase().includes(q) ||
    (p.barcode || '').toLowerCase().includes(q) ||
    (p.bin_location || '').toLowerCase().includes(q)
  ).slice(0, 12);
  if (hits.length === 0) {
    box.innerHTML = '<div style="padding:10px;font-size:0.82rem;color:var(--color-muted-fg)">No matching products</div>';
    box.style.display = 'block';
    return;
  }
  box.innerHTML = hits.map(p =>
    '<button type="button" class="lsearch-item" data-id="' + p.id + '">' +
      '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><strong>' + esc(p.name) + '</strong> <span style="color:var(--color-muted-fg);font-size:0.76rem">' + esc(p.barcode || p.sku || '') + (p.bin_location ? ' · ' + esc(p.bin_location) : '') + '</span></span>' +
      '<span class="tnum" style="font-weight:700;flex:none">₹' + Number(p.sale_price || 0).toFixed(2) + ' / ' + esc(p.unit || 'piece') + '</span>' +
    '</button>'
  ).join('');
  box.querySelectorAll('.lsearch-item').forEach(btn => {
    btn.onclick = () => {
      const id = Number(btn.dataset.id);
      const prod = allProducts.find(x => x.id === id);
      if (prod) addProductToQueue(prod, 1);
      $('lSearch').value = '';
      box.style.display = 'none';
    };
  });
  box.style.display = 'block';
}

$('lSearch').addEventListener('input', renderSearchResults);
$('lSearch').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const q = ($('lSearch').value || '').trim().toLowerCase();
  if (!q) return;
  const exact = allProducts.find(p => (p.barcode || '').toLowerCase() === q || (p.sku || '').toLowerCase() === q);
  if (exact) {
    e.preventDefault();
    addProductToQueue(exact, 1);
    $('lSearch').value = '';
    $('lSearchResults').style.display = 'none';
  }
});
document.addEventListener('click', (e) => {
  if (!e.target.closest || !e.target.closest('.lsearch-wrap')) $('lSearchResults').style.display = 'none';
});

$('lPreset').onchange = () => { applyPreset($('lPreset').value); savePrefs(); refreshAll().catch(console.error); };
['lPageSize', 'lCols', 'lRows', 'lPadTop', 'lPadBottom', 'lPadX', 'lGapX', 'lGapY', 'lSkip'].forEach(id => {
  $(id).addEventListener('change', () => {
    if (id !== 'lSkip' && $('lPreset').value !== 'custom' && id !== 'lPageSize') $('lPreset').value = 'custom';
    savePrefs();
    refreshAll().catch(console.error);
  });
});
$('lPrintBorders').onchange = () => {
  document.body.classList.toggle('print-borders', $('lPrintBorders').checked);
  savePrefs();
};
$('lTestBtn').onclick = () => {
  calibrationMode = !calibrationMode;
  $('lTestBtn').textContent = calibrationMode ? 'Back to Stickers' : 'Calibration Grid';
  renderSheet().catch(console.error);
};
$('lClearBtn').onclick = () => { queue = []; calibrationMode = false; $('lTestBtn').textContent = 'Calibration Grid'; refreshAll().catch(console.error); };
$('lPrintBtn').onclick = () => {
  if (!calibrationMode && queue.length === 0) {
    showToast('Add at least one product or use Calibration Grid first.', 'error');
    return;
  }
  window.print();
};

$('lAddLowBtn').onclick = async () => {
  try {
    const low = await api('/api/low-stock');
    if (!low || low.length === 0) { showToast('No low stock items found.', 'info'); return; }
    let added = 0;
    for (const row of low) {
      const prod = allProducts.find(p => p.id === row.id);
      if (prod) { addProductToQueue(prod, 1); added++; }
    }
    showToast('Added ' + added + ' low-stock product(s).', 'success');
  } catch (e) {
    showToast('Failed: ' + e.message, 'error');
  }
};

$('lGenMissingBtn').onclick = async () => {
  const missing = queue.filter(it => !(it.product.barcode || '').trim());
  if (missing.length === 0) { showToast('All queued products already have barcodes.', 'info'); return; }
  try {
    for (const it of missing) {
      const res = await api('/api/products/next-barcode');
      if (res.barcode) {
        const updated = await api('/api/products/' + it.product.id, { method: 'PUT', body: { barcode: res.barcode } });
        it.product = updated;
        const idx = allProducts.findIndex(p => p.id === updated.id);
        if (idx >= 0) allProducts[idx] = updated;
      }
    }
    await refreshAll();
    showToast('Generated barcodes for ' + missing.length + ' product(s).', 'success');
  } catch (e) {
    showToast('Failed: ' + e.message, 'error');
  }
};

async function init() {
  loadPrefs();
  allProducts = await api('/api/products?include_inactive=1');
  const params = new URLSearchParams(location.search);
  const pid = Number(params.get('product') || 0);
  const purId = Number(params.get('purchase') || 0);
  if (pid > 0) {
    const prod = allProducts.find(p => p.id === pid);
    const qty = Math.max(1, parseInt(params.get('qty') || '1', 10) || 1);
    if (prod) queue.push({ product: prod, qty });
  } else if (purId > 0) {
    const data = await api('/api/purchases/' + purId);
    for (const it of (data.items || [])) {
      const prod = allProducts.find(p => p.id === it.product_id);
      if (prod) {
        const qty = Math.max(1, Math.round(Number(it.quantity) || 1));
        queue.push({ product: prod, qty });
      }
    }
  }
  await refreshAll();
}
init().catch(e => showToast('Error loading labels: ' + e.message, 'error'));
</script>
`);

function productFormHtml(mode: "add" | "edit"): string {
  const isAdd = mode === "add";
  const p = isAdd ? "p" : "e";
  const formId = isAdd ? "add-product-form" : "edit-product-form";
  const title = isAdd ? "Add New Product" : "Edit Product";
  const closeAria = isAdd ? "Close Add Product" : "Close Edit Product";
  const saveLabel = isAdd ? "Save Product" : "Save Changes";
  const barcodePlaceholder = isAdd ? "Auto or scan EAN-13" : "e.g. 2000000000018";
  const unitOptions = DEFAULT_UNITS.map(([name]) => `<option>${name}</option>`).join("");
  const trailingField = isAdd
    ? `<div class="fld"><label for="pInitialStock">Initial Stock</label><input id="pInitialStock" type="number" min="0" value="0"></div>`
    : `<div class="fld"><label for="eActive">Active</label><select id="eActive"><option value="1">Yes</option><option value="0">No</option></select></div>`;
  const hiddenId = isAdd ? "" : `<input type="hidden" id="eProductId">`;

  return `<form id="${formId}" class="form-panel" style="display:none" novalidate>
      <div class="panel-header">
        <h3>${title}</h3>
        <button type="button" class="btn icon-btn" id="${p}CancelTopBtn" aria-label="${closeAria}">${ICON_CLOSE}</button>
      </div>
      ${hiddenId}
      <div class="form-grid">
        <div class="fld span-2"><label for="${p}Name">Name <span class="req">*</span></label><input id="${p}Name" placeholder="e.g. M6 x 20mm SS Bolt" required></div>
        <div class="fld"><label for="${p}Sku">SKU</label><input id="${p}Sku" placeholder="e.g. BOLT-M6-20"></div>
        <div class="fld span-2"><label for="${p}Barcode">Barcode Number</label><div class="fld-inline"><input id="${p}Barcode" placeholder="${barcodePlaceholder}"><button type="button" class="btn secondary sm" id="${p}GenBarcodeBtn" title="Generate barcode">Gen</button></div></div>
        <div class="fld"><label for="${p}Category">Category</label><input id="${p}Category" placeholder="Fasteners"></div>
        <div class="fld"><label for="${p}Unit">Unit</label><select id="${p}Unit">${unitOptions}</select></div>
        <div class="fld"><label for="${p}PurchasePrice">Purchase Price (₹)</label><input id="${p}PurchasePrice" type="number" step="0.01" min="0" placeholder="0.00"></div>
        <div class="fld"><label for="${p}SalePrice">Sale Price (₹) <span class="req">*</span></label><input id="${p}SalePrice" type="number" step="0.01" min="0" placeholder="0.00" required></div>
        <div class="fld"><label for="${p}LowStock">Low Stock Threshold</label><input id="${p}LowStock" type="number" min="0" value="10"></div>
        <div class="fld"><label for="${p}Hsn">HSN Code</label><input id="${p}Hsn" placeholder="7318"></div>
        <div class="fld"><label for="${p}Bin">Bin Location</label><input id="${p}Bin" placeholder="A1-Shelf-B"></div>
        ${trailingField}
        <div class="fld span-2">
          <span class="fld-label" id="${p}IconLabel">Product Icon</span>
          <input type="hidden" id="${p}Icon" value="">
          <div class="icon-trigger-row" role="group" aria-labelledby="${p}IconLabel">
            <span class="icon-preview" id="${p}IconPreview">Auto</span>
            <button type="button" class="btn secondary sm" id="${p}PickIconBtn">Choose Icon…</button>
            <button type="button" class="btn secondary sm" id="${p}ClearIconBtn">Auto</button>
          </div>
        </div>
      </div>
      <div class="form-actions">
        <button type="submit" class="btn primary" id="${p}SaveBtn">${saveLabel}</button>
        <button type="button" class="btn secondary" id="${p}CancelBtn">Cancel</button>
      </div>
      <div id="${p}Msg" class="panel-msg" role="alert"></div>
    </form>`;
}

const POS_HTML = htmlPage(`
<header class="topbar">
  <div class="brand">
    <h1 id="shopName">FastBill</h1>
    <span class="tag">POS</span>
  </div>
  <div class="topbar-right">
    <div class="device-indicator" id="scale-indicator" title="Weight Scale" style="--status-color:#94a3b8;">
      <span class="dev-icon">${ICON_SCALE}</span>
      <span class="dev-text tnum">--.- kg</span>
      <select id="scale-select" class="device-select" aria-label="Select scale port" style="display:none">
        <option value="">-- Select Scale --</option>
        <option value="/dev/ttyUSB0">/dev/ttyUSB0</option>
        <option value="/dev/ttyUSB1">/dev/ttyUSB1</option>
        <option value="/dev/ttyACM0">/dev/ttyACM0</option>
        <option value="/dev/ttyS0">/dev/ttyS0</option>
        <option value="none">None</option>
      </select>
    </div>
    <div class="device-indicator" id="printer-indicator" title="Receipt Printer" style="--status-color:#94a3b8;">
      <span class="dev-icon">${ICON_PRINTER}</span>
      <span class="dev-text">Printer</span>
      <select id="printer-select" class="device-select" aria-label="Select printer" style="display:none">
        <option value="">-- Select Printer --</option>
        <option value="/dev/usb/lp0">/dev/usb/lp0</option>
        <option value="/dev/usb/lp1">/dev/usb/lp1</option>
        <option value="cups:Default">CUPS Default</option>
        <option value="none">None</option>
      </select>
    </div>
    <div class="device-indicator" id="scanner-indicator" title="Barcode Scanner" style="--status-color:#94a3b8;">
      <span class="dev-icon">${ICON_BARCODE}</span>
      <span class="dev-text">Scanner</span>
      <select id="scanner-select" class="device-select" aria-label="Select scanner" style="display:none">
        <option value="">-- Select Scanner --</option>
        <option value="/dev/hidraw0">/dev/hidraw0</option>
        <option value="/dev/hidraw1">/dev/hidraw1</option>
        <option value="keyboard">Keyboard Input</option>
        <option value="none">None</option>
      </select>
    </div>
    <select id="gstSelect" class="gst-select" aria-label="GST mode and rate" title="GST On/Off & Rate">
      <option value="off">GST: OFF</option>
      <option value="0">GST: 0%</option>
      <option value="5">GST: 5%</option>
      <option value="12">GST: 12%</option>
      <option value="18">GST: 18%</option>
      <option value="28">GST: 28%</option>
    </select>
    <a href="/dashboard" class="btn ghost">${ICON_CHART} Dashboard</a>
  </div>
</header>

<main class="pos-wrap">
  <div class="left-col">
    <div class="customer-bar">
      <label for="customerSearch">Customer</label>
      <div class="customer-select-group">
        <div class="customer-combo" id="customerCombo">
          <input id="customerSearch" type="text" placeholder="Walk-in Customer (type name or phone…)" autocomplete="off" aria-label="Search or select customer" aria-expanded="false" aria-controls="customerDropdown">
          <button type="button" class="combo-clear" id="customerClearBtn" aria-label="Reset to Walk-in Customer" style="display:none">${ICON_CLOSE}</button>
          <div id="customerDropdown" class="combo-dropdown" role="listbox" style="display:none"></div>
        </div>
        <button type="button" class="btn secondary" id="addCustomerBtn" title="Add New Customer" aria-label="Add New Customer">+</button>
      </div>
      <div class="toolbar-btns">
        <button type="button" class="btn secondary" id="toggleCustomers">${ICON_USERS} Customers</button>
        <button type="button" class="btn secondary" id="toggleStockBtn">${ICON_PACKAGE} Stock</button>
        <button type="button" class="btn secondary" id="toggleReceiptsBtn">${ICON_PRINTER} Receipts</button>
      </div>
    </div>

    ${productFormHtml("add")}

    ${productFormHtml("edit")}

    <div id="customer-panel" class="form-panel" style="display:none">
      <div class="panel-header">
        <h3>Customer Management</h3>
        <button type="button" class="btn icon-btn" id="cCloseBtn" aria-label="Close Customer Management">${ICON_CLOSE}</button>
      </div>
      <div class="panel-search">
        <input id="cSearch" placeholder="Search customers by name or phone…" aria-label="Search customers">
        <button type="button" class="btn secondary" id="cRefresh">Refresh</button>
      </div>
      <div id="customer-list" class="list-panel"></div>
      <div id="cMsg" class="panel-msg" role="status"></div>
    </div>

    <div id="stock-panel" class="form-panel" style="display:none">
      <div class="panel-header">
        <h3>Stock Management</h3>
        <button type="button" class="btn icon-btn" id="sCloseBtn" aria-label="Close Stock Management">${ICON_CLOSE}</button>
      </div>
      <div class="panel-search">
        <input id="sSearch" placeholder="Search products by name, SKU, barcode, or category…" aria-label="Search stock">
        <label class="panel-check"><input type="checkbox" id="sShowInactive"> Show inactive</label>
        <button type="button" class="btn secondary" id="sRefresh">Refresh</button>
        <a href="/labels" class="btn secondary" title="Print barcode sticker sheets">${ICON_BARCODE} Labels</a>
        <button type="button" class="btn secondary" id="newPurchaseBtn">+ Purchase Bill</button>
        <button type="button" class="btn primary" id="addProductBtn">+ Product</button>
      </div>
      <div id="stock-list" class="list-panel"></div>
      <div id="sMsg" class="panel-msg" role="status"></div>
    </div>

    <div id="receipts-panel" class="form-panel" style="display:none">
      <div class="panel-header">
        <h3>Past Invoices &amp; Receipts</h3>
        <button type="button" class="btn icon-btn" id="rCloseBtn" aria-label="Close Past Receipts">${ICON_CLOSE}</button>
      </div>
      <div class="pill-group" id="receiptTabPills" style="max-width:240px;margin-bottom:var(--space-2)">
        <button type="button" class="pill-btn active" data-tab="sales">Sales</button>
        <button type="button" class="pill-btn" data-tab="purchases">Purchases</button>
      </div>
      <div class="panel-search">
        <input id="rSearch" placeholder="Search invoice #, customer, or supplier…" aria-label="Search receipts">
        <input id="rDate" type="date" aria-label="Filter by date" style="min-height:44px;padding:8px;border:1px solid var(--color-border);border-radius:var(--radius-sm);font-size:0.85rem">
        <button type="button" class="btn secondary" id="rRefresh">Refresh</button>
      </div>
      <div id="receipts-list" class="list-panel"></div>
      <div id="rMsg" class="panel-msg" role="status"></div>
    </div>

    <div class="search-wrap">
      <div class="search-input-box">
        <span class="search-icon">${ICON_SEARCH}</span>
        <input id="search" placeholder="Scan barcode or type item name…" aria-label="Scan barcode or type item name" autofocus>
      </div>
      <div id="scale-readout" class="scale-readout tnum" title="Last scale weight">${ICON_SCALE} <span>—</span></div>
      <button type="button" class="btn slate" id="weighBtn" title="Read weight from scale for last item">${ICON_SCALE} Weigh</button>
    </div>

    <div id="quick-add" class="quick-add"></div>
  </div>

  <div class="right-col">
    <div class="bill-summary-top">
      <div class="bs-cell">
        <span class="bs-label">Total</span>
        <span class="bs-val tnum" id="top-grand-total">₹0.00</span>
      </div>
      <div class="bs-cell">
        <span class="bs-label">Paid</span>
        <span class="bs-val tnum" id="top-paid-amt">₹0.00</span>
      </div>
      <div class="bs-cell">
        <span class="bs-label">Due</span>
        <span class="bs-val tnum" id="top-due-amt">₹0.00</span>
      </div>
    </div>
    <div class="actions">
      <button type="button" class="btn primary" id="cashBtn">Cash</button>
      <button type="button" class="btn primary-outline" id="cardBtn">Card</button>
      <button type="button" class="btn primary-outline" id="upiBtn">UPI</button>
      <button type="button" class="btn secondary" id="creditBtn">Credit</button>
    </div>
    <div class="actions-extra">
      <button type="button" class="btn secondary" id="discountBtn">${ICON_TAG} Discount</button>
      <button type="button" class="btn secondary" id="splitBtn">+ Payment Split</button>
      <button type="button" class="btn secondary" id="clearBtn">Clear</button>
    </div>

    <div class="cart-card">
      <div class="cart-header">
        <h3>Current Bill</h3>
        <span class="badge tnum" id="cart-count">0 items</span>
      </div>
      <div id="items" class="items-list"></div>
      <div class="cart-footer">
        <div class="totals">
          <div class="tot-row"><span>Subtotal</span><span class="tnum" id="subtotal">₹0.00</span></div>
          <div class="tot-row" id="cgst-row" style="display:none"><span id="cgst-label">CGST</span><span class="tnum" id="cgst-amt">₹0.00</span></div>
          <div class="tot-row" id="sgst-row" style="display:none"><span id="sgst-label">SGST</span><span class="tnum" id="sgst-amt">₹0.00</span></div>
          <div class="tot-row discount-row" id="discount-row" style="display:none"><span>Discount</span><span class="tnum" id="discount-amt">-₹0.00</span></div>
          <div class="tot-row" id="roundoff-row" style="display:none"><span>Round Off</span><span class="tnum" id="roundoff-amt">₹0.00</span></div>
          <div class="tot-row grand"><span>Total</span><span class="tnum" id="grand-total">₹0.00</span></div>
        </div>
        <div class="paid-due">
          <div class="pd-row"><span>Paid</span><span class="tnum" id="paid-amt">₹0.00</span></div>
          <div class="pd-row"><span>Due</span><span class="tnum" id="due-amt">₹0.00</span></div>
        </div>
      </div>
    </div>

    <div id="receipt-wrap" class="receipt-wrap" style="display:none">
      <div class="receipt-toolbar">
        <strong>Last Receipt</strong>
        <div class="receipt-btns">
          <button type="button" class="btn secondary sm" id="printReceiptBtn">${ICON_PRINTER} Print</button>
          <button type="button" class="btn icon-btn" id="closeReceiptBtn" aria-label="Dismiss receipt">${ICON_CLOSE}</button>
        </div>
      </div>
      <div id="receipt" class="receipt-panel"></div>
    </div>
  </div>
</main>

<div id="modal-backdrop" class="modal-backdrop" style="display:none">
  <div id="modal-dialog" class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <div class="modal-header">
      <h3 id="modal-title">Dialog</h3>
      <button type="button" class="btn icon-btn" id="modal-close-btn" aria-label="Close dialog">${ICON_CLOSE}</button>
    </div>
    <div id="modal-error" class="modal-error" role="alert" tabindex="-1" style="display:none"></div>
    <form id="modal-form" class="modal-body"></form>
    <div id="modal-footer" class="modal-footer"></div>
  </div>
</div>
<div id="toast-container" class="toast-container" aria-live="polite" aria-atomic="true"></div>

<style>
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: var(--color-primary);
  color: var(--color-on-primary);
  padding: var(--space-2) var(--space-4);
  border-bottom: 1px solid var(--color-primary-dark);
  margin-bottom: var(--space-4);
  gap: var(--space-3);
  flex-wrap: wrap;
}
.brand { display: flex; align-items: center; gap: var(--space-2); }
.brand h1 { margin: 0; font-size: 1.15rem; font-weight: 700; letter-spacing: -0.02em; }
.tag {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  padding: 2px 8px;
  background: rgba(255,255,255,0.14);
  color: #E2E8F0;
  border-radius: var(--radius-sm);
}
.topbar-right { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; }
.device-indicator {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: var(--radius-sm);
  background: rgba(255,255,255,0.08);
  border: 1px solid rgba(255,255,255,0.16);
  color: var(--status-color, #CBD5E1);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 150ms ease;
  min-height: 36px;
}
.device-indicator:hover { background: rgba(255,255,255,0.16); }
.device-indicator .dev-icon { width: 16px; height: 16px; display: inline-flex; align-items: center; }
.device-indicator .dev-icon svg { width: 16px; height: 16px; }
.device-indicator .dev-text { font-family: ui-monospace, monospace; font-size: 0.75rem; color: #F8FAFC; }
.device-select {
  padding: 3px 6px;
  border-radius: 4px;
  border: 1px solid var(--color-border);
  background: #fff;
  color: var(--color-fg);
  font-size: 0.75rem;
  font-weight: 600;
  margin-left: 4px;
  cursor: pointer;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
  text-decoration: none;
  min-height: 44px;
  white-space: nowrap;
}
.btn.sm { min-height: 34px; padding: 4px 10px; font-size: 0.8rem; }
.btn svg { width: 16px; height: 16px; flex: none; }
.btn:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
.topbar .btn:focus-visible { outline-color: #FFFFFF; }
.btn.primary { background: var(--color-accent); color: #FFFFFF; border-color: var(--color-accent); }
.btn.primary:hover { background: var(--color-accent-hover); border-color: var(--color-accent-hover); }
.btn.primary-outline { background: var(--color-accent-soft); color: var(--color-success-fg); border-color: var(--color-accent-border); }
.btn.primary-outline:hover { background: #D1FAE5; }
.btn.slate { background: var(--color-primary); color: #FFFFFF; border-color: var(--color-primary); }
.btn.slate:hover { background: var(--color-primary-dark); }
.btn.secondary { background: var(--color-card); color: var(--color-fg); border-color: var(--color-border); }
.btn.secondary:hover { background: var(--color-muted); }
.btn.danger { background: var(--color-destructive); color: #FFFFFF; border-color: var(--color-destructive); }
.btn.danger:hover { background: #B91C1C; }
.btn.ghost { background: rgba(255,255,255,0.12); color: #fff; border-color: rgba(255,255,255,0.22); min-height: 38px; padding: 6px 12px; }
.btn.ghost:hover { background: rgba(255,255,255,0.22); }
.gst-select {
  min-height: 36px;
  padding: 5px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid rgba(255,255,255,0.22);
  background: rgba(255,255,255,0.10);
  color: #CBD5E1;
  font-size: 0.78rem;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
}
.gst-select:hover { background: rgba(255,255,255,0.18); }
.gst-select[data-active="true"] {
  background: var(--color-accent);
  color: #FFFFFF;
  border-color: var(--color-accent-border);
}
.gst-select option { background: #FFFFFF; color: var(--color-fg); }
.gst-select:focus-visible { outline: 2px solid #FFFFFF; outline-offset: 2px; }
.btn.icon-btn {
  padding: 6px;
  min-height: 34px;
  min-width: 34px;
  background: transparent;
  color: var(--color-muted-fg);
  border-color: transparent;
}
.btn.icon-btn:hover { background: var(--color-muted); color: var(--color-fg); }

.pos-wrap {
  width: 100%;
  max-width: 1600px;
  margin: 0 auto;
  padding: 0 var(--space-4) var(--space-6);
  display: grid;
  grid-template-columns: 1fr 380px;
  gap: var(--space-4);
  align-items: start;
}
@media (max-width: 1024px) { .pos-wrap { grid-template-columns: 1fr 330px; } }
@media (max-width: 820px) { .pos-wrap { grid-template-columns: 1fr; } }

.left-col, .right-col { display: flex; flex-direction: column; gap: var(--space-3); min-width: 0; }
.right-col { position: sticky; top: var(--space-3); }
@media (max-width: 820px) { .right-col { position: static; } }

.customer-bar {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  background: var(--color-card);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border);
  flex-wrap: wrap;
}
.customer-bar label {
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--color-muted-fg);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.customer-select-group { flex: 1; min-width: 220px; display: flex; align-items: center; gap: 6px; }
.customer-combo { position: relative; flex: 1; min-width: 0; display: flex; align-items: center; }
#customerSearch {
  width: 100%;
  padding: 8px 34px 8px 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  font-size: 0.9rem;
  background: var(--color-card);
  color: var(--color-fg);
  min-height: 44px;
}
#customerSearch:focus-visible { outline: 2px solid var(--color-accent); border-color: var(--color-accent); }
.combo-clear {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  width: 26px;
  height: 26px;
  border: none;
  background: transparent;
  color: var(--color-muted-fg);
  border-radius: 4px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}
.combo-clear:hover { background: var(--color-muted); color: var(--color-fg); }
.combo-clear svg { width: 14px; height: 14px; }
.combo-dropdown {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% + 4px);
  z-index: 40;
  max-height: 280px;
  overflow-y: auto;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.12);
  padding: 4px;
}
.combo-opt {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: none;
  background: transparent;
  border-radius: 4px;
  text-align: left;
  cursor: pointer;
  font-size: 0.85rem;
  color: var(--color-fg);
}
.combo-opt:hover, .combo-opt:focus-visible { background: var(--color-muted); outline: none; }
.combo-opt.selected { background: var(--color-accent-soft); color: var(--color-success-fg); font-weight: 600; }
.combo-opt-sub { font-size: 0.75rem; color: var(--color-muted-fg); }
#addCustomerBtn { min-width: 44px; padding: 0 12px; font-size: 1.15rem; }
.toolbar-btns { display: flex; gap: var(--space-2); flex-wrap: wrap; }

.search-wrap {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  background: var(--color-card);
  padding: var(--space-2);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border);
}
.search-input-box {
  position: relative;
  flex: 1;
  display: flex;
  align-items: center;
}
.search-icon {
  position: absolute;
  left: 12px;
  color: var(--color-muted-fg);
  display: inline-flex;
  pointer-events: none;
}
#search {
  width: 100%;
  padding: 10px 12px 10px 38px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  font-size: 0.95rem;
  background: var(--color-bg);
  color: var(--color-fg);
  min-height: 46px;
}
#search:focus-visible { outline: 2px solid var(--color-accent); border-color: var(--color-accent); background: #fff; }
.scale-readout {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.85rem;
  font-weight: 700;
  color: var(--color-success-fg);
  background: var(--color-accent-soft);
  padding: 0 12px;
  min-height: 46px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-accent-border);
  white-space: nowrap;
}
.scale-readout svg { width: 16px; height: 16px; }

.quick-add {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
  gap: var(--space-2);
}
.prod-card {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
  padding: var(--space-3);
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  cursor: pointer;
  text-align: left;
  transition: border-color 150ms ease, background-color 150ms ease;
  min-height: 84px;
}
.prod-card:hover { border-color: var(--color-accent); background: #FAFFFD; }
.prod-card:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
.prod-card-top, .prod-meta, .prod-card-bottom { position: relative; z-index: 1; }
.prod-card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; }
.prod-icon {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 60px;
  height: 60px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--color-primary);
  opacity: 0.08;
  transform: rotate(-10deg);
  pointer-events: none;
  z-index: 0;
  transition: opacity 150ms ease, color 150ms ease, transform 150ms ease;
}
.prod-icon svg { width: 54px; height: 54px; stroke-width: 1.5; }
.prod-card:hover .prod-icon { opacity: 0.14; color: var(--color-accent); transform: rotate(-6deg) scale(1.04); }
.icon-trigger-row { display: flex; align-items: stretch; gap: 6px; flex-wrap: wrap; min-width: 0; }
.icon-trigger-row .btn.sm { min-height: 42px; }
.icon-preview {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 90px;
  min-height: 42px;
  padding: 6px 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-bg);
  color: var(--color-fg);
  font-size: 0.85rem;
  font-weight: 600;
}
.icon-preview svg { width: 16px; height: 16px; color: var(--color-accent); }
.modal-dialog.wide { max-width: 620px; }
.icon-modal-cats { display: flex; flex-wrap: wrap; gap: 6px; }
.icon-modal-cat {
  padding: 5px 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-card);
  color: var(--color-fg);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}
.icon-modal-cat[aria-pressed="true"] { background: var(--color-primary); color: #fff; border-color: var(--color-primary); }
.icon-modal-cat:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
.icon-modal-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 6px;
  max-height: 320px;
  overflow-y: auto;
  padding: 2px;
}
.icon-modal-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 10px 6px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-card);
  color: var(--color-fg);
  cursor: pointer;
  text-align: center;
}
.icon-modal-item:hover { background: var(--color-muted); border-color: var(--color-primary); }
.icon-modal-item.selected { background: var(--color-accent-soft); border-color: var(--color-accent); color: var(--color-accent); }
.icon-modal-item:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
.icon-modal-item svg { width: 20px; height: 20px; }
.icon-modal-item span { font-size: 0.68rem; line-height: 1.2; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.icon-modal-more { display: flex; justify-content: space-between; align-items: center; font-size: 0.8rem; color: var(--color-muted-fg); }
.prod-name { font-weight: 600; font-size: 0.9rem; color: var(--color-fg); line-height: 1.3; }
.prod-meta { font-size: 0.75rem; color: var(--color-muted-fg); }
.prod-card-bottom { display: flex; justify-content: space-between; align-items: center; margin-top: auto; }
.prod-price { font-weight: 700; font-size: 0.95rem; color: var(--color-primary-dark); }
.stock-pill { font-size: 0.7rem; font-weight: 700; padding: 2px 6px; border-radius: 4px; background: var(--color-muted); color: var(--color-muted-fg); }
.stock-pill.low { background: var(--color-warning-bg); color: var(--color-warning-fg); }

.cart-card {
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.cart-header {
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--color-bg);
}
.cart-header h3 { margin: 0; font-size: 0.95rem; font-weight: 700; color: var(--color-fg); }
.badge { font-size: 0.75rem; font-weight: 700; padding: 3px 9px; border-radius: var(--radius-sm); background: var(--color-accent-soft); color: var(--color-success-fg); }
.items-list { padding: var(--space-3); overflow-y: auto; max-height: 340px; display: flex; flex-direction: column; gap: var(--space-2); }
.cart-empty { padding: var(--space-5) var(--space-3); text-align: center; color: var(--color-muted-fg); font-size: 0.85rem; }
.item-row {
  display: grid;
  grid-template-columns: 1fr auto auto;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
}
.item-info { min-width: 0; }
.item-name { font-weight: 600; font-size: 0.875rem; color: var(--color-fg); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.item-sub { font-size: 0.75rem; color: var(--color-muted-fg); display: flex; align-items: center; gap: 6px; margin-top: 2px; }
.item-weight { display: inline-flex; align-items: center; gap: 3px; color: var(--color-accent); font-weight: 600; }
.item-weight svg { width: 13px; height: 13px; }
.qty-stepper { display: inline-flex; align-items: center; border: 1px solid var(--color-border); border-radius: var(--radius-sm); background: #fff; overflow: hidden; }
.qty-stepper button {
  border: none;
  background: transparent;
  width: 30px;
  height: 32px;
  cursor: pointer;
  font-weight: 700;
  font-size: 0.95rem;
  color: var(--color-fg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.qty-stepper button:hover { background: var(--color-muted); }
.qty-stepper button:focus-visible { outline: 2px solid var(--color-accent); outline-offset: -2px; }
.qty-stepper input.qty-input {
  width: 44px;
  border: none;
  background: transparent;
  text-align: center;
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--color-fg);
  padding: 0 2px;
  height: 32px;
  -moz-appearance: textfield;
}
.qty-stepper input.qty-input::-webkit-outer-spin-button,
.qty-stepper input.qty-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.qty-stepper input.qty-input:focus-visible { outline: 2px solid var(--color-accent); outline-offset: -2px; }
.item-right { display: flex; align-items: center; gap: 6px; }
.item-price { font-weight: 700; font-size: 0.9rem; color: var(--color-fg); }
.item-row button.del {
  background: transparent;
  color: var(--color-destructive);
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  width: 30px;
  height: 30px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.item-row button.del:hover { background: var(--color-destructive-bg); }
.item-row button.del:focus-visible { outline: 2px solid var(--color-destructive); }

.cart-footer { padding: var(--space-3) var(--space-4); background: var(--color-bg); border-top: 1px solid var(--color-border); }
.totals { display: flex; flex-direction: column; gap: 4px; margin-bottom: var(--space-2); }
.tot-row { display: flex; justify-content: space-between; font-size: 0.875rem; color: var(--color-secondary); }
.tot-row.grand { font-size: 1.2rem; font-weight: 700; color: var(--color-fg); border-top: 1px solid var(--color-border); padding-top: var(--space-2); margin-top: 4px; }
.discount-row span:last-child { color: var(--color-destructive); font-weight: 600; }
.paid-due { display: flex; flex-direction: column; gap: 3px; border-top: 1px solid var(--color-border); padding-top: var(--space-2); }
.pd-row { display: flex; justify-content: space-between; font-size: 0.8rem; color: var(--color-muted-fg); font-weight: 600; }

.actions { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
.bill-summary-top {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: var(--space-2) var(--space-3);
}
.bs-cell { display: flex; flex-direction: column; gap: 2px; }
.bs-label { font-size: 0.7rem; font-weight: 700; color: var(--color-muted-fg); text-transform: uppercase; letter-spacing: 0.04em; }
.bs-val { font-size: 1.05rem; font-weight: 700; color: var(--color-fg); }
.actions-extra { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.actions .btn, .actions-extra .btn { padding: 8px 6px; font-size: 0.85rem; }

.form-panel {
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: var(--space-4);
}
.panel-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-3); }
.panel-header h3 { margin: 0; font-size: 0.95rem; font-weight: 700; color: var(--color-fg); }
.panel-search { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; margin-bottom: var(--space-3); }
.panel-search input:not([type="checkbox"]) {
  flex: 1;
  min-width: 180px;
  padding: 8px 12px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  font-size: 0.9rem;
  min-height: 44px;
}
.panel-search input:not([type="checkbox"]):focus-visible { outline: 2px solid var(--color-accent); border-color: var(--color-accent); }
.panel-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--color-muted-fg);
  cursor: pointer;
  white-space: nowrap;
  user-select: none;
}
.panel-check input { width: 16px; height: 16px; accent-color: var(--color-accent); cursor: pointer; }
.badge-inactive {
  display: inline-block;
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  background: var(--color-muted);
  color: var(--color-muted-fg);
  border: 1px solid var(--color-border);
}
.form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--space-2); }
.fld { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.fld.span-2 { grid-column: span 2; }
.fld-inline { display: flex; gap: 6px; min-width: 0; }
.fld-inline input { flex: 1; min-width: 0; }
.fld label, .fld .fld-label { font-size: 0.72rem; font-weight: 700; color: var(--color-muted-fg); text-transform: uppercase; letter-spacing: 0.03em; }
.fld .req { color: var(--color-destructive); }
.fld input, .fld select {
  width: 100%;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  font-size: 0.9rem;
  background: #fff;
  color: var(--color-fg);
  min-height: 42px;
}
.fld input:focus-visible, .fld select:focus-visible { outline: 2px solid var(--color-accent); border-color: var(--color-accent); }
.form-actions { display: flex; gap: var(--space-2); margin-top: var(--space-3); }
.panel-msg { margin-top: var(--space-2); font-size: 0.85rem; font-weight: 600; }
.list-panel { border: 1px solid var(--color-border); border-radius: var(--radius-sm); max-height: 280px; overflow-y: auto; }
.list-row { padding: 10px 12px; border-bottom: 1px solid var(--color-border); display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.list-row:last-child { border-bottom: none; }

.row-actions { position: relative; flex: none; }
.row-actions .action-menu-btn { padding: 4px 8px; min-height: 34px; }
.action-menu {
  display: none;
  position: absolute;
  right: 0;
  top: calc(100% + 4px);
  z-index: 30;
  min-width: 170px;
  background: #fff;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: 4px;
}
.row-actions.open .action-menu { display: block; }
.row-actions.drop-up .action-menu { top: auto; bottom: calc(100% + 4px); }
.action-menu button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  border: none;
  background: transparent;
  border-radius: 4px;
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--color-fg);
  text-align: left;
  cursor: pointer;
  white-space: nowrap;
}
.action-menu button:hover, .action-menu button:focus-visible { background: var(--color-muted); outline: none; }
.action-menu button svg { width: 15px; height: 15px; flex: none; }
.action-menu button[data-action="delete"] { color: var(--color-destructive); }
.action-menu button[data-action="delete"]:hover, .action-menu button[data-action="delete"]:focus-visible { background: var(--color-destructive-bg); }

.receipt-wrap {
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
}
.receipt-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--color-border);
  background: var(--color-bg);
  font-size: 0.85rem;
}
.receipt-btns { display: flex; align-items: center; gap: 6px; }
.receipt-panel {
  padding: var(--space-3);
  font-family: ui-monospace, monospace;
  font-size: 0.74rem;
  white-space: pre;
  overflow-x: auto;
  line-height: 1.45;
  color: var(--color-fg);
  max-height: 280px;
  overflow-y: auto;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.52);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
  z-index: 100;
}
.modal-dialog {
  width: 100%;
  max-width: 440px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
}
.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  background: var(--color-bg);
}
.modal-header h3 { margin: 0; font-size: 1rem; font-weight: 700; }
.modal-error {
  margin: var(--space-3) var(--space-4) 0;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: var(--color-destructive-bg);
  color: var(--color-destructive);
  font-size: 0.85rem;
  font-weight: 600;
}
.modal-body { padding: var(--space-4); display: flex; flex-direction: column; gap: var(--space-3); }
.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  border-top: 1px solid var(--color-border);
  background: var(--color-bg);
}
.pill-group { display: grid; grid-template-columns: repeat(auto-fit, minmax(75px, 1fr)); gap: 6px; }
.pill-btn {
  padding: 8px 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-card);
  color: var(--color-fg);
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  min-height: 40px;
}
.pill-btn.active { background: var(--color-primary); color: #fff; border-color: var(--color-primary); }
.pill-btn:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }

.toast-container {
  position: fixed;
  bottom: var(--space-4);
  right: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  z-index: 120;
  max-width: 360px;
}
.toast {
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  font-size: 0.875rem;
  font-weight: 600;
  background: var(--color-primary-dark);
  color: #fff;
  border: 1px solid var(--color-primary);
}
.toast.success { background: var(--color-accent-hover); border-color: var(--color-accent); }
.toast.error { background: var(--color-destructive); border-color: #991B1B; }
.toast.warn { background: var(--color-warning-fg); border-color: var(--color-warning); }

@media (max-width: 640px) {
  .pos-wrap { padding: 0 var(--space-2) var(--space-5); }
  .actions { grid-template-columns: repeat(2, 1fr); }
  .actions-extra { grid-template-columns: 1fr 1fr 1fr; }
  .customer-bar { flex-direction: column; align-items: stretch; }
  .quick-add { grid-template-columns: repeat(2, 1fr); }
  .device-indicator .dev-text { display: none; }
  .fld.span-2 { grid-column: span 1; }
}
@media print {
  @page { size: 80mm auto; margin: 2mm; }
  body * { visibility: hidden; }
  body:not(.printing-modal) #receipt, body:not(.printing-modal) #receipt * { visibility: visible; }
  body:not(.printing-modal) #receipt { position: absolute; left: 0; top: 0; width: 100%; max-height: none; border: none; }
  body.printing-modal #modal-receipt, body.printing-modal #modal-receipt * { visibility: visible; }
  body.printing-modal #modal-receipt { position: fixed; left: 0; top: 0; width: 100%; max-height: none; border: none; background: #fff; }
}
</style>
<script src="/app.js" defer></script>
`);
const APP_JS = `
// Icons are defined here so browser-side rendering (stock action buttons,
// cart weight badge) can use them. Server-side SVG constants are injected
// as JSON string literals at build/serve time.
const ICON_SCALE = ${JSON.stringify(ICON_SCALE)};
const ICON_TAG = ${JSON.stringify(ICON_TAG)};
const ICON_PACKAGE = ${JSON.stringify(ICON_PACKAGE)};
const ICON_MORE = ${JSON.stringify(ICON_MORE)};
const ICON_CLOSE = ${JSON.stringify(ICON_CLOSE)};
const ICON_EDIT = ${JSON.stringify(ICON_EDIT)};
const ICON_TRASH = ${JSON.stringify(ICON_TRASH)};
const ICON_BARCODE = ${JSON.stringify(ICON_BARCODE)};

const $ = id => document.getElementById(id);
const on = (id, event, handler) => { const el = $(id); if (el) el[event] = handler; };
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const searchEl = $('search');
const itemsEl = $('items');
const customerSearchEl = $('customerSearch');
const customerClearBtn = $('customerClearBtn');
const customerDropdownEl = $('customerDropdown');
const customerComboEl = $('customerCombo');
const weighBtn = $('weighBtn');
const receiptWrapEl = $('receipt-wrap');
const receiptEl = $('receipt');
const creditBtn = $('creditBtn');
const cartCountEl = $('cart-count');
const subtotalEl = $('subtotal');
const cgstRowEl = $('cgst-row');
const cgstLabelEl = $('cgst-label');
const cgstAmtEl = $('cgst-amt');
const sgstRowEl = $('sgst-row');
const sgstLabelEl = $('sgst-label');
const sgstAmtEl = $('sgst-amt');
const discountRowEl = $('discount-row');
const discountAmtEl = $('discount-amt');
const roundOffRowEl = $('roundoff-row');
const roundOffAmtEl = $('roundoff-amt');
const grandTotalEl = $('grand-total');
const paidAmtEl = $('paid-amt');
const dueAmtEl = $('due-amt');
const scaleReadoutSpan = document.querySelector('#scale-readout span');
const gstSelect = $('gstSelect');

let cart = [];
let scaleWeight = null;
let selectedCustomerId = null;
let payments = [];
let discountType = null;
let discountValue = 0;
let gstEnabled = false;
let taxRatePercent = 18;
let taxName = 'GST';
let shopSettings = { shop_name: 'FastBill', receipt_header: '', receipt_footer: 'Thank you for visiting!', upi_id: '', receipt_width: 48 };

// ---------- Toast Notifications ----------
function showToast(message, type = 'info') {
  const container = $('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => { el.remove(); }, 3200);
}

// ---------- Accessible Modal System ----------
const modalBackdrop = $('modal-backdrop');
const modalTitle = $('modal-title');
const modalError = $('modal-error');
const modalForm = $('modal-form');
const modalFooter = $('modal-footer');
let lastFocusedEl = null;

function showModalError(msg) {
  modalError.textContent = msg;
  modalError.style.display = 'block';
  modalError.focus();
}

function clearModalError() {
  modalError.textContent = '';
  modalError.style.display = 'none';
}

let onModalCancelCb = null;

function closeModal() {
  modalBackdrop.style.display = 'none';
  const dlg = $('modal-dialog');
  if (dlg) dlg.classList.remove('wide');
  modalForm.innerHTML = '';
  modalFooter.innerHTML = '';
  clearModalError();
  if (onModalCancelCb) {
    const cb = onModalCancelCb;
    onModalCancelCb = null;
    cb();
  }
  if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
    lastFocusedEl.focus();
  }
  lastFocusedEl = null;
}

function openModal({ title, bodyHtml, submitLabel = 'Save', submitClass = 'primary', extraFooterHtml = '', onRender, onSubmit, onCancel }) {
  onModalCancelCb = onCancel || null;
  lastFocusedEl = document.activeElement;
  modalTitle.textContent = title;
  clearModalError();
  modalForm.innerHTML = bodyHtml;
  modalFooter.innerHTML = extraFooterHtml +
    '<button type="button" class="btn secondary" id="modal-cancel-btn">Cancel</button>' +
    '<button type="submit" form="modal-form" class="btn ' + submitClass + '" id="modal-submit-btn">' + esc(submitLabel) + '</button>';
  $('modal-cancel-btn').onclick = closeModal;
  modalForm.onsubmit = async (e) => {
    e.preventDefault();
    clearModalError();
    if (onSubmit) await onSubmit();
  };
  modalBackdrop.style.display = 'flex';
  if (onRender) onRender();
  const firstInput = modalForm.querySelector('input, select, button');
  if (firstInput) firstInput.focus();
}

on('modal-close-btn', 'onclick', closeModal);
modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

// ---------- Device state management ----------
const deviceState = {
  scale: { status: 'offline', weight: 0, selectedDevice: null },
  printer: { status: 'offline', selectedDevice: null },
  scanner: { status: 'offline', selectedDevice: null },
};

const statusColorMap = { offline: '#94a3b8', connected: '#34D399', busy: '#F87171' };

function updateDeviceIndicator(deviceKey) {
  const state = deviceState[deviceKey];
  const el = $(deviceKey + '-indicator');
  if (!state || !el) return;
  const textEl = el.querySelector('.dev-text');
  el.className = 'device-indicator ' + state.status;
  el.style.setProperty('--status-color', statusColorMap[state.status] || '#94a3b8');
  if (deviceKey === 'scale' && textEl) {
    textEl.textContent = state.status === 'connected' ? state.weight.toFixed(3) + ' kg' : '--.- kg';
  }
}

function setDeviceStatus(deviceKey, status, weight) {
  if (!deviceState[deviceKey]) return;
  deviceState[deviceKey].status = status;
  if (weight !== undefined) deviceState[deviceKey].weight = weight;
  updateDeviceIndicator(deviceKey);
}

document.querySelectorAll('.device-select').forEach(select => {
  select.addEventListener('change', async function() {
    const key = this.id.replace('-select', '');
    const state = deviceState[key];
    if (state) {
      state.selectedDevice = this.value === 'none' ? null : (this.value || null);
      state.status = state.selectedDevice ? 'connected' : 'offline';
      updateDeviceIndicator(key);
      if (key === 'printer') {
        try {
          await api('/api/printer', { method: 'POST', body: { printer_path: state.selectedDevice } });
          showToast(state.selectedDevice ? 'Printer set to ' + state.selectedDevice : 'Printer cleared (browser print)', 'info');
        } catch (e) {
          showToast('Failed to save printer: ' + e.message, 'error');
        }
      }
    }
    this.style.display = 'none';
  });
});

document.querySelectorAll('.device-indicator').forEach(indicator => {
  indicator.addEventListener('click', function(e) {
    if (e.target.tagName === 'SELECT') return;
    const select = $(this.id.replace('-indicator', '-select'));
    if (select) {
      const isVisible = select.style.display === 'block';
      document.querySelectorAll('.device-select').forEach(s => s.style.display = 'none');
      if (!isVisible) select.style.display = 'block';
    }
  });
});

document.addEventListener('click', function(e) {
  if (!e.target.closest('.device-indicator')) {
    document.querySelectorAll('.device-select').forEach(s => s.style.display = 'none');
  }
});

async function api(path, { method = 'GET', body } = {}) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  const r = await fetch(path, opts);
  const text = await r.text();
  if (!r.ok) throw new Error(text || ('HTTP ' + r.status));
  return text ? JSON.parse(text) : null;
}

window.__customers = [];

function getSelectedCustomer() {
  if (!selectedCustomerId) return null;
  return (window.__customers || []).find(c => Number(c.id) === Number(selectedCustomerId)) || null;
}

function selectCustomer(c) {
  selectedCustomerId = c ? Number(c.id) : null;
  if (customerSearchEl) {
    customerSearchEl.value = c ? (c.name + (c.phone ? ' (' + c.phone + ')' : '')) : '';
    customerSearchEl.setAttribute('aria-expanded', 'false');
  }
  if (customerClearBtn) customerClearBtn.style.display = c ? 'inline-flex' : 'none';
  if (customerDropdownEl) customerDropdownEl.style.display = 'none';
}

function renderCustomerDropdown(queryText) {
  if (!customerDropdownEl) return;
  const q = (queryText || '').trim().toLowerCase();
  const list = (window.__customers || []).filter(c =>
    !q || (c.name || '').toLowerCase().includes(q) || (c.phone || '').includes(q)
  );
  let html = '<button type="button" class="combo-opt' + (!selectedCustomerId ? ' selected' : '') + '" data-cid=""><span>Walk-in Customer</span><span class="combo-opt-sub">Cash / General</span></button>';
  list.slice(0, 30).forEach(c => {
    const isSel = Number(selectedCustomerId) === Number(c.id);
    const balColor = c.credit_balance > 0 ? '#D97706' : '#059669';
    html += '<button type="button" class="combo-opt' + (isSel ? ' selected' : '') + '" data-cid="' + c.id + '">' +
      '<div style="min-width:0;overflow:hidden"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(c.name) + '</div>' +
      '<div class="combo-opt-sub">' + esc(c.phone || 'No phone') + '</div></div>' +
      '<span class="tnum" style="font-size:0.78rem;font-weight:700;color:' + balColor + ';flex:none">₹' + Number(c.credit_balance || 0).toFixed(2) + '</span>' +
    '</button>';
  });
  if (list.length > 30) {
    html += '<div style="padding:6px 10px;font-size:0.75rem;color:var(--color-muted-fg)">Showing 30 of ' + list.length + ' — type to narrow down</div>';
  }
  html += '<button type="button" class="combo-opt" data-cid="__new__" style="border-top:1px solid var(--color-border);margin-top:2px;color:var(--color-accent);font-weight:700"><span>+ Add New Customer…</span></button>';
  customerDropdownEl.innerHTML = html;
  customerDropdownEl.style.display = 'block';
  if (customerSearchEl) customerSearchEl.setAttribute('aria-expanded', 'true');
  customerDropdownEl.querySelectorAll('.combo-opt').forEach(btn => {
    btn.onclick = () => {
      const cid = btn.dataset.cid;
      if (cid === '__new__') {
        selectCustomer(getSelectedCustomer());
        openAddCustomerModal();
        return;
      }
      if (!cid) { selectCustomer(null); return; }
      const found = (window.__customers || []).find(c => Number(c.id) === Number(cid));
      selectCustomer(found || null);
    };
  });
}

async function loadCustomers() {
  try {
    const customers = await api('/api/customers');
    window.__customers = Array.isArray(customers) ? customers : [];
    const current = getSelectedCustomer();
    if (selectedCustomerId && !current) selectedCustomerId = null;
    if (customerSearchEl && document.activeElement !== customerSearchEl) {
      customerSearchEl.value = current ? (current.name + (current.phone ? ' (' + current.phone + ')' : '')) : '';
    }
    if (customerClearBtn) customerClearBtn.style.display = current ? 'inline-flex' : 'none';
  } catch (e) { console.error('load customers failed', e); }
}

function updateGstButton() {
  if (!gstSelect) return;
  gstSelect.setAttribute('data-active', gstEnabled ? 'true' : 'false');
  if (!gstEnabled) {
    gstSelect.value = 'off';
    return;
  }
  const val = String(taxRatePercent);
  if (!Array.from(gstSelect.options).some(o => o.value === val)) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = taxName + ': ' + val + '%';
    gstSelect.appendChild(opt);
  }
  gstSelect.value = val;
}

on('gstSelect', 'onchange', async (e) => {
  const raw = e.target.value;
  const body = raw === 'off'
    ? { gst_enabled: false }
    : { gst_enabled: true, tax_rate_percent: Number(raw) };
  try {
    const res = await api('/api/config/gst', { method: 'POST', body });
    gstEnabled = Boolean(res.gst_enabled);
    if (res.tax_rate_percent !== undefined) taxRatePercent = Number(res.tax_rate_percent);
    if (res.tax_name) taxName = res.tax_name;
    updateGstButton();
    render();
    showToast(gstEnabled ? (taxName + ' enabled (' + taxRatePercent + '%)') : (taxName + ' disabled'), 'info');
  } catch (err) {
    showToast('Failed to update GST: ' + err.message, 'error');
  }
});

let pinConfigured = false;

function openShopSettingsModal(verifiedPin) {
  openModal({
    title: 'Brand & Print Header Settings',
    submitLabel: 'Save Settings',
    bodyHtml:
      '<div class="fld"><label for="msShopName">Brand / Shop Name <span class="req">*</span></label><input id="msShopName" value="' + esc(shopSettings.shop_name) + '" placeholder="e.g. Sri Lakshmi Stores" required></div>' +
      '<div class="fld"><label for="msHeader">Print Header (use | for new line)</label><input id="msHeader" value="' + esc(shopSettings.receipt_header) + '" placeholder="e.g. MG Road | Ph: 9876543210 | GSTIN: ..."></div>' +
      '<div class="fld"><label for="msFooter">Print Footer</label><input id="msFooter" value="' + esc(shopSettings.receipt_footer) + '" placeholder="Thank you for visiting!"></div>' +
      '<div class="fld"><label for="msReceiptWidth">Paper Width (Thermal Printer)</label>' +
        '<select id="msReceiptWidth">' +
          '<option value="48"' + (Number(shopSettings.receipt_width) === 48 ? ' selected' : '') + '>80mm (48 columns — Standard)</option>' +
          '<option value="42"' + (Number(shopSettings.receipt_width) === 42 ? ' selected' : '') + '>80mm (42 columns — Compact)</option>' +
          '<option value="32"' + (Number(shopSettings.receipt_width) === 32 ? ' selected' : '') + '>58mm (32 columns)</option>' +
        '</select></div>' +
      '<div class="fld"><label for="msUpiId">Shop UPI ID / VPA (for QR code)</label><input id="msUpiId" value="' + esc(shopSettings.upi_id || '') + '" placeholder="e.g. myshop@okicici"></div>' +
      '<div class="fld"><label for="msNewPin">Change Owner PIN (optional, 4+ chars)</label><input id="msNewPin" type="password" inputmode="numeric" placeholder="Leave blank to keep current PIN"></div>',
    onSubmit: async () => {
      const name = $('msShopName').value.trim();
      if (!name) return showModalError('Brand / Shop Name is required.');
      const newPin = $('msNewPin').value.trim();
      if (newPin && (newPin.length < 4 || newPin.length > 12)) {
        return showModalError('New PIN must be 4 to 12 characters.');
      }
      try {
        const res = await api('/api/shop', {
          method: 'POST',
          body: {
            shop_name: name,
            receipt_header: $('msHeader').value.trim(),
            receipt_footer: $('msFooter').value.trim(),
            receipt_width: Number($('msReceiptWidth').value) || 48,
            upi_id: $('msUpiId').value.trim(),
            pin: verifiedPin
          }
        });
        if (newPin) {
          await api('/api/owner-pin/set', {
            method: 'POST',
            body: { current_pin: verifiedPin, new_pin: newPin }
          });
          pinConfigured = true;
        }
        shopSettings = {
          shop_name: res.shop_name || name,
          receipt_header: res.receipt_header || '',
          receipt_footer: res.receipt_footer || '',
          upi_id: res.upi_id || '',
          receipt_width: Number(res.receipt_width) || 48
        };
        const sn = $('shopName');
        if (sn) sn.textContent = shopSettings.shop_name;
        closeModal();
        showToast('Brand & print header updated', 'success');
      } catch (e) {
        showModalError('Failed to save settings: ' + e.message);
      }
    }
  });
}

function requestOwnerPin(onVerified) {
  if (!pinConfigured) {
    openModal({
      title: 'Set Owner PIN',
      submitLabel: 'Set PIN & Continue',
      bodyHtml:
        '<p style="margin:0;font-size:0.85rem;color:var(--color-muted-fg)">Create an Owner PIN to protect Brand, Print Header, and Receipt Deletion.</p>' +
        '<div class="fld"><label for="setupPin1">New Owner PIN (4–12 chars) <span class="req">*</span></label><input id="setupPin1" type="password" inputmode="numeric" required></div>' +
        '<div class="fld"><label for="setupPin2">Confirm PIN <span class="req">*</span></label><input id="setupPin2" type="password" inputmode="numeric" required></div>',
      onSubmit: async () => {
        const p1 = $('setupPin1').value.trim();
        const p2 = $('setupPin2').value.trim();
        if (p1.length < 4 || p1.length > 12) return showModalError('PIN must be 4 to 12 characters.');
        if (p1 !== p2) return showModalError('PINs do not match.');
        try {
          await api('/api/owner-pin/set', { method: 'POST', body: { new_pin: p1 } });
          pinConfigured = true;
          closeModal();
          showToast('Owner PIN set', 'success');
          onVerified(p1);
        } catch (e) {
          showModalError('Failed to set PIN: ' + e.message);
        }
      }
    });
    return;
  }

  openModal({
    title: 'Owner PIN Required',
    submitLabel: 'Unlock',
    bodyHtml:
      '<div class="fld"><label for="verifyPinInput">Enter Owner PIN</label><input id="verifyPinInput" type="password" inputmode="numeric" placeholder="••••" required></div>',
    onSubmit: async () => {
      const pin = $('verifyPinInput').value.trim();
      if (!pin) return showModalError('Enter your Owner PIN.');
      try {
        await api('/api/owner-pin/verify', { method: 'POST', body: { pin } });
        closeModal();
        onVerified(pin);
      } catch (e) {
        showModalError('Invalid Owner PIN');
        $('verifyPinInput').select();
      }
    }
  });
}

function requestOwnerBrandAccess() {
  requestOwnerPin((pin) => openShopSettingsModal(pin));
}

on('shopName', 'ondblclick', requestOwnerBrandAccess);
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'b') {
    e.preventDefault();
    requestOwnerBrandAccess();
  }
});

window.__itemIcons = [];
window.__iconMap = {};

async function ensureIconsLoaded() {
  if (window.__itemIcons.length > 0) return window.__itemIcons;
  try {
    const list = await api('/api/icons');
    window.__itemIcons = Array.isArray(list) ? list : [];
    const map = {};
    window.__itemIcons.forEach(ic => { map[ic.key] = ic; });
    window.__iconMap = map;
  } catch (e) { console.error('load icons failed', e); }
  return window.__itemIcons;
}

async function syncPrinters() {
  try {
    const data = await api('/api/printers');
    const sel = $('printer-select');
    if (sel && data && Array.isArray(data.devices)) {
      let opts = '<option value="">-- Select Printer --</option>';
      data.devices.forEach(d => {
        opts += '<option value="' + esc(d.value) + '">' + esc(d.label) + '</option>';
      });
      if (data.configured && !data.devices.some(d => d.value === data.configured)) {
        opts += '<option value="' + esc(data.configured) + '">' + esc(data.configured) + '</option>';
      }
      opts += '<option value="none">None (Browser Print)</option>';
      sel.innerHTML = opts;
      if (data.configured) sel.value = data.configured;
    }
    if (data && data.configured) {
      deviceState.printer.selectedDevice = data.configured;
      deviceState.printer.status = 'connected';
      updateDeviceIndicator('printer');
    }
  } catch (e) { console.error('load printers failed', e); }
}

async function printReceiptText(text, isModal) {
  const target = deviceState.printer.selectedDevice;
  if (target && text) {
    try {
      await api('/api/print', { method: 'POST', body: { text, device: target } });
      showToast('Sent receipt to ' + target, 'success');
      return;
    } catch (e) {
      showToast('Printer error (' + target + '): ' + e.message, 'error');
      return;
    }
  }
  if (isModal) document.body.classList.add('printing-modal');
  window.print();
  if (isModal) setTimeout(() => document.body.classList.remove('printing-modal'), 500);
}

async function load() {
  const [shop, products] = await Promise.all([api('/api/shop'), api('/api/products'), ensureIconsLoaded(), syncPrinters()]);
  if (shop) {
    const sName = shop.shop_name || shop.name || 'FastBill';
    shopSettings = {
      shop_name: sName,
      receipt_header: shop.receipt_header || '',
      receipt_footer: shop.receipt_footer || 'Thank you for visiting!',
      upi_id: shop.upi_id || '',
      receipt_width: Number(shop.receipt_width) || 48
    };
    const sn = $('shopName');
    if (sn) sn.textContent = sName;
    if (shop.gst_enabled !== undefined) gstEnabled = Boolean(shop.gst_enabled);
    if (shop.tax_rate_percent !== undefined) taxRatePercent = Number(shop.tax_rate_percent);
    if (shop.tax_name) taxName = shop.tax_name;
    if (shop.pin_configured !== undefined) pinConfigured = Boolean(shop.pin_configured);
    updateGstButton();
  }
  await loadCustomers();
  render();
  renderProducts(products);
  window.__products = products;
  const invParam = new URLSearchParams(location.search).get('invoice');
  if (invParam) window.viewReceipt(invParam);
  const purParam = new URLSearchParams(location.search).get('purchase');
  if (purParam) window.viewPurchaseReceipt(purParam);
}

function cartSubtotal() {
  return cart.reduce((sum, it) => sum + it.line_total, 0);
}

function cartTaxAmount(subtotal) {
  return gstEnabled ? subtotal * (taxRatePercent / 100) : 0;
}

function cartDiscountAmount(base) {
  if (discountType === 'percentage' && discountValue) return base * (discountValue / 100);
  if (discountType === 'fixed' && discountValue) return discountValue;
  return 0;
}

function cartGrandTotal() {
  const subtotal = cartSubtotal();
  const tax = cartTaxAmount(subtotal);
  const gross = subtotal + tax;
  const rawTotal = Math.max(0, gross - cartDiscountAmount(gross));
  return Math.round(rawTotal);
}

function render() {
  itemsEl.innerHTML = '';
  const subtotal = cartSubtotal();
  const tax = cartTaxAmount(subtotal);
  const gross = subtotal + tax;
  const discount = Math.min(gross, cartDiscountAmount(gross));
  const rawTotal = Math.max(0, gross - discount);
  const total = Math.round(rawTotal);
  const roundOff = Number((total - rawTotal).toFixed(2));

  if (cart.length === 0) {
    itemsEl.innerHTML = '<div class="cart-empty">No items in bill. Scan a barcode or select a product.</div>';
  } else {
    cart.forEach((it, i) => {
      const d = document.createElement('div');
      d.className = 'item-row';
      const w = it.weight ? '<span class="item-weight">' + ICON_SCALE + ' ' + it.weight.toFixed(3) + ' kg</span>' : '';
      d.innerHTML =
        '<div class="item-info">' +
          '<div class="item-name">' + esc(it.name) + '</div>' +
          '<div class="item-sub"><span class="tnum">₹' + Number(it.unit_price).toFixed(2) + ' / ' + esc(it.unit) + '</span>' + w + '</div>' +
        '</div>' +
        '<div class="qty-stepper">' +
          '<button type="button" aria-label="Decrease quantity" onclick="stepQty(' + i + ', -1)">−</button>' +
          '<input type="number" step="any" min="0" class="qty-input tnum" aria-label="Quantity for ' + esc(it.name) + '" value="' + (Number.isInteger(it.quantity) ? it.quantity : Number(it.quantity.toFixed(3))) + '" onfocus="this.select()" onchange="setQty(' + i + ', this.value)">' +
          '<button type="button" aria-label="Increase quantity" onclick="stepQty(' + i + ', 1)">+</button>' +
        '</div>' +
        '<div class="item-right">' +
          '<span class="item-price tnum">₹' + it.line_total.toFixed(2) + '</span>' +
          '<button type="button" class="del" aria-label="Remove ' + esc(it.name) + '" onclick="removeItem(' + i + ')">' + ICON_CLOSE + '</button>' +
        '</div>';
      itemsEl.appendChild(d);
    });
  }

  const totalQty = cart.reduce((s, it) => s + it.quantity, 0);
  cartCountEl.textContent = (Number.isInteger(totalQty) ? totalQty : totalQty.toFixed(2)) + (totalQty === 1 ? ' item' : ' items');
  subtotalEl.textContent = '₹' + subtotal.toFixed(2);
  if (gstEnabled && taxRatePercent > 0) {
    const halfRate = Number((taxRatePercent / 2).toFixed(2));
    const cgst = Number((tax / 2).toFixed(2));
    const sgst = Number((tax - cgst).toFixed(2));
    cgstRowEl.style.display = 'flex';
    cgstLabelEl.textContent = 'CGST (' + halfRate + '%)';
    cgstAmtEl.textContent = '₹' + cgst.toFixed(2);
    sgstRowEl.style.display = 'flex';
    sgstLabelEl.textContent = 'SGST (' + halfRate + '%)';
    sgstAmtEl.textContent = '₹' + sgst.toFixed(2);
  } else {
    cgstRowEl.style.display = 'none';
    sgstRowEl.style.display = 'none';
  }
  if (discount > 0) {
    discountRowEl.style.display = 'flex';
    discountAmtEl.textContent = '-₹' + discount.toFixed(2);
  } else {
    discountRowEl.style.display = 'none';
  }
  if (Math.abs(roundOff) > 0.004) {
    roundOffRowEl.style.display = 'flex';
    roundOffAmtEl.textContent = (roundOff > 0 ? '+₹' : '-₹') + Math.abs(roundOff).toFixed(2);
  } else {
    roundOffRowEl.style.display = 'none';
  }
  grandTotalEl.textContent = '₹' + total.toFixed(2);
  const paid = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const due = Math.max(0, total - paid);
  paidAmtEl.textContent = '₹' + paid.toFixed(2);
  dueAmtEl.textContent = '₹' + due.toFixed(2);
  dueAmtEl.style.color = due > 0 ? '#D97706' : '#059669';
  const topGrand = $('top-grand-total');
  const topPaid = $('top-paid-amt');
  const topDue = $('top-due-amt');
  if (topGrand) topGrand.textContent = '₹' + total.toFixed(2);
  if (topPaid) topPaid.textContent = '₹' + paid.toFixed(2);
  if (topDue) {
    topDue.textContent = '₹' + due.toFixed(2);
    topDue.style.color = due > 0 ? '#D97706' : '#059669';
  }
}

window.stepQty = function(i, delta) {
  const it = cart[i];
  if (!it) return;
  const next = Number((it.quantity + delta).toFixed(3));
  if (next <= 0) {
    cart.splice(i, 1);
  } else {
    it.quantity = next;
    it.line_total = it.quantity * it.unit_price;
  }
  render();
};

window.setQty = function(i, rawVal) {
  const it = cart[i];
  if (!it) return;
  const val = parseFloat(rawVal);
  if (isNaN(val) || val <= 0) {
    cart.splice(i, 1);
  } else {
    it.quantity = Number(val.toFixed(3));
    it.line_total = it.quantity * it.unit_price;
  }
  render();
};

window.removeItem = function(i) { cart.splice(i, 1); render(); };

if (customerSearchEl) {
  customerSearchEl.onfocus = () => {
    customerSearchEl.select();
    renderCustomerDropdown('');
  };
  customerSearchEl.oninput = () => renderCustomerDropdown(customerSearchEl.value);
  customerSearchEl.onkeydown = (e) => {
    if (e.key === 'Escape') {
      selectCustomer(getSelectedCustomer());
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = customerSearchEl.value.trim().toLowerCase();
      if (!q) { selectCustomer(null); return; }
      const match = (window.__customers || []).find(c =>
        (c.name || '').toLowerCase().includes(q) || (c.phone || '').includes(q)
      );
      if (match) selectCustomer(match);
    }
  };
}
if (customerClearBtn) customerClearBtn.onclick = () => selectCustomer(null);
document.addEventListener('click', (e) => {
  if (customerDropdownEl && customerDropdownEl.style.display === 'block' && customerComboEl && !customerComboEl.contains(e.target)) {
    selectCustomer(getSelectedCustomer());
  }
});

// ---------- Add Customer Modal ----------
function openAddCustomerModal() {
  openModal({
    title: 'Add New Customer',
    submitLabel: 'Save Customer',
    bodyHtml:
      '<div class="fld"><label for="mcName">Name <span class="req">*</span></label><input id="mcName" placeholder="e.g. Ramesh Traders" required></div>' +
      '<div class="fld"><label for="mcPhone">Phone</label><input id="mcPhone" type="tel" placeholder="9876543210"></div>' +
      '<div class="fld"><label for="mcAddress">Address</label><input id="mcAddress" placeholder="Shop / Street address"></div>' +
      '<div class="form-grid">' +
        '<div class="fld"><label for="mcGst">GSTIN (optional)</label><input id="mcGst" placeholder="29ABCDE1234F1Z5"></div>' +
        '<div class="fld"><label for="mcLimit">Credit Limit (₹)</label><input id="mcLimit" type="number" step="0.01" value="0"></div>' +
      '</div>',
    onSubmit: async () => {
      const name = $('mcName').value.trim();
      if (!name) return showModalError('Customer name is required.');
      try {
        const c = await api('/api/customers', {
          method: 'POST',
          body: {
            name,
            phone: $('mcPhone').value.trim() || null,
            address: $('mcAddress').value.trim() || null,
            tax_id: $('mcGst').value.trim() || null,
            credit_limit: parseFloat($('mcLimit').value) || 0
          }
        });
        selectedCustomerId = c.id;
        await loadCustomers();
        closeModal();
        showToast('Customer added: ' + c.name, 'success');
      } catch (e) {
        showModalError('Failed to add customer: ' + e.message);
      }
    }
  });
}

on('addCustomerBtn', 'onclick', openAddCustomerModal);

async function addProduct(id, qty = 1, productObj = null) {
  const p = productObj || (window.__products || []).find(x => x.id === id);
  if (!p) return;
  const addQty = Number(qty) > 0 ? Number(qty) : 1;
  const existing = cart.findIndex(x => x.product_id === id);
  if (existing >= 0) {
    cart[existing].quantity = Number((cart[existing].quantity + addQty).toFixed(3));
    cart[existing].line_total = cart[existing].quantity * cart[existing].unit_price;
  } else {
    cart.push({ product_id: p.id, sku: p.sku, name: p.name, unit: p.unit, quantity: addQty, unit_price: p.sale_price, line_total: addQty * p.sale_price });
  }
  render();
}

async function search(submitEnter = false) {
  const raw = searchEl.value.trim();
  if (!raw) { window.__searchQty = 1; renderProducts(window.__products); return; }
  const m = raw.match(/^([0-9]+(?:[.][0-9]+)?)[ ]*[xX*](.*)$/);
  const qty = m ? parseFloat(m[1]) : 1;
  window.__searchQty = qty > 0 ? qty : 1;
  const q = m ? m[2].trim() : raw;
  if (!q) { renderProducts(window.__products); return; }
  const results = await api('/api/products?search=' + encodeURIComponent(q));
  if (submitEnter && results.length > 0 && qty > 0) {
    const qLow = q.toLowerCase();
    const exact = results.find(p => (p.barcode || '').toLowerCase() === qLow || (p.sku || '').toLowerCase() === qLow);
    const chosen = exact || (m ? results[0] : null);
    if (chosen) {
      await addProduct(chosen.id, qty, chosen);
      searchEl.value = '';
      window.__searchQty = 1;
      renderProducts(window.__products);
      showToast('Added ' + qty + ' × ' + chosen.name, 'success');
      return;
    }
  }
  renderProducts(results);
}

function getProductIcon(p) {
  const map = window.__iconMap || {};
  if (p.icon && map[p.icon]) return map[p.icon].svg;
  const u = (p.unit || '').toLowerCase();
  if (u === 'kg' || u === 'gram') return (map.scale && map.scale.svg) || ICON_SCALE;
  if (u === 'meter') return (map.ruler && map.ruler.svg) || ICON_TAG;
  if (u === 'box' || u === 'packet') return (map.package && map.package.svg) || ICON_PACKAGE;
  return (map.tag && map.tag.svg) || ICON_TAG;
}

function getRecentIconKeys() {
  try { return JSON.parse(localStorage.getItem('fastbill_recent_icons') || '[]'); } catch { return []; }
}

function recordRecentIconKey(key) {
  if (!key) return;
  try {
    const next = [key, ...getRecentIconKeys().filter(k => k !== key)].slice(0, 12);
    localStorage.setItem('fastbill_recent_icons', JSON.stringify(next));
  } catch {}
}

function setProductIconPreview(hiddenInputId, previewId, key) {
  const input = $(hiddenInputId);
  const preview = $(previewId);
  if (input) input.value = key || '';
  if (!preview) return;
  const ic = key && window.__iconMap ? window.__iconMap[key] : null;
  if (ic) {
    preview.innerHTML = ic.svg + '<span>' + esc(ic.label || ic.key) + '</span>';
  } else {
    preview.textContent = 'Auto (by unit)';
  }
}

async function openIconPickerModal(hiddenInputId, previewId) {
  const icons = await ensureIconsLoaded();
  const currentKey = ($(hiddenInputId) && $(hiddenInputId).value) || '';
  const cats = ['All'];
  const recentKeys = getRecentIconKeys();
  if (recentKeys.length > 0) cats.push('Recent');
  const seen = new Set();
  icons.forEach(ic => {
    const c = ic.category || 'General';
    if (!seen.has(c)) { seen.add(c); cats.push(c); }
  });

  let activeCat = 'All';
  let query = '';
  let limit = 60;

  openModal({
    title: 'Choose Product Icon (' + icons.length + ')',
    submitLabel: 'Use Auto',
    submitClass: 'secondary',
    bodyHtml:
      '<div class="fld"><input id="iconSearchInput" placeholder="Search icons by name, tag, or category…" aria-label="Search icons"></div>' +
      '<div class="icon-modal-cats" id="iconModalCats">' +
        cats.map(c => '<button type="button" class="icon-modal-cat" data-cat="' + esc(c) + '" aria-pressed="' + (c === 'All' ? 'true' : 'false') + '">' + esc(c) + '</button>').join('') +
      '</div>' +
      '<div class="icon-modal-grid" id="iconModalGrid"></div>' +
      '<div class="icon-modal-more" id="iconModalMore"></div>',
    onRender: () => {
      const dlg = $('modal-dialog');
      if (dlg) dlg.classList.add('wide');
      const grid = $('iconModalGrid');
      const more = $('iconModalMore');
      const searchInput = $('iconSearchInput');

      function getFiltered() {
        let list = icons;
        if (activeCat === 'Recent') {
          const rMap = new Map(icons.map(i => [i.key, i]));
          list = recentKeys.map(k => rMap.get(k)).filter(Boolean);
        } else if (activeCat !== 'All') {
          list = icons.filter(ic => (ic.category || 'General') === activeCat);
        }
        if (query) {
          const q = query.toLowerCase();
          list = list.filter(ic =>
            ic.key.toLowerCase().includes(q) ||
            (ic.label || '').toLowerCase().includes(q) ||
            (ic.category || '').toLowerCase().includes(q) ||
            (Array.isArray(ic.tags) && ic.tags.some(t => t.toLowerCase().includes(q)))
          );
        }
        return list;
      }

      function renderGrid() {
        const filtered = getFiltered();
        const slice = filtered.slice(0, limit);
        if (slice.length === 0) {
          grid.innerHTML = '<div class="cart-empty" style="grid-column:1/-1">No matching icons.</div>';
          more.innerHTML = '';
          return;
        }
        grid.innerHTML = slice.map(ic =>
          '<button type="button" class="icon-modal-item' + (ic.key === currentKey ? ' selected' : '') + '" data-key="' + esc(ic.key) + '" title="' + esc(ic.label || ic.key) + '">' +
            ic.svg + '<span>' + esc(ic.label || ic.key) + '</span>' +
          '</button>'
        ).join('');
        grid.querySelectorAll('.icon-modal-item').forEach(btn => {
          btn.onclick = () => {
            const k = btn.dataset.key || '';
            setProductIconPreview(hiddenInputId, previewId, k);
            recordRecentIconKey(k);
            closeModal();
          };
        });
        const rem = filtered.length - slice.length;
        more.innerHTML = '<span>Showing ' + slice.length + ' of ' + filtered.length + '</span>' +
          (rem > 0 ? '<button type="button" class="btn secondary sm" id="iconLoadMoreBtn">Show more (+' + Math.min(60, rem) + ')</button>' : '');
        const loadMoreBtn = $('iconLoadMoreBtn');
        if (loadMoreBtn) {
          loadMoreBtn.onclick = () => { limit += 60; renderGrid(); };
        }
      }

      $('iconModalCats').querySelectorAll('.icon-modal-cat').forEach(btn => {
        btn.onclick = () => {
          activeCat = btn.dataset.cat || 'All';
          limit = 60;
          $('iconModalCats').querySelectorAll('.icon-modal-cat').forEach(b => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
          renderGrid();
        };
      });

      let timer = null;
      searchInput.oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(() => { query = searchInput.value.trim(); limit = 60; renderGrid(); }, 80);
      };

      renderGrid();
      searchInput.focus();
    },
    onSubmit: async () => {
      setProductIconPreview(hiddenInputId, previewId, '');
      closeModal();
    }
  });
}

on('pPickIconBtn', 'onclick', () => openIconPickerModal('pIcon', 'pIconPreview'));
on('pClearIconBtn', 'onclick', () => setProductIconPreview('pIcon', 'pIconPreview', ''));
on('ePickIconBtn', 'onclick', () => openIconPickerModal('eIcon', 'eIconPreview'));
on('eClearIconBtn', 'onclick', () => setProductIconPreview('eIcon', 'eIconPreview', ''));

function renderProducts(products) {
  const box = $('quick-add');
  box.innerHTML = '';
  if (!products || products.length === 0) {
    box.innerHTML = '<div class="cart-empty" style="grid-column:1/-1">No matching products found.</div>';
    return;
  }
  products.slice(0, 12).forEach(p => {
    const qty = Number(p.quantity || 0);
    const threshold = Number(p.low_stock_threshold || 0);
    const isLow = qty <= threshold;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'prod-card';
    btn.innerHTML =
      '<span class="prod-icon" aria-hidden="true">' + getProductIcon(p) + '</span>' +
      '<div class="prod-card-top">' +
        '<span class="prod-name">' + esc(p.name) + '</span>' +
      '</div>' +
      '<div class="prod-meta">' + esc(p.sku || p.barcode || p.category || p.unit) + ' · ' + esc(p.unit) + '</div>' +
      '<div class="prod-card-bottom">' +
        '<span class="prod-price tnum">₹' + Number(p.sale_price).toFixed(2) + '</span>' +
        '<span class="stock-pill tnum' + (isLow ? ' low' : '') + '">' + qty + ' ' + esc(p.unit) + '</span>' +
      '</div>';
    btn.onclick = () => {
      const q = window.__searchQty > 0 ? window.__searchQty : 1;
      addProduct(p.id, q, p);
      if (q !== 1) {
        searchEl.value = '';
        window.__searchQty = 1;
        renderProducts(window.__products);
        showToast('Added ' + q + ' × ' + p.name, 'success');
      }
    };
    box.appendChild(btn);
  });
}

searchEl.oninput = () => { clearTimeout(window.__searchTimer); window.__searchTimer = setTimeout(() => search(false), 250); };
searchEl.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); search(true); } };

on('weighBtn', 'onclick', async () => {
  try {
    const r = await api('/api/scale/weigh');
    scaleWeight = r.weight_kg;
    setDeviceStatus('scale', 'connected', scaleWeight);
    if (scaleReadoutSpan) scaleReadoutSpan.textContent = scaleWeight.toFixed(3) + ' kg';
    if (cart.length) {
      const last = cart[cart.length - 1];
      last.weight = scaleWeight;
      last.quantity = scaleWeight;
      last.line_total = scaleWeight * last.unit_price;
      render();
      showToast('Weighed ' + scaleWeight.toFixed(3) + ' kg for ' + last.name, 'success');
    } else {
      showToast('Scale reading: ' + scaleWeight.toFixed(3) + ' kg', 'info');
    }
  } catch (e) {
    setDeviceStatus('scale', 'offline', 0);
    if (scaleReadoutSpan) scaleReadoutSpan.textContent = '—';
    showToast('Scale read failed: ' + e.message, 'error');
  }
});

// ---------- Discount Modal ----------
function applyDiscount() {
  if (!cart.length) return showToast('Add items to the bill before applying a discount.', 'warn');
  let selectedType = discountType || 'percentage';
  openModal({
    title: 'Apply Bill Discount',
    submitLabel: 'Apply Discount',
    extraFooterHtml: discountValue > 0 ? '<button type="button" class="btn secondary" id="clear-disc-btn" style="margin-right:auto">Remove</button>' : '',
    bodyHtml:
      '<div class="fld"><span class="fld-label" id="discTypeLabel">Discount Type</span>' +
        '<div class="pill-group" id="disc-type-pills" role="group" aria-labelledby="discTypeLabel">' +
          '<button type="button" class="pill-btn' + (selectedType === 'percentage' ? ' active' : '') + '" data-type="percentage">Percentage (%)</button>' +
          '<button type="button" class="pill-btn' + (selectedType === 'fixed' ? ' active' : '') + '" data-type="fixed">Fixed (₹)</button>' +
        '</div>' +
      '</div>' +
      '<div class="fld"><label for="discVal">Value</label><input id="discVal" type="number" step="0.01" min="0" value="' + (discountValue || '') + '" placeholder="e.g. 10"></div>',
    onRender: () => {
      document.querySelectorAll('#disc-type-pills .pill-btn').forEach(b => {
        b.onclick = () => {
          selectedType = b.dataset.type;
          document.querySelectorAll('#disc-type-pills .pill-btn').forEach(x => x.classList.remove('active'));
          b.classList.add('active');
        };
      });
      const clearBtn = $('clear-disc-btn');
      if (clearBtn) {
        clearBtn.onclick = () => {
          discountType = null;
          discountValue = 0;
          render();
          closeModal();
          showToast('Discount removed', 'info');
        };
      }
    },
    onSubmit: async () => {
      const val = parseFloat($('discVal').value);
      if (isNaN(val) || val < 0) return showModalError('Enter a valid discount amount.');
      if (selectedType === 'percentage' && val > 100) return showModalError('Percentage discount cannot exceed 100%.');
      discountType = selectedType;
      discountValue = val;
      render();
      closeModal();
      showToast('Discount applied', 'success');
    }
  });
}

// ---------- Split Payments Modal ----------
function addPaymentSplit() {
  if (!cart.length) return showToast('Cart is empty.', 'warn');
  const total = cartGrandTotal();
  const paidSoFar = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const remaining = Math.max(0, total - paidSoFar);
  let selectedPayType = 'cash';

  openModal({
    title: 'Split Payment',
    submitLabel: 'Add Payment',
    extraFooterHtml: '<button type="button" class="btn slate" id="split-checkout-btn" style="margin-right:auto">Complete Sale</button>',
    bodyHtml:
      '<div class="tot-row" style="padding:8px 10px;background:var(--color-bg);border-radius:6px;border:1px solid var(--color-border)">' +
        '<span>Remaining Due</span><strong class="tnum" id="split-rem">₹' + remaining.toFixed(2) + '</strong>' +
      '</div>' +
      '<div class="fld"><span class="fld-label" id="splitTypeLabel">Method</span>' +
        '<div class="pill-group" id="split-type-pills" role="group" aria-labelledby="splitTypeLabel">' +
          '<button type="button" class="pill-btn active" data-type="cash">Cash</button>' +
          '<button type="button" class="pill-btn" data-type="card">Card</button>' +
          '<button type="button" class="pill-btn" data-type="upi">UPI</button>' +
          '<button type="button" class="pill-btn" data-type="credit">Credit</button>' +
        '</div>' +
      '</div>' +
      '<div class="fld"><label for="splitAmt">Amount (₹)</label><input id="splitAmt" type="number" step="0.01" min="0.01" value="' + remaining.toFixed(2) + '"></div>' +
      '<div id="split-list" style="display:flex;flex-direction:column;gap:4px"></div>',
    onRender: () => {
      const renderSplits = () => {
        const listEl = $('split-list');
        if (!listEl) return;
        listEl.innerHTML = payments.map((p) =>
          '<div class="list-row" style="padding:6px 10px;border:1px solid var(--color-border);border-radius:6px">' +
            '<span style="font-size:0.85rem;font-weight:600;text-transform:uppercase">' + esc(p.type) + '</span>' +
            '<span class="tnum" style="font-weight:700">₹' + Number(p.amount).toFixed(2) + '</span>' +
          '</div>'
        ).join('');
      };
      renderSplits();
      document.querySelectorAll('#split-type-pills .pill-btn').forEach(b => {
        b.onclick = () => {
          selectedPayType = b.dataset.type;
          document.querySelectorAll('#split-type-pills .pill-btn').forEach(x => x.classList.remove('active'));
          b.classList.add('active');
        };
      });
      $('split-checkout-btn').onclick = async () => {
        const paidNow = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
        if (paidNow + 0.005 < cartGrandTotal()) {
          return showModalError('Payments do not cover total. Remaining due: ₹' + (cartGrandTotal() - paidNow).toFixed(2));
        }
        closeModal();
        await checkout();
      };
    },
    onSubmit: async () => {
      const amt = parseFloat($('splitAmt').value);
      if (isNaN(amt) || amt <= 0) return showModalError('Enter a positive payment amount.');
      if (selectedPayType === 'credit' && !selectedCustomerId) {
        return showModalError('Select a customer first for credit payments.');
      }
      payments.push({ type: selectedPayType, amount: amt });
      render();
      closeModal();
      const newRemaining = Math.max(0, cartGrandTotal() - payments.reduce((s, p) => s + Number(p.amount || 0), 0));
      if (newRemaining <= 0.005) {
        await checkout();
      } else {
        addPaymentSplit();
      }
    }
  });
}

function clearPayments() {
  payments = [];
  discountType = null;
  discountValue = 0;
  render();
  showToast('Payments and discount cleared', 'info');
}

async function checkout(extraPayload) {
  if (!cart.length) return showToast('Cart is empty.', 'warn');
  const total = cartGrandTotal();
  const paid = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  if (paid + 0.005 < total) return showToast('Payments do not cover total. Due: ₹' + (total - paid).toFixed(2), 'warn');

  try {
    const payload = {
      payments: payments,
      items: cart,
      customer_id: selectedCustomerId || null,
      discount_type: discountType,
      discount_value: discountValue,
      ...(extraPayload || {})
    };
    const sale = await api('/api/sales', { method: 'POST', body: payload });
    receiptWrapEl.style.display = 'block';
    receiptEl.textContent = sale.receipt || JSON.stringify(sale, null, 2);
    const changeAmt = Number(sale.change_due || 0);
    cart = [];
    scaleWeight = null;
    selectCustomer(null);
    payments = [];
    discountType = null;
    discountValue = 0;
    setDeviceStatus('scale', 'offline', 0);
    if (scaleReadoutSpan) scaleReadoutSpan.textContent = '—';
    render();
    searchEl.value = '';
    window.__products = await api('/api/products');
    renderProducts(window.__products);
    await loadCustomers();
    showToast(changeAmt > 0 ? ('Sale completed! Return change: ₹' + changeAmt.toFixed(2)) : 'Sale completed!', 'success');
  } catch (e) {
    showToast('Checkout failed: ' + e.message, 'error');
  }
}

function openCashModal() {
  if (!cart.length) return showToast('Cart is empty.', 'warn');
  const total = Number(cartGrandTotal().toFixed(2));
  openModal({
    title: 'Cash Payment',
    submitLabel: 'Complete Cash Sale',
    bodyHtml:
      '<div class="tot-row" style="padding:10px 12px;background:var(--color-bg);border-radius:6px;border:1px solid var(--color-border)">' +
        '<span>Bill Total</span><strong class="tnum" style="font-size:1.15rem">₹' + total.toFixed(2) + '</strong>' +
      '</div>' +
      '<div class="fld"><label for="cashReceivedInput">Cash Given by Customer (₹)</label><input id="cashReceivedInput" type="number" step="0.01" min="0" value="' + total.toFixed(2) + '" required></div>' +
      '<div class="pill-group" id="cashDenomPills">' +
        '<button type="button" class="pill-btn" data-amt="' + total.toFixed(2) + '">Exact</button>' +
        '<button type="button" class="pill-btn" data-amt="100">₹100</button>' +
        '<button type="button" class="pill-btn" data-amt="200">₹200</button>' +
        '<button type="button" class="pill-btn" data-amt="500">₹500</button>' +
        '<button type="button" class="pill-btn" data-amt="1000">₹1000</button>' +
        '<button type="button" class="pill-btn" data-amt="2000">₹2000</button>' +
      '</div>' +
      '<div id="cashChangeBox" class="tot-row" style="padding:10px 12px;border-radius:6px;border:1px solid var(--color-accent-border);background:var(--color-accent-soft);color:var(--color-success-fg)">' +
        '<span id="cashChangeLabel">Change to Return</span><strong class="tnum" id="cashChangeAmt" style="font-size:1.15rem">₹0.00</strong>' +
      '</div>',
    onRender: () => {
      const inp = $('cashReceivedInput');
      const box = $('cashChangeBox');
      const lbl = $('cashChangeLabel');
      const amtEl = $('cashChangeAmt');
      function updateDiff() {
        const given = parseFloat(inp.value);
        if (isNaN(given) || given < total) {
          const short = isNaN(given) ? total : (total - given);
          box.style.background = 'var(--color-warning-bg)';
          box.style.borderColor = '#FDE68A';
          box.style.color = 'var(--color-warning-fg)';
          lbl.textContent = 'Remaining Due';
          amtEl.textContent = '₹' + short.toFixed(2);
        } else {
          const chg = given - total;
          box.style.background = 'var(--color-accent-soft)';
          box.style.borderColor = 'var(--color-accent-border)';
          box.style.color = 'var(--color-success-fg)';
          lbl.textContent = 'Change to Return';
          amtEl.textContent = '₹' + chg.toFixed(2);
        }
      }
      inp.oninput = updateDiff;
      inp.select();
      document.querySelectorAll('#cashDenomPills .pill-btn').forEach(b => {
        b.onclick = () => {
          inp.value = Number(b.dataset.amt).toFixed(2);
          updateDiff();
          inp.focus();
        };
      });
      updateDiff();
    },
    onSubmit: async () => {
      const given = parseFloat($('cashReceivedInput').value);
      if (isNaN(given) || given + 0.005 < total) {
        return showModalError('Cash given is less than bill total (₹' + total.toFixed(2) + ').');
      }
      closeModal();
      payments = [{ type: 'cash', amount: total }];
      await checkout({ amount_tendered: given });
    }
  });
}

on('cashBtn', 'onclick', openCashModal);
on('cardBtn', 'onclick', () => { if (!cart.length) return showToast('Cart is empty.', 'warn'); payments = [{ type: 'card', amount: cartGrandTotal() }]; checkout(); });
function pushUpiDisplay(status, amount) {
  api('/api/upi-display', { method: 'POST', body: { status, amount } }).catch(() => {});
}

async function openUpiQrModal() {
  if (!cart.length) return showToast('Cart is empty.', 'warn');
  const total = cartGrandTotal();
  const upiId = (shopSettings.upi_id || '').trim();
  pushUpiDisplay('paying', total);
  let qrHtml = '<div style="padding:14px;background:var(--color-bg);border:1px solid var(--color-border);border-radius:var(--radius-sm);font-size:0.85rem;color:var(--color-muted-fg)">No Shop UPI ID configured yet. Double-click the Shop Name (or press <strong>Ctrl+Shift+B</strong>) to set your UPI ID for dynamic QR codes.</div>';
  if (upiId) {
    const upiUri = 'upi://pay?pa=' + encodeURIComponent(upiId) + '&pn=' + encodeURIComponent(shopSettings.shop_name) + '&am=' + total.toFixed(2) + '&cu=INR';
    try {
      const r = await api('/api/qr?text=' + encodeURIComponent(upiUri));
      qrHtml = '<div style="display:flex;justify-content:center;padding:8px;background:#fff;border:1px solid var(--color-border);border-radius:var(--radius-sm)">' + r.svg + '</div>' +
        '<div style="font-size:0.82rem;color:var(--color-muted-fg);word-break:break-all">UPI ID: <strong>' + esc(upiId) + '</strong></div>';
    } catch (e) {
      qrHtml = '<div class="modal-error" style="display:block;margin:0">QR error: ' + esc(e.message) + '</div>';
    }
  }
  openModal({
    title: 'UPI Payment',
    submitLabel: 'Payment Received',
    bodyHtml:
      '<div style="text-align:center;display:flex;flex-direction:column;gap:10px">' +
        '<div style="font-size:0.85rem;color:var(--color-muted-fg)">Amount to Pay</div>' +
        '<div class="tnum" style="font-size:1.75rem;font-weight:700;color:var(--color-fg)">₹' + total.toFixed(2) + '</div>' +
        qrHtml +
      '</div>',
    onCancel: () => pushUpiDisplay('idle', 0),
    onSubmit: async () => {
      onModalCancelCb = null;
      closeModal();
      payments = [{ type: 'upi', amount: total }];
      await checkout();
      pushUpiDisplay('paid', total);
      setTimeout(() => pushUpiDisplay('idle', 0), 5000);
    }
  });
}

on('upiBtn', 'onclick', openUpiQrModal);
function openCreditModal() {
  if (!cart.length) return showToast('Cart is empty.', 'warn');
  if (!selectedCustomerId) return showToast('Please select a customer first for credit sales.', 'warn');
  const total = Number(cartGrandTotal().toFixed(2));
  const alreadyPaid = Number(payments.reduce((s, p) => s + Number(p.amount || 0), 0).toFixed(2));
  const remaining = Math.max(0, Number((total - alreadyPaid).toFixed(2)));
  let upfrontMethod = 'cash';

  openModal({
    title: 'Credit / Partial Payment',
    submitLabel: 'Complete Credit Sale',
    bodyHtml:
      '<div class="tot-row" style="padding:10px 12px;background:var(--color-bg);border-radius:6px;border:1px solid var(--color-border)">' +
        '<span>Remaining Bill</span><strong class="tnum" style="font-size:1.15rem">₹' + remaining.toFixed(2) + '</strong>' +
      '</div>' +
      '<div class="fld"><span class="fld-label" id="creditUpfrontLabel">Upfront Payment Method</span>' +
        '<div class="pill-group" id="credit-upfront-pills" role="group" aria-labelledby="creditUpfrontLabel">' +
          '<button type="button" class="pill-btn active" data-type="cash">Cash</button>' +
          '<button type="button" class="pill-btn" data-type="card">Card</button>' +
          '<button type="button" class="pill-btn" data-type="upi">UPI</button>' +
        '</div>' +
      '</div>' +
      '<div class="fld"><label for="creditUpfrontAmt">Paid Now (₹) — leave 0 for full credit</label><input id="creditUpfrontAmt" type="number" step="0.01" min="0" max="' + remaining.toFixed(2) + '" value="0"></div>' +
      '<div class="tot-row" style="padding:10px 12px;border-radius:6px;border:1px solid #FDE68A;background:var(--color-warning-bg);color:var(--color-warning-fg)">' +
        '<span>Added to Customer Credit</span><strong class="tnum" id="creditRemAmt" style="font-size:1.1rem">₹' + remaining.toFixed(2) + '</strong>' +
      '</div>',
    onRender: () => {
      const inp = $('creditUpfrontAmt');
      const remEl = $('creditRemAmt');
      function updateCreditRem() {
        const up = Math.max(0, parseFloat(inp.value) || 0);
        const cred = Math.max(0, remaining - up);
        remEl.textContent = '₹' + cred.toFixed(2);
      }
      inp.oninput = updateCreditRem;
      inp.select();
      document.querySelectorAll('#credit-upfront-pills .pill-btn').forEach(b => {
        b.onclick = () => {
          upfrontMethod = b.dataset.type;
          document.querySelectorAll('#credit-upfront-pills .pill-btn').forEach(x => x.classList.remove('active'));
          b.classList.add('active');
        };
      });
    },
    onSubmit: async () => {
      const up = parseFloat($('creditUpfrontAmt').value) || 0;
      if (up < 0 || up > remaining + 0.005) {
        return showModalError('Paid Now must be between ₹0.00 and ₹' + remaining.toFixed(2) + '.');
      }
      const cred = Number(Math.max(0, remaining - up).toFixed(2));
      if (up > 0) payments.push({ type: upfrontMethod, amount: Number(up.toFixed(2)) });
      if (cred > 0) payments.push({ type: 'credit', amount: cred });
      closeModal();
      await checkout();
    }
  });
}

on('creditBtn', 'onclick', openCreditModal);

on('discountBtn', 'onclick', applyDiscount);
on('splitBtn', 'onclick', addPaymentSplit);
on('clearBtn', 'onclick', clearPayments);
on('printReceiptBtn', 'onclick', () => printReceiptText(receiptEl.textContent || '', false));
on('closeReceiptBtn', 'onclick', () => { receiptWrapEl.style.display = 'none'; });

// ---------- Panels ----------
const addProductForm = $('add-product-form');
const editProductForm = $('edit-product-form');
const customerPanel = $('customer-panel');
const stockPanel = $('stock-panel');
const receiptsPanel = $('receipts-panel');
const pMsg = $('pMsg');
const customerList = $('customer-list');
const stockList = $('stock-list');
const receiptsList = $('receipts-list');
const cSearch = $('cSearch');
const sSearch = $('sSearch');
const rSearch = $('rSearch');
const rDate = $('rDate');
const cMsg = $('cMsg');
const sMsg = $('sMsg');
const rMsg = $('rMsg');
const eProductId = $('eProductId');
const eSku = $('eSku');
const eBarcode = $('eBarcode');
const eName = $('eName');
const eCategory = $('eCategory');
const eUnit = $('eUnit');
const ePurchasePrice = $('ePurchasePrice');
const eSalePrice = $('eSalePrice');
const eLowStock = $('eLowStock');
const eHsn = $('eHsn');
const eBin = $('eBin');
const eActive = $('eActive');
const eMsg = $('eMsg');

let returnToStockPanel = false;

function closeAllPanels() {
  returnToStockPanel = false;
  addProductForm.style.display = 'none';
  editProductForm.style.display = 'none';
  customerPanel.style.display = 'none';
  stockPanel.style.display = 'none';
  if (receiptsPanel) receiptsPanel.style.display = 'none';
}

function closeProductForm(formEl, msgEl) {
  formEl.style.display = 'none';
  msgEl.textContent = '';
  if (returnToStockPanel) {
    returnToStockPanel = false;
    stockPanel.style.display = 'block';
    loadStockPanel();
  }
}

on('addProductBtn', 'onclick', () => {
  const wasOpen = addProductForm.style.display === 'block';
  const wasStockOpen = stockPanel.style.display === 'block';
  closeAllPanels();
  if (!wasOpen) {
    returnToStockPanel = wasStockOpen;
    addProductForm.style.display = 'block';
    pMsg.textContent = '';
    setProductIconPreview('pIcon', 'pIconPreview', '');
    $('pName').focus();
  }
});
on('pCancelBtn', 'onclick', () => closeProductForm(addProductForm, pMsg));
on('pCancelTopBtn', 'onclick', () => closeProductForm(addProductForm, pMsg));
on('eCancelBtn', 'onclick', () => closeProductForm(editProductForm, eMsg));
on('eCancelTopBtn', 'onclick', () => closeProductForm(editProductForm, eMsg));
on('cCloseBtn', 'onclick', () => { customerPanel.style.display = 'none'; });
on('sCloseBtn', 'onclick', () => { stockPanel.style.display = 'none'; });
on('rCloseBtn', 'onclick', () => { if (receiptsPanel) receiptsPanel.style.display = 'none'; });

on('toggleReceiptsBtn', 'onclick', () => {
  const wasOpen = receiptsPanel.style.display === 'block';
  closeAllPanels();
  if (!wasOpen) {
    receiptsPanel.style.display = 'block';
    loadReceiptsPanel();
  }
});

let receiptTab = 'sales';
document.querySelectorAll('#receiptTabPills .pill-btn').forEach(btn => {
  btn.onclick = () => {
    receiptTab = btn.dataset.tab || 'sales';
    document.querySelectorAll('#receiptTabPills .pill-btn').forEach(b => b.classList.toggle('active', b === btn));
    loadReceiptsPanel();
  };
});

async function loadReceiptsPanel() {
  try {
    const params = new URLSearchParams();
    if (rSearch && rSearch.value.trim()) params.set('search', rSearch.value.trim());
    if (rDate && rDate.value) params.set('date', rDate.value);
    if (receiptTab === 'purchases') {
      const purchases = await api('/api/purchases?' + params.toString());
      if (!purchases || purchases.length === 0) {
        receiptsList.innerHTML = '<div class="cart-empty">No matching purchase receipts found.</div>';
        return;
      }
      receiptsList.innerHTML = purchases.map(p => {
        const dt = (p.created_at || '').slice(0, 16);
        const sup = p.supplier_name ? esc(p.supplier_name) : 'Direct Restock';
        return '<div class="list-row">' +
          '<div style="flex:1;min-width:0">' +
            '<div class="tnum" style="font-weight:700">' + esc(p.purchase_no) + '</div>' +
            '<div style="font-size:0.78rem;color:var(--color-muted-fg)">' + esc(dt) + ' · ' + sup + (p.supplier_invoice_no ? ' · #' + esc(p.supplier_invoice_no) : '') + '</div>' +
          '</div>' +
          '<div class="tnum" style="font-weight:700">₹' + Number(p.total_cost || 0).toFixed(2) + '</div>' +
          '<button type="button" class="btn secondary sm" onclick="viewPurchaseReceipt(' + p.id + ')">View</button>' +
        '</div>';
      }).join('');
      return;
    }
    const sales = await api('/api/sales?' + params.toString());
    if (!sales || sales.length === 0) {
      receiptsList.innerHTML = '<div class="cart-empty">No matching invoices found.</div>';
      return;
    }
    receiptsList.innerHTML = sales.map(s => {
      const dt = (s.created_at || '').slice(0, 16);
      const cust = s.customer_name ? esc(s.customer_name) : 'Walk-in';
      return '<div class="list-row">' +
        '<div style="flex:1;min-width:0">' +
          '<div class="tnum" style="font-weight:700">' + esc(s.invoice_no) + '</div>' +
          '<div style="font-size:0.78rem;color:var(--color-muted-fg)">' + esc(dt) + ' · ' + cust + ' · ' + esc((s.payment_type || '').toUpperCase()) + '</div>' +
        '</div>' +
        '<div class="tnum" style="font-weight:700">₹' + Number(s.total || 0).toFixed(2) + '</div>' +
        '<button type="button" class="btn secondary sm" onclick="viewReceipt(' + s.id + ')">View</button>' +
      '</div>';
    }).join('');
  } catch (e) {
    rMsg.textContent = 'Error loading receipts: ' + e.message;
    rMsg.style.color = '#DC2626';
  }
}

window.deletePurchaseReceipt = (purchaseId, purchaseNo) => {
  requestOwnerPin((pin) => {
    let forceDelete = false;
    openModal({
      title: 'Delete Purchase ' + (purchaseNo || ''),
      submitLabel: 'Delete Purchase',
      submitClass: 'danger',
      bodyHtml:
        '<p style="margin:0;font-size:0.9rem">Delete purchase receipt <strong>' + esc(purchaseNo || ('#' + purchaseId)) + '</strong>? This will subtract the restocked quantities back from inventory.</p>' +
        '<div id="purchase-del-warn" style="display:none;margin-top:10px;padding:8px 10px;border-radius:var(--radius-sm);background:#FEF3C7;border:1px solid #F59E0B;color:#92400E;font-size:0.84rem"></div>',
      onSubmit: async () => {
        try {
          const r = await fetch('/api/purchases/' + purchaseId, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pin, force: forceDelete }),
          });
          const data = await r.json().catch(() => ({}));
          if (r.status === 409 && data.requiresForce) {
            forceDelete = true;
            const warn = $('purchase-del-warn');
            if (warn) {
              warn.style.display = 'block';
              warn.textContent = '⚠ ' + (data.error || 'Some stock from this purchase was already sold.') + ' Click "Force Delete Anyway" to proceed.';
            }
            const submitBtn = document.querySelector('#modal-overlay button[data-submit], #modal-submit-btn');
            if (submitBtn) submitBtn.textContent = 'Force Delete Anyway';
            return;
          }
          if (!r.ok) {
            showModalError('Delete failed: ' + (data.error || r.status));
            return;
          }
          closeModal();
          loadReceiptsPanel();
          window.__products = await api('/api/products');
          renderProducts(window.__products);
          if (stockPanel && stockPanel.style.display === 'block') loadStockPanel();
          showToast('Purchase receipt deleted & stock reversed', 'info');
        } catch (e) {
          showModalError('Delete failed: ' + e.message);
        }
      }
    });
  });
};

window.viewPurchaseReceipt = async (purchaseId) => {
  try {
    const data = await api('/api/purchases/' + purchaseId);
    const p = data.purchase || {};
    openModal({
      title: 'Purchase ' + (p.purchase_no || ''),
      submitLabel: 'Print Receipt',
      extraFooterHtml:
        '<button type="button" class="btn danger sm" id="deletePurchaseModalBtn">' + ICON_TRASH + ' Delete</button>' +
        '<a href="/labels?purchase=' + encodeURIComponent(p.id) + '" class="btn secondary sm" style="margin-right:auto">' + ICON_BARCODE + ' Print Labels</a>',
      bodyHtml:
        '<div style="font-size:0.8rem;color:var(--color-muted-fg);display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px">' +
          '<span>Supplier: <strong>' + esc(p.supplier_name || 'Direct Restock') + '</strong></span>' +
          '<span class="tnum">' + esc((p.created_at || '').slice(0, 16)) + '</span>' +
        '</div>' +
        '<pre id="modal-receipt" class="receipt-panel" style="margin:0;border:1px solid var(--color-border);border-radius:var(--radius-sm)">' + esc(data.receipt || '') + '</pre>',
      onRender: () => {
        const delBtn = $('deletePurchaseModalBtn');
        if (delBtn) delBtn.onclick = () => window.deletePurchaseReceipt(p.id, p.purchase_no);
      },
      onCancel: () => document.body.classList.remove('printing-modal'),
      onSubmit: async () => {
        await printReceiptText(data.receipt || '', true);
      }
    });
  } catch (e) {
    showToast('Failed to load purchase receipt: ' + e.message, 'error');
  }
};

async function openPurchaseBillModal() {
  const products = window.__products && window.__products.length ? window.__products : await api('/api/products');
  const lines = [];
  openModal({
    title: 'New Purchase / Restock Bill',
    submitLabel: 'Save Purchase Receipt',
    bodyHtml:
      '<div class="form-grid">' +
        '<div class="fld"><label for="pbSupplier">Supplier Name</label><input id="pbSupplier" placeholder="e.g. Sri Murugan Traders"></div>' +
        '<div class="fld"><label for="pbRef">Supplier Bill #</label><input id="pbRef" placeholder="e.g. INV-4421"></div>' +
      '</div>' +
      '<div style="display:flex;gap:6px;align-items:flex-end;flex-wrap:wrap">' +
        '<div class="fld" style="flex:2;min-width:160px"><label for="pbProd">Product</label><select id="pbProd">' +
          products.map(p => '<option value="' + p.id + '" data-cost="' + Number(p.purchase_price || 0) + '" data-unit="' + esc(p.unit) + '" data-name="' + esc(p.name) + '">' + esc(p.name) + ' (' + esc(p.unit) + ')</option>').join('') +
        '</select></div>' +
        '<div class="fld" style="width:82px"><label for="pbQty">Qty</label><input id="pbQty" type="number" step="any" min="0.001" value="1"></div>' +
        '<div class="fld" style="width:96px"><label for="pbCost">Unit Cost ₹</label><input id="pbCost" type="number" step="0.01" min="0" value="' + Number((products[0] && products[0].purchase_price) || 0) + '"></div>' +
        '<button type="button" class="btn secondary sm" id="pbAddLineBtn" style="min-height:42px">+ Add</button>' +
      '</div>' +
      '<div id="pbLines" class="list-panel" style="max-height:170px"></div>' +
      '<div class="tot-row" style="padding:8px 10px;background:var(--color-bg);border:1px solid var(--color-border);border-radius:6px">' +
        '<span>Total Purchase Cost</span><strong class="tnum" id="pbTotalCost">₹0.00</strong>' +
      '</div>',
    onRender: () => {
      const dlg = $('modal-dialog');
      if (dlg) dlg.classList.add('wide');
      const prodSel = $('pbProd');
      const costInp = $('pbCost');
      const qtyInp = $('pbQty');
      const linesEl = $('pbLines');
      const totalEl = $('pbTotalCost');

      function syncDefaultCost() {
        const opt = prodSel.options[prodSel.selectedIndex];
        if (opt) costInp.value = opt.dataset.cost || '0';
      }
      prodSel.onchange = syncDefaultCost;

      function renderLines() {
        if (lines.length === 0) {
          linesEl.innerHTML = '<div class="cart-empty" style="padding:14px">Add products above to build the purchase bill.</div>';
          totalEl.textContent = '₹0.00';
          return;
        }
        let sum = 0;
        linesEl.innerHTML = lines.map((l, idx) => {
          const lt = l.quantity * l.unit_cost;
          sum += lt;
          return '<div class="list-row" style="padding:6px 10px">' +
            '<div style="flex:1;min-width:0"><strong>' + esc(l.name) + '</strong> <span class="tnum" style="font-size:0.8rem;color:var(--color-muted-fg)">' + l.quantity + ' ' + esc(l.unit) + ' × ₹' + l.unit_cost.toFixed(2) + '</span></div>' +
            '<span class="tnum" style="font-weight:700">₹' + lt.toFixed(2) + '</span>' +
            '<button type="button" class="btn icon-btn" data-idx="' + idx + '" aria-label="Remove">' + ICON_CLOSE + '</button>' +
          '</div>';
        }).join('');
        totalEl.textContent = '₹' + sum.toFixed(2);
        linesEl.querySelectorAll('button[data-idx]').forEach(b => {
          b.onclick = () => { lines.splice(Number(b.dataset.idx), 1); renderLines(); };
        });
      }

      $('pbAddLineBtn').onclick = () => {
        const opt = prodSel.options[prodSel.selectedIndex];
        if (!opt) return;
        const pid = Number(opt.value);
        const qty = parseFloat(qtyInp.value);
        const cost = parseFloat(costInp.value) || 0;
        if (isNaN(qty) || qty <= 0) return showModalError('Enter a positive quantity.');
        clearModalError();
        lines.push({ product_id: pid, name: opt.dataset.name || opt.textContent, unit: opt.dataset.unit || '', quantity: qty, unit_cost: cost });
        qtyInp.value = '1';
        renderLines();
      };
      renderLines();
    },
    onSubmit: async () => {
      if (lines.length === 0) return showModalError('Add at least one item to save the purchase bill.');
      try {
        const res = await api('/api/purchases', {
          method: 'POST',
          body: {
            supplier_name: $('pbSupplier').value.trim() || null,
            supplier_invoice_no: $('pbRef').value.trim() || null,
            items: lines.map(l => ({ product_id: l.product_id, quantity: l.quantity, unit_cost: l.unit_cost }))
          }
        });
        closeModal();
        loadStockPanel();
        window.__products = await api('/api/products');
        renderProducts(window.__products);
        showToast('Purchase saved: ' + res.purchase.purchase_no, 'success');
        window.viewPurchaseReceipt(res.purchase.id);
      } catch (e) {
        showModalError('Error: ' + e.message);
      }
    }
  });
}

on('newPurchaseBtn', 'onclick', openPurchaseBillModal);

window.deleteReceipt = (saleId, invoiceNo) => {
  requestOwnerPin((pin) => {
    openModal({
      title: 'Delete Receipt ' + (invoiceNo || ''),
      submitLabel: 'Delete Receipt',
      submitClass: 'danger',
      bodyHtml: '<p style="margin:0;font-size:0.9rem">Delete invoice <strong>' + esc(invoiceNo || ('#' + saleId)) + '</strong>? This will restore item stock and reverse any customer credit from this bill.</p>',
      onSubmit: async () => {
        try {
          await api('/api/sales/' + saleId, { method: 'DELETE', body: { pin } });
          closeModal();
          loadReceiptsPanel();
          window.__products = await api('/api/products');
          renderProducts(window.__products);
          await loadCustomers();
          if (customerPanel.style.display === 'block') loadCustomerPanel();
          showToast('Receipt deleted & stock restored', 'info');
        } catch (e) {
          showModalError('Delete failed: ' + e.message);
        }
      }
    });
  });
};

window.viewReceipt = async (saleId) => {
  try {
    const data = await api('/api/sales/' + saleId);
    const s = data.sale || {};
    openModal({
      title: 'Invoice ' + (s.invoice_no || ''),
      submitLabel: 'Print Receipt',
      extraFooterHtml: '<button type="button" class="btn danger sm" id="deleteReceiptModalBtn" style="margin-right:auto">' + ICON_TRASH + ' Delete</button>',
      bodyHtml:
        '<div style="font-size:0.8rem;color:var(--color-muted-fg);display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px">' +
          '<span>Customer: <strong>' + esc(s.customer_name || 'Walk-in') + '</strong></span>' +
          '<span class="tnum">' + esc((s.created_at || '').slice(0, 16)) + '</span>' +
        '</div>' +
        '<pre id="modal-receipt" class="receipt-panel" style="margin:0;border:1px solid var(--color-border);border-radius:var(--radius-sm)">' + esc(data.receipt || '') + '</pre>',
      onRender: () => {
        const delBtn = $('deleteReceiptModalBtn');
        if (delBtn) delBtn.onclick = () => window.deleteReceipt(s.id, s.invoice_no);
      },
      onCancel: () => document.body.classList.remove('printing-modal'),
      onSubmit: async () => {
        await printReceiptText(data.receipt || '', true);
      }
    });
  } catch (e) {
    showToast('Failed to load invoice: ' + e.message, 'error');
  }
};

on('rSearch', 'oninput', () => { clearTimeout(window.__rTimer); window.__rTimer = setTimeout(loadReceiptsPanel, 200); });
on('rDate', 'onchange', () => loadReceiptsPanel());
on('rRefresh', 'onclick', () => loadReceiptsPanel());

async function fillNextBarcode(inputEl) {
  try {
    const res = await api('/api/products/next-barcode');
    if (res && res.barcode && inputEl) inputEl.value = res.barcode;
  } catch (e) {
    showToast('Failed to generate barcode: ' + e.message, 'error');
  }
}
on('pGenBarcodeBtn', 'onclick', () => fillNextBarcode($('pBarcode')));
on('eGenBarcodeBtn', 'onclick', () => fillNextBarcode(eBarcode));

function readNonNegNum(el, label, required, msgEl) {
  const raw = (el.value || '').trim();
  if (!raw) {
    if (required) {
      msgEl.textContent = label + ' is required.';
      msgEl.style.color = '#DC2626';
      el.focus();
      return null;
    }
    return 0;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    msgEl.textContent = label + ' must be 0 or greater.';
    msgEl.style.color = '#DC2626';
    el.focus();
    return null;
  }
  return n;
}

function buildProductPayload(prefix, msgEl) {
  const nameEl = $(prefix + 'Name');
  const name = nameEl.value.trim();
  if (!name) {
    msgEl.textContent = 'Name is required.';
    msgEl.style.color = '#DC2626';
    nameEl.focus();
    return null;
  }
  const purchasePrice = readNonNegNum($(prefix + 'PurchasePrice'), 'Purchase price', false, msgEl);
  if (purchasePrice === null) return null;
  const salePrice = readNonNegNum($(prefix + 'SalePrice'), 'Sale price', true, msgEl);
  if (salePrice === null) return null;
  const lowStock = readNonNegNum($(prefix + 'LowStock'), 'Low stock threshold', false, msgEl);
  if (lowStock === null) return null;
  const barcodeEl = $(prefix + 'Barcode');
  const payload = {
    sku: $(prefix + 'Sku').value.trim() || null,
    barcode: barcodeEl ? (barcodeEl.value.trim() || null) : null,
    name,
    category: $(prefix + 'Category').value.trim() || null,
    unit: $(prefix + 'Unit').value,
    purchase_price: purchasePrice,
    sale_price: salePrice,
    low_stock_threshold: lowStock,
    hsn_code: $(prefix + 'Hsn').value.trim() || null,
    bin_location: $(prefix + 'Bin').value.trim() || null,
    icon: $(prefix + 'Icon').value || null
  };
  if (prefix === 'p') {
    const initStock = readNonNegNum($('pInitialStock'), 'Initial stock', false, msgEl);
    if (initStock === null) return null;
    payload.initial_stock = initStock;
  } else {
    payload.active = eActive.value === '1';
  }
  return payload;
}

addProductForm.onsubmit = async (e) => {
  e.preventDefault();
  const payload = buildProductPayload('p', pMsg);
  if (!payload) return;
  try {
    const row = await api('/api/products', { method: 'POST', body: payload });
    ['pSku', 'pBarcode', 'pName', 'pCategory', 'pPurchasePrice', 'pSalePrice', 'pHsn', 'pBin', 'pIcon'].forEach(id => $(id).value = '');
    $('pLowStock').value = '10';
    $('pInitialStock').value = '0';
    window.__products = await api('/api/products');
    renderProducts(window.__products);
    closeProductForm(addProductForm, pMsg);
    showToast('Product added: ' + row.name, 'success');
  } catch (err) {
    pMsg.textContent = 'Error: ' + (err.message || err);
    pMsg.style.color = '#DC2626';
  }
};

on('toggleCustomers', 'onclick', () => {
  const wasOpen = customerPanel.style.display === 'block';
  closeAllPanels();
  if (!wasOpen) {
    customerPanel.style.display = 'block';
    loadCustomerPanel();
  }
});

on('toggleStockBtn', 'onclick', () => {
  const wasOpen = stockPanel.style.display === 'block';
  closeAllPanels();
  if (!wasOpen) {
    stockPanel.style.display = 'block';
    loadStockPanel();
  }
});

async function loadCustomerPanel() {
  try {
    const customers = await api('/api/customers');
    const q = cSearch.value.toLowerCase();
    const filtered = customers.filter(c => c.name.toLowerCase().includes(q) || (c.phone || '').includes(q));
    if (filtered.length === 0) {
      customerList.innerHTML = '<div class="cart-empty">No customers found.</div>';
      return;
    }
    customerList.innerHTML = filtered.map(c => {
      const overLimit = c.credit_limit > 0 && c.credit_balance > c.credit_limit;
      return '<div class="list-row">' +
        '<div style="min-width:0;flex:1"><div style="font-weight:600">' + esc(c.name) + '</div><div style="font-size:0.78rem;color:var(--color-muted-fg)">' + esc(c.phone || 'No phone') + ' · GST: ' + esc(c.tax_id || '-') + '</div></div>' +
        '<div style="text-align:right"><div class="tnum" style="font-weight:700;color:' + (c.credit_balance > 0 ? '#D97706' : '#059669') + '">₹' + c.credit_balance.toFixed(2) + '</div><div class="tnum" style="font-size:0.75rem;color:var(--color-muted-fg)">Limit: ₹' + c.credit_limit.toFixed(2) + (overLimit ? ' (OVER)' : '') + '</div></div>' +
        '<button type="button" class="btn secondary action-menu-btn" title="Customer actions" aria-label="Customer actions for ' + esc(c.name) + '" data-id="' + c.id + '" data-name="' + esc(c.name) + '" data-balance="' + c.credit_balance + '" onclick="openCustomerActionsModal(this.dataset.id, this.dataset.name, this.dataset.balance)">' + ICON_MORE + '</button>' +
        '</div>';
    }).join('');
  } catch (e) {
    cMsg.textContent = 'Error loading customers: ' + e.message;
    cMsg.style.color = '#DC2626';
  }
}

window.openCustomerActionsModal = (customerId, name, balance) => {
  openModal({
    title: name || 'Customer Actions',
    submitLabel: 'Close',
    submitClass: 'secondary',
    bodyHtml:
      '<div style="font-size:0.85rem;color:var(--color-muted-fg)">Balance: <strong class="tnum" style="color:' + (Number(balance) > 0 ? '#D97706' : '#059669') + '">₹' + Number(balance || 0).toFixed(2) + '</strong></div>' +
      '<div style="display:flex;flex-direction:column;gap:8px">' +
        '<button type="button" class="btn primary" id="caPayBtn">' + ICON_TAG + ' Record Payment</button>' +
        '<button type="button" class="btn secondary" id="caEditBtn">' + ICON_EDIT + ' Edit Customer</button>' +
        '<button type="button" class="btn danger" id="caDeleteBtn">' + ICON_TRASH + ' Delete Customer</button>' +
      '</div>',
    onRender: () => {
      const cancelBtn = $('modal-cancel-btn');
      if (cancelBtn) cancelBtn.style.display = 'none';
      $('caPayBtn').onclick = () => { closeModal(); window.payCustomer(customerId, name, balance); };
      $('caEditBtn').onclick = () => { closeModal(); window.openEditCustomerModal(customerId); };
      $('caDeleteBtn').onclick = () => { closeModal(); window.deleteCustomer(customerId, name); };
    },
    onSubmit: async () => { closeModal(); }
  });
};

window.openEditCustomerModal = async (customerId) => {
  try {
    const customers = await api('/api/customers');
    const c = customers.find(x => Number(x.id) === Number(customerId));
    if (!c) return showToast('Customer not found', 'error');
    openModal({
      title: 'Edit Customer',
      submitLabel: 'Save Changes',
      bodyHtml:
        '<div class="fld"><label for="ecName">Name <span class="req">*</span></label><input id="ecName" value="' + esc(c.name || '') + '" required></div>' +
        '<div class="fld"><label for="ecPhone">Phone</label><input id="ecPhone" type="tel" value="' + esc(c.phone || '') + '"></div>' +
        '<div class="fld"><label for="ecAddress">Address</label><input id="ecAddress" value="' + esc(c.address || '') + '"></div>' +
        '<div class="form-grid">' +
          '<div class="fld"><label for="ecGst">GSTIN (optional)</label><input id="ecGst" value="' + esc(c.tax_id || '') + '"></div>' +
          '<div class="fld"><label for="ecLimit">Credit Limit (₹)</label><input id="ecLimit" type="number" step="0.01" value="' + Number(c.credit_limit || 0) + '"></div>' +
        '</div>',
      onSubmit: async () => {
        const name = $('ecName').value.trim();
        if (!name) return showModalError('Customer name is required.');
        try {
          await api('/api/customers/' + customerId, {
            method: 'PUT',
            body: {
              name,
              phone: $('ecPhone').value.trim() || null,
              address: $('ecAddress').value.trim() || null,
              tax_id: $('ecGst').value.trim() || null,
              credit_limit: parseFloat($('ecLimit').value) || 0
            }
          });
          closeModal();
          loadCustomerPanel();
          await loadCustomers();
          showToast('Customer updated: ' + name, 'success');
        } catch (e) {
          showModalError('Failed to update customer: ' + e.message);
        }
      }
    });
  } catch (e) {
    showToast('Error loading customer: ' + e.message, 'error');
  }
};

window.deleteCustomer = (customerId, name) => {
  openModal({
    title: 'Delete Customer',
    submitLabel: 'Delete',
    submitClass: 'danger',
    bodyHtml: '<p style="margin:0;font-size:0.9rem">Delete <strong>' + esc(name || 'Customer') + '</strong>? Customers with existing receipts or credit balance cannot be deleted.</p>',
    onSubmit: async () => {
      try {
        await api('/api/customers/' + customerId, { method: 'DELETE' });
        if (String(selectedCustomerId) === String(customerId)) selectedCustomerId = null;
        closeModal();
        loadCustomerPanel();
        loadCustomers();
        showToast('Customer deleted', 'info');
      } catch (e) {
        let msg = e.message;
        try { msg = JSON.parse(msg).error || msg; } catch {}
        showModalError(msg);
      }
    }
  });
};

window.payCustomer = (customerId, name, balance) => {
  openModal({
    title: 'Record Customer Payment',
    submitLabel: 'Record Payment',
    bodyHtml:
      '<div style="font-size:0.875rem;color:var(--color-muted-fg)">Customer: <strong>' + esc(name || '') + '</strong> (Due: <strong class="tnum">₹' + Number(balance || 0).toFixed(2) + '</strong>)</div>' +
      '<div class="fld"><label for="payCustAmt">Payment Amount (₹)</label><input id="payCustAmt" type="number" step="0.01" min="0.01" value="' + (balance > 0 ? Number(balance).toFixed(2) : '') + '" required></div>',
    onSubmit: async () => {
      const amt = parseFloat($('payCustAmt').value);
      if (isNaN(amt) || amt <= 0) return showModalError('Enter a valid positive amount.');
      try {
        await api('/api/customers/' + customerId + '/credit', { method: 'POST', body: { amount: amt, type: 'payment', note: 'Cash/card payment received' } });
        closeModal();
        loadCustomerPanel();
        loadCustomers();
        showToast('Payment of ₹' + amt.toFixed(2) + ' recorded', 'success');
      } catch (e) {
        showModalError('Error: ' + e.message);
      }
    }
  });
};

on('cSearch', 'oninput', () => loadCustomerPanel());
on('cRefresh', 'onclick', () => loadCustomerPanel());

// ---------- Stock Management Panel ----------
function closeActionMenus() {
  document.querySelectorAll('.row-actions.open').forEach(function(el) {
    el.classList.remove('open', 'drop-up');
    const trigger = el.querySelector('.action-menu-btn');
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  });
}

window.toggleActionMenu = (event, btn) => {
  event.stopPropagation();
  const wrap = btn.parentElement;
  const wasOpen = wrap.classList.contains('open');
  closeActionMenus();
  if (!wasOpen) {
    const rect = wrap.getBoundingClientRect();
    if (window.innerHeight - rect.bottom < 170) wrap.classList.add('drop-up');
    wrap.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
  }
};

window.menuAdjust = btn => { closeActionMenus(); window.adjustStock(btn); };
window.menuEdit = id => { closeActionMenus(); window.openEditProduct(id); };
window.menuLabels = id => { closeActionMenus(); window.location.href = '/labels?product=' + encodeURIComponent(id); };
window.menuDelete = btn => { closeActionMenus(); window.deleteProduct(parseInt(btn.dataset.id, 10), btn.dataset.name); };

document.addEventListener('click', e => {
  if (!e.target.closest || !e.target.closest('.row-actions')) closeActionMenus();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeActionMenus();
    if (modalBackdrop.style.display === 'flex') closeModal();
  }
});

async function loadStockPanel() {
  try {
    const showInactive = $('sShowInactive') && $('sShowInactive').checked;
    const products = await api('/api/products' + (showInactive ? '?include_inactive=1' : ''));
    const q = sSearch.value.toLowerCase();
    const filtered = products.filter(p => p.name.toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q));
    if (filtered.length === 0) {
      stockList.innerHTML = '<div class="cart-empty">No products found.</div>';
      return;
    }
    stockList.innerHTML = filtered.map(p => {
      const qty = Number(p.quantity || 0);
      const threshold = Number(p.low_stock_threshold || 0);
      const low = qty <= threshold;
      const inactiveBadge = p.active ? '' : '<span class="badge-inactive">Inactive</span>';
      return '<div class="list-row"' + (p.active ? '' : ' style="opacity:0.72"') + '>' +
        '<div style="flex:1;min-width:0"><div style="font-weight:600">' + esc(p.name) + inactiveBadge + '</div><div style="font-size:0.78rem;color:var(--color-muted-fg)">' + esc(p.sku || '-') + (p.barcode ? ' · <span class="tnum">' + esc(p.barcode) + '</span>' : '') + ' · ' + esc(p.unit) + ' · ' + esc(p.category || '-') + '</div></div>' +
        '<div style="text-align:right;flex:none"><div class="tnum" style="font-weight:700;color:' + (low ? '#D97706' : '#059669') + '">' + qty + ' ' + esc(p.unit) + (low ? ' (LOW)' : '') + '</div><div class="tnum" style="font-size:0.75rem;color:var(--color-muted-fg)">Min: ' + threshold + '</div></div>' +
        '<div class="row-actions">' +
          '<button type="button" class="btn secondary action-menu-btn" title="Product actions" aria-label="Product actions" aria-haspopup="true" aria-expanded="false" onclick="toggleActionMenu(event, this)">' + ICON_MORE + '</button>' +
          '<div class="action-menu" role="menu">' +
            '<button type="button" role="menuitem" data-action="adjust" data-id="' + p.id + '" data-name="' + esc(p.name) + '" data-unit="' + esc(p.unit) + '" onclick="menuAdjust(this)">' + ICON_SCALE + ' Adjust stock</button>' +
            '<button type="button" role="menuitem" data-action="edit" onclick="menuEdit(' + p.id + ')">' + ICON_EDIT + ' Edit product</button>' +
            '<button type="button" role="menuitem" data-action="labels" onclick="menuLabels(' + p.id + ')">' + ICON_BARCODE + ' Print labels</button>' +
            '<button type="button" role="menuitem" data-action="delete" data-id="' + p.id + '" data-name="' + esc(p.name) + '" onclick="menuDelete(this)">' + ICON_TRASH + ' Delete product</button>' +
          '</div>' +
        '</div>' +
        '</div>';
    }).join('');
  } catch (e) {
    sMsg.textContent = 'Error loading stock: ' + e.message;
    sMsg.style.color = '#DC2626';
  }
}

window.adjustStock = (button) => {
  const productId = parseInt(button.dataset.id, 10);
  const unit = button.dataset.unit;
  const pname = button.dataset.name || 'Product';
  openModal({
    title: 'Adjust Stock — ' + pname,
    submitLabel: 'Apply Adjustment',
    bodyHtml:
      '<div class="fld"><label for="adjQty">Quantity Change (+ in / − out) in ' + esc(unit) + '</label><input id="adjQty" type="number" step="0.001" placeholder="e.g. 25 or -5" required></div>' +
      '<div class="fld"><label for="adjReason">Reason</label><select id="adjReason"><option value="purchase">Purchase / Restock</option><option value="adjustment">Manual Adjustment</option><option value="return">Customer Return</option><option value="damage">Damage / Loss</option><option value="sale">Sale Correction</option></select></div>' +
      '<div class="fld"><label for="adjRef">Reference (optional)</label><input id="adjRef" placeholder="Invoice / PO #"></div>',
    onSubmit: async () => {
      const change = parseFloat($('adjQty').value);
      if (isNaN(change) || change === 0) return showModalError('Enter a non-zero quantity change.');
      try {
        const result = await api('/api/stock/adjust', {
          method: 'POST',
          body: { product_id: productId, change_qty: change, reason: $('adjReason').value, reference_id: $('adjRef').value.trim() || null }
        });
        closeModal();
        loadStockPanel();
        window.__products = await api('/api/products');
        renderProducts(window.__products);
        showToast('Stock updated: ' + result.name + ' → ' + result.quantity + ' ' + result.unit, 'success');
      } catch (e) {
        showModalError('Error: ' + e.message);
      }
    }
  });
};

window.openEditProduct = async (id) => {
  try {
    const products = await api('/api/products?include_inactive=1');
    const p = products.find(x => x.id === id);
    if (!p) { sMsg.textContent = 'Product not found'; sMsg.style.color = '#DC2626'; return; }
    eProductId.value = p.id;
    eSku.value = p.sku || '';
    if (eBarcode) eBarcode.value = p.barcode || '';
    eName.value = p.name;
    eCategory.value = p.category || '';
    const unitVal = p.unit || 'piece';
    if (!Array.from(eUnit.options).some(o => o.value === unitVal)) {
      const opt = document.createElement('option');
      opt.value = unitVal;
      opt.textContent = unitVal;
      eUnit.appendChild(opt);
    }
    eUnit.value = unitVal;
    ePurchasePrice.value = p.purchase_price ?? 0;
    eSalePrice.value = p.sale_price ?? 0;
    eLowStock.value = p.low_stock_threshold ?? 0;
    eHsn.value = p.hsn_code || '';
    eBin.value = p.bin_location || '';
    eActive.value = p.active ? '1' : '0';
    setProductIconPreview('eIcon', 'eIconPreview', p.icon || '');
    eMsg.textContent = '';
    const wasStockOpen = stockPanel.style.display === 'block';
    closeAllPanels();
    returnToStockPanel = wasStockOpen;
    editProductForm.style.display = 'block';
    eName.focus();
  } catch (e) {
    sMsg.textContent = 'Error: ' + e.message;
    sMsg.style.color = '#DC2626';
  }
};

window.deleteProduct = (id, name) => {
  openModal({
    title: 'Delete Product',
    submitLabel: 'Delete',
    submitClass: 'danger',
    bodyHtml: '<p style="margin:0;font-size:0.9rem">Delete <strong>' + esc(name) + '</strong>? Products with existing sales history cannot be deleted.</p>',
    onSubmit: async () => {
      try {
        const res = await api('/api/products/' + id, { method: 'DELETE' });
        if (res.success) {
          closeModal();
          loadStockPanel();
          window.__products = await api('/api/products');
          renderProducts(window.__products);
          showToast('Product deleted', 'info');
        } else {
          showModalError(res.error || 'Delete failed');
        }
      } catch (e) {
        showModalError('Error: ' + e.message);
      }
    }
  });
};

editProductForm.onsubmit = async (e) => {
  e.preventDefault();
  const id = parseInt(eProductId.value, 10);
  const payload = buildProductPayload('e', eMsg);
  if (!payload) return;
  try {
    const row = await api('/api/products/' + id, { method: 'PUT', body: payload });
    closeProductForm(editProductForm, eMsg);
    window.__products = await api('/api/products');
    renderProducts(window.__products);
    showToast('Product updated: ' + row.name, 'success');
  } catch (err) {
    eMsg.textContent = 'Error: ' + (err.message || err);
    eMsg.style.color = '#DC2626';
  }
};

on('sSearch', 'oninput', () => loadStockPanel());
on('sShowInactive', 'onchange', () => loadStockPanel());
on('sRefresh', 'onclick', () => loadStockPanel());

load().catch(console.error);
`;

// Product rows used by the POS grid and Stock Management panel.
// quantity comes from the stock table; LEFT JOIN keeps products that have
// no stock row yet visible with a zero quantity instead of undefined.
const PRODUCT_SELECT = `
  SELECT p.id, p.sku, p.barcode, p.name, p.category, p.unit_id, u.name AS unit,
         p.purchase_price, p.sale_price, p.low_stock_threshold,
         p.hsn_code, p.bin_location, p.icon, p.active,
         COALESCE(s.quantity, 0) AS quantity
  FROM products p
  JOIN units u ON p.unit_id = u.id
  LEFT JOIN stock s ON s.product_id = p.id
`;

function startServer(cfg: FastBillConfig) {
  const database = openDb();
  let upiDisplayState = {
    status: "idle" as "idle" | "paying" | "paid",
    shop_name: cfg.shop_name,
    upi_id: "",
    amount: 0,
    qr_svg: "",
    updated_at: Date.now(),
  };
  const server = createServer((req, res) => {
    try {
    const url = new URL(req.url || "", "http://localhost:" + PORT);
    const path = url.pathname;
    const method = req.method || "GET";

    if (path === "/healthz") {
      json(res, 200, { ok: true, service: "fastbill" });
      return;
    }
    if (path === "/" || path === "/pos") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(POS_HTML);
      return;
    }
    if (path === "/dashboard") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(DASHBOARD_HTML);
      return;
    }
    if (path === "/upi-qrcode") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(UPI_QRCODE_HTML);
      return;
    }
    if (path === "/labels") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(LABELS_HTML);
      return;
    }
    if (path === "/app.js") {
      res.writeHead(200, { "Content-Type": "application/javascript", "Cache-Control": "no-store" });
      res.end(APP_JS);
      return;
    }

    // API routes
    if (path === "/api/icons" && method === "GET") {
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=3600",
      });
      res.end(ITEM_ICONS_JSON);
      return;
    }
    if (path === "/api/qr" && method === "GET") {
      const text = url.searchParams.get("text") || "";
      if (!text) { json(res, 400, { error: "text query parameter required" }); return; }
      try {
        json(res, 200, { svg: generateQrSvg(text, 220) });
      } catch (e) {
        json(res, 400, { error: (e as Error).message });
      }
      return;
    }
    if (path === "/api/barcodes/svg" && method === "POST") {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const parsed = JSON.parse(body || "{}");
          const codes = Array.isArray(parsed.codes) ? parsed.codes : [];
          const svgs: Record<string, { svg: string; format: string; normalized: string }> = {};
          for (const raw of codes) {
            const key = String(raw || "").trim();
            if (!key || svgs[key]) continue;
            svgs[key] = generateBarcodeSvg(key);
          }
          json(res, 200, { svgs });
        } catch (e) {
          json(res, 400, { error: (e as Error).message });
        }
      });
      return;
    }
    if (path === "/api/upi-display" && method === "GET") {
      const upiRow = database.prepare("SELECT value FROM settings WHERE key = 'upi_id'").get() as any;
      json(res, 200, {
        ...upiDisplayState,
        shop_name: cfg.shop_name,
        upi_id: upiRow?.value || upiDisplayState.upi_id,
      });
      return;
    }
    if (path === "/api/upi-display" && method === "POST") {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { status, amount } = JSON.parse(body || "{}");
          const st = (status === "paying" || status === "paid") ? status : "idle";
          const amt = Number(amount) || 0;
          const upiId = ((database.prepare("SELECT value FROM settings WHERE key = 'upi_id'").get() as any)?.value || "").trim();
          let qrSvg = "";
          if (st === "paying" && amt > 0 && upiId) {
            const uri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(cfg.shop_name)}&am=${amt.toFixed(2)}&cu=INR`;
            qrSvg = generateQrSvg(uri, 280);
          }
          upiDisplayState = {
            status: st,
            shop_name: cfg.shop_name,
            upi_id: upiId,
            amount: amt,
            qr_svg: qrSvg,
            updated_at: Date.now(),
          };
          json(res, 200, upiDisplayState);
        } catch (e) {
          json(res, 400, { error: (e as Error).message });
        }
      });
      return;
    }
    if (path === "/api/backup" && method === "POST") {
      try {
        const result = createDbBackup(database);
        json(res, 200, result);
      } catch (e) {
        json(res, 500, { error: (e as Error).message });
      }
      return;
    }
    if (path === "/api/backup/download" && method === "GET") {
      try {
        const result = createDbBackup(database);
        const data = readFileSync(result.file);
        const fname = `fastbill-backup-${new Date().toISOString().slice(0, 10)}.sqlite`;
        res.writeHead(200, {
          "Content-Type": "application/x-sqlite3",
          "Content-Disposition": `attachment; filename="${fname}"`,
          "Content-Length": data.length,
        });
        res.end(data);
      } catch (e) {
        json(res, 500, { error: (e as Error).message });
      }
      return;
    }
    if (path === "/api/shop" && method === "GET") {
      const row = database.prepare("SELECT * FROM shop_profile WHERE id = 1").get() as any;
      const pinRow = database.prepare("SELECT value FROM settings WHERE key = 'owner_pin_hash'").get() as any;
      const upiRow = database.prepare("SELECT value FROM settings WHERE key = 'upi_id'").get() as any;
      json(res, 200, {
        ...(row || { name: cfg.shop_name, currency: cfg.currency }),
        shop_name: cfg.shop_name,
        receipt_width: getReceiptWidth(cfg),
        receipt_header: cfg.receipt_header,
        receipt_footer: cfg.receipt_footer,
        gst_enabled: cfg.gst_enabled,
        tax_rate_percent: cfg.tax_rate_percent,
        tax_name: cfg.tax_name,
        pin_configured: Boolean(pinRow?.value),
        upi_id: upiRow?.value || "",
      });
      return;
    }
    if (path === "/api/owner-pin/verify" && method === "POST") {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { pin } = JSON.parse(body || "{}");
          const pinRow = database.prepare("SELECT value FROM settings WHERE key = 'owner_pin_hash'").get() as any;
          if (!pinRow?.value) { json(res, 200, { valid: true, pin_configured: false }); return; }
          const hashed = createHash("sha256").update("fastbill-pin:" + String(pin || "")).digest("hex");
          if (hashed !== pinRow.value) { json(res, 403, { error: "Invalid Owner PIN" }); return; }
          json(res, 200, { valid: true, pin_configured: true });
        } catch (e) {
          json(res, 400, { error: (e as Error).message });
        }
      });
      return;
    }
    if (path === "/api/owner-pin/set" && method === "POST") {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { current_pin, new_pin } = JSON.parse(body || "{}");
          const next = String(new_pin || "").trim();
          if (next.length < 4 || next.length > 12) {
            json(res, 400, { error: "PIN must be 4 to 12 characters" });
            return;
          }
          const pinRow = database.prepare("SELECT value FROM settings WHERE key = 'owner_pin_hash'").get() as any;
          if (pinRow?.value) {
            const curHash = createHash("sha256").update("fastbill-pin:" + String(current_pin || "")).digest("hex");
            if (curHash !== pinRow.value) {
              json(res, 403, { error: "Current Owner PIN is incorrect" });
              return;
            }
          }
          const nextHash = createHash("sha256").update("fastbill-pin:" + next).digest("hex");
          database.prepare("INSERT INTO settings (key, value) VALUES ('owner_pin_hash', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(nextHash);
          json(res, 200, { success: true, pin_configured: true });
        } catch (e) {
          json(res, 400, { error: (e as Error).message });
        }
      });
      return;
    }
    if (path === "/api/shop" && method === "POST") {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { shop_name, receipt_header, receipt_footer, receipt_width, upi_id, pin } = JSON.parse(body || "{}");
          const pinRow = database.prepare("SELECT value FROM settings WHERE key = 'owner_pin_hash'").get() as any;
          if (pinRow?.value) {
            const hashed = createHash("sha256").update("fastbill-pin:" + String(pin || "")).digest("hex");
            if (hashed !== pinRow.value) {
              json(res, 403, { error: "Invalid Owner PIN" });
              return;
            }
          }
          const name = String(shop_name || "").trim();
          if (!name) {
            json(res, 400, { error: "shop_name is required" });
            return;
          }
          cfg.shop_name = name;
          if (receipt_header !== undefined) cfg.receipt_header = String(receipt_header).trim();
          if (receipt_footer !== undefined) cfg.receipt_footer = String(receipt_footer).trim();
          if (receipt_width !== undefined) {
            const rw = Math.round(Number(receipt_width));
            if (Number.isFinite(rw) && rw >= 24 && rw <= 80) cfg.receipt_width = rw;
          }
          saveConfig(cfg);
          database.prepare("UPDATE shop_profile SET name = ? WHERE id = 1").run(name);
          if (upi_id !== undefined) {
            database.prepare("INSERT INTO settings (key, value) VALUES ('upi_id', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(upi_id).trim());
          }
          const savedUpi = (database.prepare("SELECT value FROM settings WHERE key = 'upi_id'").get() as any)?.value || "";
          json(res, 200, {
            shop_name: cfg.shop_name,
            receipt_width: getReceiptWidth(cfg),
            receipt_header: cfg.receipt_header,
            receipt_footer: cfg.receipt_footer,
            upi_id: savedUpi,
          });
        } catch (e) {
          json(res, 400, { error: (e as Error).message });
        }
      });
      return;
    }
    if (path === "/api/printers" && method === "GET") {
      json(res, 200, { configured: cfg.printer_path, devices: listAvailablePrinters() });
      return;
    }
    if (path === "/api/printer" && method === "POST") {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { printer_path } = JSON.parse(body || "{}");
          const val = printer_path ? String(printer_path).trim() : null;
          cfg.printer_path = val === "none" ? null : val;
          saveConfig(cfg);
          json(res, 200, { printer_path: cfg.printer_path });
        } catch (e) {
          json(res, 400, { error: (e as Error).message });
        }
      });
      return;
    }
    if (path === "/api/print" && method === "POST") {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { text, device } = JSON.parse(body || "{}");
          const target = (device ? String(device).trim() : "") || cfg.printer_path || "";
          if (!target || target === "none") {
            json(res, 400, { error: "no thermal printer configured" });
            return;
          }
          if (!text) {
            json(res, 400, { error: "receipt text required" });
            return;
          }
          printEscPosReceipt(String(text), target);
          json(res, 200, { ok: true, target });
        } catch (e) {
          json(res, 500, { error: (e as Error).message });
        }
      });
      return;
    }
    if (path === "/api/config/gst" && method === "POST") {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { gst_enabled, tax_rate_percent } = JSON.parse(body || "{}");
          if (gst_enabled !== undefined) cfg.gst_enabled = Boolean(gst_enabled);
          if (tax_rate_percent !== undefined) {
            const rate = Number(tax_rate_percent);
            if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
              json(res, 400, { error: "tax_rate_percent must be between 0 and 100" });
              return;
            }
            cfg.tax_rate_percent = rate;
          }
          saveConfig(cfg);
          json(res, 200, {
            gst_enabled: cfg.gst_enabled,
            tax_rate_percent: cfg.tax_rate_percent,
            tax_name: cfg.tax_name,
          });
        } catch (e) {
          json(res, 400, { error: (e as Error).message });
        }
      });
      return;
    }
    if (path === "/api/products/next-barcode" && method === "GET") {
      json(res, 200, { barcode: nextUniqueBarcode(database) });
      return;
    }
    if (path === "/api/products/generate-barcodes" && method === "POST") {
      const missing = database.prepare("SELECT id FROM products WHERE barcode IS NULL OR TRIM(barcode) = '' ORDER BY id").all() as Array<{ id: number }>;
      const upd = database.prepare("UPDATE products SET barcode = ? WHERE id = ?");
      const tx = database.transaction(() => {
        for (const row of missing) {
          upd.run(nextUniqueBarcode(database, row.id), row.id);
        }
      });
      tx();
      json(res, 200, { updated: missing.length });
      return;
    }
    if (path === "/api/products" && method === "GET") {
      const search = (url.searchParams.get("search") || "").trim();
      const includeInactive = url.searchParams.get("include_inactive") === "1";
      const activeWhere = includeInactive ? "1 = 1" : "p.active = 1";
      let rows: any[];
      if (search) {
        const like = `%${search}%`;
        rows = database.prepare(
          PRODUCT_SELECT +
          ` WHERE ${activeWhere} AND (p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)` +
          " ORDER BY CASE WHEN LOWER(COALESCE(p.barcode, '')) = LOWER(?) OR LOWER(COALESCE(p.sku, '')) = LOWER(?) THEN 0 ELSE 1 END, p.name LIMIT 50"
        ).all(like, like, like, search, search);
      } else {
        rows = database.prepare(
          PRODUCT_SELECT + ` WHERE ${activeWhere} ORDER BY p.name LIMIT 200`
        ).all();
      }
      json(res, 200, rows);
      return;
    }
    if (path === "/api/products" && method === "POST") {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { sku, barcode, name, category, unit, purchase_price, sale_price, low_stock_threshold, hsn_code, bin_location, icon, initial_stock } = JSON.parse(body);
          if (!name) {
            json(res, 400, { error: "name required" });
            return;
          }
          const cleanSku = sku ? String(sku).trim() : null;
          const cleanBarcode = barcode === false ? null : (barcode && String(barcode).trim() ? String(barcode).trim() : nextUniqueBarcode(database));
          const unitRow = database.prepare("SELECT id FROM units WHERE name = ?").get(unit || "piece") as any;
          if (!unitRow) {
            json(res, 400, { error: "unknown unit: " + (unit || "piece") });
            return;
          }
          if (cleanSku && database.prepare("SELECT 1 FROM products WHERE sku = ?").get(cleanSku)) {
            json(res, 409, { error: "product with this SKU already exists" });
            return;
          }
          if (cleanBarcode && database.prepare("SELECT 1 FROM products WHERE barcode = ?").get(cleanBarcode)) {
            json(res, 409, { error: "product with this barcode already exists" });
            return;
          }
          const info = database.prepare(
            "INSERT INTO products (sku, barcode, name, category, unit_id, purchase_price, sale_price, low_stock_threshold, hsn_code, bin_location, icon, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)"
          ).run(cleanSku, cleanBarcode, name, category || null, unitRow.id, Number(purchase_price) || 0, Number(sale_price) || 0, Number(low_stock_threshold) || 0, hsn_code || null, bin_location || null, icon || null);
          const productId = info.lastInsertRowid as number;
          database.prepare("INSERT OR IGNORE INTO stock (product_id, quantity, updated_at) VALUES (?, ?, datetime('now'))")
            .run(productId, Number(initial_stock) || 0);
          const row = database.prepare(
            PRODUCT_SELECT + " WHERE p.id = ?"
          ).get(productId) as any;
          json(res, 201, row);
        } catch (e) {
          const msg = (e as Error).message || "failed to create product";
          json(res, msg.includes("UNIQUE") ? 409 : 500, { error: msg });
        }
      });
      return;
    }
    if (path === "/api/scale/weigh" && method === "GET") {
      if (!cfg.scale_port) {
        json(res, 400, { error: "scale not configured" });
        return;
      }
      testScalePort(cfg.scale_port, cfg.scale_baud)
        .then((w) => {
          const kg = Number(w) / cfg.scale_unit_multiplier;
          json(res, 200, { weight_raw: w, weight_kg: kg, unit: cfg.scale_unit_multiplier === 1000 ? "g" : "kg" });
        })
        .catch((e) => json(res, 500, { error: e.message }));
      return;
    }
    if (path === "/api/sales" && method === "GET") {
      const search = (url.searchParams.get("search") || "").trim();
      const date = (url.searchParams.get("date") || "").trim();
      const where: string[] = [];
      const params: any[] = [];
      if (date) {
        where.push("date(s.created_at) = ?");
        params.push(date);
      }
      if (search) {
        where.push("(s.invoice_no LIKE ? OR COALESCE(c.name, '') LIKE ? OR COALESCE(c.phone, '') LIKE ?)");
        params.push(`%${search}%`, `%${search}%`, `%${search}%`);
      }
      const sql = `
        SELECT s.id, s.invoice_no, s.customer_id, c.name AS customer_name,
               s.subtotal, s.tax_amount, s.discount_amount, s.total,
               s.payment_type, s.created_at
        FROM sales s
        LEFT JOIN customers c ON c.id = s.customer_id
        ${where.length ? "WHERE " + where.join(" AND ") : ""}
        ORDER BY s.id DESC
        LIMIT 100
      `;
      json(res, 200, database.prepare(sql).all(...params));
      return;
    }
    if (path.startsWith("/api/sales/") && method === "GET") {
      const id = path.split("/")[3];
      const sale = database.prepare(`
        SELECT s.*, c.name AS customer_name, c.phone AS customer_phone
        FROM sales s
        LEFT JOIN customers c ON c.id = s.customer_id
        WHERE s.id = ? OR s.invoice_no = ?
      `).get(id, id) as any;
      if (!sale) { json(res, 404, { error: "invoice not found" }); return; }
      const items = database.prepare(
        "SELECT id, product_id, sku, name, unit, quantity, weight, unit_price, line_total, tax_amount FROM sale_items WHERE sale_id = ? ORDER BY id"
      ).all(sale.id) as any[];
      const pmts = database.prepare(
        "SELECT id, type, amount, created_at FROM payments WHERE sale_id = ? ORDER BY id"
      ).all(sale.id) as any[];
      const pmtStr = pmts.length
        ? (pmts.length === 1 ? pmts[0].type : pmts.map((p: any) => p.type + ":" + Number(p.amount).toFixed(2)).join(" | "))
        : sale.payment_type;
      const receipt = generateReceipt(
        sale.invoice_no,
        cfg,
        items,
        Number(sale.subtotal || 0),
        Number(sale.tax_amount || 0),
        Number(sale.total || 0),
        pmtStr,
        Number(sale.discount_amount || 0),
        String(sale.created_at || "").slice(0, 16),
        Number(sale.amount_tendered || 0),
        Number(sale.change_due || 0),
        Number(sale.round_off || 0)
      );
      json(res, 200, { sale, items, payments: pmts, receipt });
      return;
    }
    if (path === "/api/sales" && method === "POST") {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { payments, items, customer_id, discount_type, discount_value, amount_tendered } = JSON.parse(body);
          if (!items || !items.length) {
            json(res, 400, { error: "empty cart" });
            return;
          }
          if (!payments || !payments.length) {
            json(res, 400, { error: "at least one payment required" });
            return;
          }
          const inv = "INV-" + Date.now().toString(36).toUpperCase();
          let subtotal = 0, tax = 0, total = 0;
          const lineItems = items.map((it: any) => {
            const lt = (it.quantity || 0) * (it.unit_price || 0);
            const t = cfg.gst_enabled ? lt * (cfg.tax_rate_percent / 100) : 0;
            subtotal += lt; tax += t; total += lt + t;
            return { ...it, line_total: lt, tax_amount: t };
          });
          // Apply discount
          let discount = 0;
          if (discount_type === 'percentage' && discount_value) {
            discount = total * (Number(discount_value) / 100);
          } else if (discount_type === 'fixed' && discount_value) {
            discount = Number(discount_value);
          }
          if (discount > total) discount = total;
          const rawTotal = Math.max(0, total - discount);
          total = Math.round(rawTotal);
          const roundOff = Number((total - rawTotal).toFixed(2));
          const totalPaid = payments.reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
          const tendered = Math.max(total, Number(amount_tendered || totalPaid || total));
          const change = Math.max(0, Number((tendered - total).toFixed(2)));
          const info = database.prepare("INSERT INTO sales (invoice_no, customer_id, subtotal, tax_amount, total, payment_type, amount_tendered, change_due, discount_type, discount_value, discount_amount, round_off) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
            .run(inv, customer_id || null, subtotal, tax, total, payments[0].type, tendered, change, discount_type || null, discount_value || null, discount, roundOff);
          const saleId = info.lastInsertRowid as number;
          const insItem = database.prepare("INSERT INTO sale_items (sale_id, product_id, sku, name, unit, quantity, weight, unit_price, line_total, tax_amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
          const insStock = database.prepare("UPDATE stock SET quantity = quantity - ?, updated_at = datetime('now') WHERE product_id = ?");
          const insMovement = database.prepare("INSERT INTO stock_movements (product_id, change_qty, reason, reference_id) VALUES (?, ?, ?, ?)");
          const insCredit = database.prepare("INSERT INTO customer_credit_ledger (customer_id, sale_id, amount, type, note) VALUES (?, ?, ?, ?, ?)");
          const insPayment = database.prepare("INSERT INTO payments (sale_id, type, amount) VALUES (?, ?, ?)");
          const tx = database.transaction(() => {
            lineItems.forEach((it: any) => {
              insItem.run(saleId, it.product_id || null, it.sku, it.name, it.unit, it.quantity, it.weight || null, it.unit_price, it.line_total, it.tax_amount);
              if (it.product_id) {
                insStock.run(it.quantity, it.product_id);
                insMovement.run(it.product_id, -(it.quantity), "sale", String(saleId));
              }
            });
            // Record each payment split
            payments.forEach((p: any) => {
              insPayment.run(saleId, p.type, Number(p.amount));
            });
            // Record credit ledger for credit portion
            const creditPayment = payments.find((p: any) => p.type === 'credit');
            if (creditPayment && customer_id) {
              const customer = database.prepare("SELECT credit_balance, credit_limit FROM customers WHERE id = ?").get(customer_id) as any;
              if (customer) {
                const newBalance = customer.credit_balance + Number(creditPayment.amount);
                database.prepare("UPDATE customers SET credit_balance = ? WHERE id = ?").run(newBalance, customer_id);
                insCredit.run(customer_id, saleId, Number(creditPayment.amount), 'charge', 'Credit sale ' + inv);
              }
            }
          });
          tx();
          const pmtSummary = payments.length === 1
            ? payments[0].type
            : payments.map((p: any) => p.type + ":" + Number(p.amount).toFixed(2)).join(" | ");
          const receipt = generateReceipt(inv, cfg, lineItems, subtotal, tax, total, pmtSummary, discount, undefined, tendered, change, roundOff);
          json(res, 200, { sale_id: saleId, invoice_no: inv, total, discount, round_off: roundOff, amount_tendered: tendered, change_due: change, receipt, payments });
        } catch (e) {
          json(res, 500, { error: (e as Error).message });
        }
      });
      return;
    }

    // ============ Customer Management ============
    if (path === "/api/import/csv" && method === "POST") {
      apiImportCsv(req, res, database);
      return;
    }
    if (path === "/api/customers" && method === "GET") {
      const rows = database.prepare(
        "SELECT id, name, phone, address, tax_id, credit_limit, credit_balance, active, created_at FROM customers WHERE active = 1 ORDER BY name"
      ).all() as any[];
      json(res, 200, rows);
      return;
    }
    if (path === "/api/customers" && method === "POST") {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { name, phone, address, tax_id, credit_limit } = JSON.parse(body);
          if (!name) {
            json(res, 400, { error: "name required" });
            return;
          }
          const info = database.prepare(
            "INSERT INTO customers (name, phone, address, tax_id, credit_limit) VALUES (?, ?, ?, ?, ?)"
          ).run(name, phone || null, address || null, tax_id || null, credit_limit || 0);
          const row = database.prepare("SELECT * FROM customers WHERE id = ?").get(info.lastInsertRowid) as any;
          json(res, 201, row);
        } catch (e) {
          json(res, 500, { error: (e as Error).message });
        }
      });
      return;
    }
    if (path.startsWith("/api/customers/") && method === "GET") {
      const id = path.split("/")[3];
      const row = database.prepare(
        "SELECT id, name, phone, address, tax_id, credit_limit, credit_balance, active, created_at FROM customers WHERE id = ?"
      ).get(id) as any;
      if (!row) { json(res, 404, { error: "customer not found" }); return; }
      // Recent sales for this customer
      const sales = database.prepare(
        "SELECT id, invoice_no, total, payment_type, created_at FROM sales WHERE customer_id = ? ORDER BY created_at DESC LIMIT 10"
      ).all(id) as any[];
      json(res, 200, { ...row, recent_sales: sales });
      return;
    }
    if (path.startsWith("/api/customers/") && path.endsWith("/credit") && method === "POST") {
      const id = path.split("/")[3];
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { amount, type, note } = JSON.parse(body);
          if (!amount || !type) {
            json(res, 400, { error: "amount and type required" });
            return;
          }
          const customer = database.prepare("SELECT * FROM customers WHERE id = ?").get(id) as any;
          if (!customer) { json(res, 404, { error: "customer not found" }); return; }
          let newBalance = customer.credit_balance;
          if (type === "charge") newBalance += Number(amount);
          else if (type === "payment") newBalance -= Number(amount);
          else if (type === "adjustment") newBalance = Number(amount);
          else { json(res, 400, { error: "invalid type" }); return; }
          const tx = database.transaction(() => {
            database.prepare("UPDATE customers SET credit_balance = ? WHERE id = ?").run(newBalance, id);
            database.prepare("INSERT INTO customer_credit_ledger (customer_id, amount, type, note) VALUES (?, ?, ?, ?)")
              .run(id, Number(amount), type, note || null);
          });
          tx();
          const row = database.prepare("SELECT id, name, credit_balance FROM customers WHERE id = ?").get(id) as any;
          json(res, 200, row);
        } catch (e) {
          json(res, 500, { error: (e as Error).message });
        }
      });
      return;
    }

    // ============ Reports ============
    if (path === "/api/reports/daily" && method === "GET") {
      const date = url.searchParams.get("date") || new Date().toISOString().slice(0, 10);
      const rows = database.prepare(
        "SELECT id, invoice_no, total, payment_type, created_at FROM sales WHERE date(created_at) = ? ORDER BY created_at"
      ).all(date) as any[];
      const summary = database.prepare(
        "SELECT COUNT(*) as count, COALESCE(SUM(total), 0) as total_sales FROM sales WHERE date(created_at) = ?"
      ).get(date) as any;
      json(res, 200, { date, sales: rows, summary });
      return;
    }
    if (path === "/api/reports/low-stock" && method === "GET") {
      const rows = database.prepare(
        "SELECT p.id, p.sku, p.barcode, p.name, u.name AS unit, s.quantity, p.low_stock_threshold FROM products p JOIN stock s ON p.id = s.product_id JOIN units u ON p.unit_id = u.id WHERE p.active = 1 AND s.quantity <= p.low_stock_threshold ORDER BY p.name"
      ).all() as any[];
      json(res, 200, rows);
      return;
    }
    if (path === "/api/reports/sales-summary" && method === "GET") {
      const from = url.searchParams.get("from") || "2000-01-01";
      const to = url.searchParams.get("to") || "2099-12-31";
      const rows = database.prepare(
        "SELECT date(created_at) as sale_date, COUNT(*) as count, COALESCE(SUM(total), 0) as total_sales FROM sales WHERE date(created_at) BETWEEN ? AND ? GROUP BY date(created_at) ORDER BY sale_date"
      ).all(from, to) as any[];
      json(res, 200, rows);
      return;
    }

    // ============ Stock Adjustment ============
    if (path === "/api/stock/adjust" && method === "POST") {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { product_id, change_qty, reason, reference_id } = JSON.parse(body);
          if (!product_id || !change_qty || !reason) {
            json(res, 400, { error: "product_id, change_qty, and reason required" });
            return;
          }
          const product = database.prepare("SELECT * FROM products WHERE id = ?").get(product_id) as any;
          if (!product) { json(res, 404, { error: "product not found" }); return; }
          const stock = database.prepare("SELECT * FROM stock WHERE product_id = ?").get(product_id) as any;
          if (!stock) {
            database.prepare("INSERT INTO stock (product_id, quantity, updated_at) VALUES (?, 0, datetime('now'))").run(product_id);
          }
          const tx = database.transaction(() => {
            database.prepare("UPDATE stock SET quantity = quantity + ?, updated_at = datetime('now') WHERE product_id = ?")
              .run(Number(change_qty), product_id);
            database.prepare("INSERT INTO stock_movements (product_id, change_qty, reason, reference_id) VALUES (?, ?, ?, ?)")
              .run(product_id, Number(change_qty), reason, reference_id || null);
          });
          tx();
          const updated = database.prepare("SELECT p.name, u.name AS unit, s.quantity FROM stock s JOIN products p ON s.product_id = p.id JOIN units u ON p.unit_id = u.id WHERE p.id = ?").get(product_id) as any;
          json(res, 200, { ...updated, change_qty: Number(change_qty), reason });
        } catch (e) {
          json(res, 500, { error: (e as Error).message });
        }
      });
      return;
    }

    // ============ Update Product ============
    if (path.startsWith("/api/products/") && method === "PUT") {
      const id = path.split("/")[3];
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { sku, barcode, name, category, unit, purchase_price, sale_price, low_stock_threshold, hsn_code, bin_location, icon, active } = JSON.parse(body);
          const updates: string[] = [];
          const vals: any[] = [];
          if (sku !== undefined) { updates.push("sku = ?"); vals.push(sku ? String(sku).trim() : null); }
          if (barcode !== undefined) { updates.push("barcode = ?"); vals.push(barcode ? String(barcode).trim() : null); }
          if (name !== undefined) {
            const cleanName = String(name).trim();
            if (!cleanName) { json(res, 400, { error: "name required" }); return; }
            updates.push("name = ?");
            vals.push(cleanName);
          }
          if (category !== undefined) { updates.push("category = ?"); vals.push(category); }
          if (unit !== undefined) {
            const u = database.prepare("SELECT id FROM units WHERE name = ?").get(unit) as any;
            if (!u) { json(res, 400, { error: "unknown unit: " + unit }); return; }
            updates.push("unit_id = ?");
            vals.push(u.id);
          }
          for (const [col, val] of [
            ["purchase_price", purchase_price],
            ["sale_price", sale_price],
            ["low_stock_threshold", low_stock_threshold],
          ] as const) {
            if (val !== undefined) {
              const n = Number(val);
              if (!Number.isFinite(n) || n < 0) { json(res, 400, { error: `${col} must be a non-negative number` }); return; }
              updates.push(`${col} = ?`);
              vals.push(n);
            }
          }
          if (hsn_code !== undefined) { updates.push("hsn_code = ?"); vals.push(hsn_code); }
          if (bin_location !== undefined) { updates.push("bin_location = ?"); vals.push(bin_location); }
          if (icon !== undefined) { updates.push("icon = ?"); vals.push(icon || null); }
          if (active !== undefined) { updates.push("active = ?"); vals.push(active ? 1 : 0); }
          if (updates.length === 0) { json(res, 400, { error: "no fields to update" }); return; }
          vals.push(id);
          database.prepare("UPDATE products SET " + updates.join(", ") + " WHERE id = ?").run(...vals);
          const row = database.prepare(
            PRODUCT_SELECT + " WHERE p.id = ?"
          ).get(id) as any;
          json(res, 200, row);
        } catch (e) {
          const msg = (e as Error).message || "failed to update product";
          json(res, msg.includes("UNIQUE") ? 409 : 500, { error: msg });
        }
      });
      return;
    }

    // ============ Delete Product ============
    if (path.startsWith("/api/products/") && method === "DELETE") {
      const id = path.split("/")[3];
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          // Check if product has sales before deleting
          const sales = database.prepare("SELECT COUNT(*) as cnt FROM sale_items WHERE product_id = ?").get(id) as any;
          if (sales.cnt > 0) {
            json(res, 400, { error: "Cannot delete product with existing sales. Set active = false instead." });
            return;
          }
          const stock = database.prepare("DELETE FROM stock WHERE product_id = ?").run(id);
          const result = database.prepare("DELETE FROM products WHERE id = ?").run(id);
          if (result.changes === 0) {
            json(res, 404, { error: "Product not found" });
            return;
          }
          json(res, 200, { success: true, message: "Product deleted" });
        } catch (e) {
          json(res, 500, { error: (e as Error).message });
        }
      });
      return;
    }

    // ============ Update Customer ============
    if (path.startsWith("/api/customers/") && method === "PUT") {
      const id = path.split("/")[3];
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { name, phone, address, tax_id, credit_limit } = JSON.parse(body);
          const updates: string[] = [];
          const vals: any[] = [];
          if (name !== undefined) { updates.push("name = ?"); vals.push(name); }
          if (phone !== undefined) { updates.push("phone = ?"); vals.push(phone); }
          if (address !== undefined) { updates.push("address = ?"); vals.push(address); }
          if (tax_id !== undefined) { updates.push("tax_id = ?"); vals.push(tax_id); }
          if (credit_limit !== undefined) { updates.push("credit_limit = ?"); vals.push(Number(credit_limit)); }
          if (updates.length === 0) { json(res, 400, { error: "no fields to update" }); return; }
          vals.push(id);
          database.prepare("UPDATE customers SET " + updates.join(", ") + " WHERE id = ?").run(...vals);
          const row = database.prepare("SELECT id, name, phone, address, tax_id, credit_limit, credit_balance FROM customers WHERE id = ?").get(id) as any;
          json(res, 200, row);
        } catch (e) {
          json(res, 500, { error: (e as Error).message });
        }
      });
      return;
    }

    // ============ Delete Sale / Receipt (Owner PIN protected) ============
    if (path.startsWith("/api/sales/") && method === "DELETE") {
      const id = path.split("/")[3];
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { pin } = JSON.parse(body || "{}");
          const pinRow = database.prepare("SELECT value FROM settings WHERE key = 'owner_pin_hash'").get() as any;
          if (pinRow?.value) {
            const hashed = createHash("sha256").update("fastbill-pin:" + String(pin || "")).digest("hex");
            if (hashed !== pinRow.value) {
              json(res, 403, { error: "Invalid Owner PIN" });
              return;
            }
          }
          const sale = database.prepare("SELECT * FROM sales WHERE id = ?").get(id) as any;
          if (!sale) { json(res, 404, { error: "Invoice not found" }); return; }
          const items = database.prepare("SELECT product_id, quantity FROM sale_items WHERE sale_id = ?").all(sale.id) as any[];
          const pmts = database.prepare("SELECT type, amount FROM payments WHERE sale_id = ?").all(sale.id) as any[];
          const tx = database.transaction(() => {
            for (const it of items) {
              if (it.product_id) {
                database.prepare("UPDATE stock SET quantity = quantity + ?, updated_at = datetime('now') WHERE product_id = ?")
                  .run(Number(it.quantity), it.product_id);
                database.prepare("INSERT INTO stock_movements (product_id, change_qty, reason, reference_id) VALUES (?, ?, 'void', ?)")
                  .run(it.product_id, Number(it.quantity), String(sale.id));
              }
            }
            if (sale.customer_id) {
              const creditPaid = pmts.filter((p: any) => p.type === "credit").reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
              if (creditPaid > 0) {
                database.prepare("UPDATE customers SET credit_balance = credit_balance - ? WHERE id = ?")
                  .run(creditPaid, sale.customer_id);
              }
              database.prepare("DELETE FROM customer_credit_ledger WHERE sale_id = ?").run(sale.id);
            }
            database.prepare("DELETE FROM payments WHERE sale_id = ?").run(sale.id);
            database.prepare("DELETE FROM sales WHERE id = ?").run(sale.id);
          });
          tx();
          json(res, 200, { success: true, message: "Receipt deleted" });
        } catch (e) {
          json(res, 500, { error: (e as Error).message });
        }
      });
      return;
    }

    // ============ Delete Customer (only if no linked receipts) ============
    if (path.startsWith("/api/customers/") && method === "DELETE") {
      const id = path.split("/")[3];
      try {
        const customer = database.prepare("SELECT id, name, credit_balance FROM customers WHERE id = ?").get(id) as any;
        if (!customer) { json(res, 404, { error: "Customer not found" }); return; }
        const salesRow = database.prepare("SELECT COUNT(*) as cnt FROM sales WHERE customer_id = ?").get(id) as any;
        if (salesRow.cnt > 0) {
          json(res, 400, { error: "Cannot delete customer with existing receipts (" + salesRow.cnt + ")." });
          return;
        }
        if (Math.abs(Number(customer.credit_balance || 0)) > 0.005) {
          json(res, 400, { error: "Clear customer credit balance before deleting." });
          return;
        }
        const tx = database.transaction(() => {
          database.prepare("DELETE FROM customer_credit_ledger WHERE customer_id = ?").run(id);
          database.prepare("DELETE FROM customers WHERE id = ?").run(id);
        });
        tx();
        json(res, 200, { success: true, message: "Customer deleted" });
      } catch (e) {
        json(res, 500, { error: (e as Error).message });
      }
      return;
    }

    // ============ Purchase / Restock Receipts ============
    if (path === "/api/purchases" && method === "GET") {
      const search = (url.searchParams.get("search") || "").trim();
      const date = (url.searchParams.get("date") || "").trim();
      const where: string[] = [];
      const params: any[] = [];
      if (date) {
        where.push("date(created_at) = ?");
        params.push(date);
      }
      if (search) {
        where.push("(purchase_no LIKE ? OR COALESCE(supplier_name, '') LIKE ? OR COALESCE(supplier_invoice_no, '') LIKE ?)");
        params.push(`%${search}%`, `%${search}%`, `%${search}%`);
      }
      const sql = `
        SELECT id, purchase_no, supplier_name, supplier_invoice_no, total_cost, notes, created_at
        FROM purchases
        ${where.length ? "WHERE " + where.join(" AND ") : ""}
        ORDER BY id DESC
        LIMIT 100
      `;
      json(res, 200, database.prepare(sql).all(...params));
      return;
    }
    if (path.startsWith("/api/purchases/") && method === "GET") {
      const id = path.split("/")[3];
      const purchase = database.prepare("SELECT * FROM purchases WHERE id = ? OR purchase_no = ?").get(id, id) as any;
      if (!purchase) { json(res, 404, { error: "Purchase receipt not found" }); return; }
      const items = database.prepare("SELECT * FROM purchase_items WHERE purchase_id = ? ORDER BY id").all(purchase.id) as any[];
      const receipt = generatePurchaseReceipt(purchase, items, cfg);
      json(res, 200, { purchase, items, receipt });
      return;
    }
    if (path === "/api/purchases" && method === "POST") {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { supplier_name, supplier_invoice_no, notes, items } = JSON.parse(body || "{}");
          if (!items || !Array.isArray(items) || items.length === 0) {
            json(res, 400, { error: "at least one item required" });
            return;
          }
          const purchaseNo = "PUR-" + Date.now().toString(36).toUpperCase();
          const lineItems: any[] = [];
          let totalCost = 0;
          for (const it of items) {
            const pid = Number(it.product_id);
            const qty = Number(it.quantity);
            if (!pid || isNaN(qty) || qty <= 0) {
              json(res, 400, { error: "valid product_id and positive quantity required" });
              return;
            }
            const prod = database.prepare(
              "SELECT p.id, p.sku, p.name, p.purchase_price, u.name AS unit FROM products p JOIN units u ON p.unit_id = u.id WHERE p.id = ?"
            ).get(pid) as any;
            if (!prod) { json(res, 404, { error: "product not found: " + pid }); return; }
            const cost = it.unit_cost !== undefined && it.unit_cost !== "" ? Number(it.unit_cost) : Number(prod.purchase_price || 0);
            const lt = Number((qty * cost).toFixed(2));
            totalCost += lt;
            lineItems.push({
              product_id: prod.id,
              sku: prod.sku,
              name: prod.name,
              unit: prod.unit,
              quantity: qty,
              unit_cost: cost,
              line_total: lt,
            });
          }
          let purchaseId = 0;
          const tx = database.transaction(() => {
            const info = database.prepare(
              "INSERT INTO purchases (purchase_no, supplier_name, supplier_invoice_no, total_cost, notes) VALUES (?, ?, ?, ?, ?)"
            ).run(purchaseNo, supplier_name || null, supplier_invoice_no || null, totalCost, notes || null);
            purchaseId = info.lastInsertRowid as number;
            const insItem = database.prepare(
              "INSERT INTO purchase_items (purchase_id, product_id, sku, name, unit, quantity, unit_cost, line_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
            );
            const insStock = database.prepare("INSERT OR IGNORE INTO stock (product_id, quantity, updated_at) VALUES (?, 0, datetime('now'))");
            const updStock = database.prepare("UPDATE stock SET quantity = quantity + ?, updated_at = datetime('now') WHERE product_id = ?");
            const updPrice = database.prepare("UPDATE products SET purchase_price = ? WHERE id = ?");
            const insMove = database.prepare("INSERT INTO stock_movements (product_id, change_qty, reason, reference_id) VALUES (?, ?, 'purchase', ?)");
            for (const li of lineItems) {
              insItem.run(purchaseId, li.product_id, li.sku, li.name, li.unit, li.quantity, li.unit_cost, li.line_total);
              insStock.run(li.product_id);
              updStock.run(li.quantity, li.product_id);
              if (li.unit_cost > 0) updPrice.run(li.unit_cost, li.product_id);
              insMove.run(li.product_id, li.quantity, purchaseNo);
            }
          });
          tx();
          const purchase = database.prepare("SELECT * FROM purchases WHERE id = ?").get(purchaseId) as any;
          const receipt = generatePurchaseReceipt(purchase, lineItems, cfg);
          json(res, 201, { purchase, items: lineItems, receipt });
        } catch (e) {
          json(res, 500, { error: (e as Error).message });
        }
      });
      return;
    }
    if (path.startsWith("/api/purchases/") && method === "DELETE") {
      const id = path.split("/")[3];
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        try {
          const { pin, force } = JSON.parse(body || "{}");
          const pinRow = database.prepare("SELECT value FROM settings WHERE key = 'owner_pin_hash'").get() as any;
          if (pinRow?.value) {
            const hashed = createHash("sha256").update("fastbill-pin:" + String(pin || "")).digest("hex");
            if (hashed !== pinRow.value) {
              json(res, 403, { error: "Invalid Owner PIN" });
              return;
            }
          }
          const purchase = database.prepare("SELECT * FROM purchases WHERE id = ? OR purchase_no = ?").get(id, id) as any;
          if (!purchase) { json(res, 404, { error: "Purchase receipt not found" }); return; }
          const items = database.prepare("SELECT product_id, name, quantity FROM purchase_items WHERE purchase_id = ?").all(purchase.id) as any[];
          if (!force) {
            const shortList: string[] = [];
            for (const it of items) {
              if (!it.product_id) continue;
              const st = database.prepare("SELECT quantity FROM stock WHERE product_id = ?").get(it.product_id) as any;
              const cur = Number(st?.quantity || 0);
              const qty = Number(it.quantity || 0);
              if (cur - qty < 0) {
                shortList.push(`${it.name} (have ${cur}, purchase ${qty})`);
              }
            }
            if (shortList.length > 0) {
              json(res, 409, {
                requiresForce: true,
                error: "Stock already sold for: " + shortList.join(", "),
              });
              return;
            }
          }
          const tx = database.transaction(() => {
            for (const it of items) {
              if (it.product_id) {
                database.prepare("UPDATE stock SET quantity = MAX(0, quantity - ?), updated_at = datetime('now') WHERE product_id = ?")
                  .run(Number(it.quantity), it.product_id);
                database.prepare("INSERT INTO stock_movements (product_id, change_qty, reason, reference_id) VALUES (?, ?, 'purchase_delete', ?)")
                  .run(it.product_id, -Number(it.quantity), purchase.purchase_no);
              }
            }
            database.prepare("DELETE FROM purchase_items WHERE purchase_id = ?").run(purchase.id);
            database.prepare("DELETE FROM purchases WHERE id = ?").run(purchase.id);
          });
          tx();
          json(res, 200, { success: true, message: "Purchase receipt deleted" });
        } catch (e) {
          json(res, 500, { error: (e as Error).message });
        }
      });
      return;
    }

    json(res, 404, { error: "not found" });
    } catch (e) {
      if (!res.headersSent) json(res, 500, { error: (e as Error).message });
      else res.end();
    }
  });

  server.listen(PORT, () => {
    console.log(`FastBill POS API listening on http://127.0.0.1:${PORT}`);
  });
  return server;
}

function getReceiptWidth(cfg: FastBillConfig): number {
  const w = Math.round(Number(cfg.receipt_width));
  if (!Number.isFinite(w) || w < 24) return 48;
  return Math.min(80, w);
}

function receiptPad(s: string, len: number): string {
  return (s + " ".repeat(len)).slice(0, len);
}

function receiptPadRight(s: string, len: number): string {
  return s.length >= len ? s.slice(0, len) : " ".repeat(len - s.length) + s;
}

function receiptRule(ch: string, width: number): string {
  return (ch + " ").repeat(Math.floor(width / 2)).padEnd(width, " ");
}

const UNIT_SHORT: Record<string, string> = {
  piece: "pcs",
  gram: "g",
  liter: "l",
  meter: "m",
  packet: "pkt",
};

function formatQtyWithUnit(qty: unknown, unit: unknown, maxLen: number): string {
  const q = String(qty ?? "");
  const raw = String(unit || "").trim().toLowerCase();
  const u = UNIT_SHORT[raw] || raw;
  if (!u) return q;
  const spaced = `${q} ${u}`;
  return spaced.length <= maxLen ? spaced : `${q}${u}`;
}

function generatePurchaseReceipt(purchase: any, items: any[], cfg: FastBillConfig): string {
  const W = getReceiptWidth(cfg);
  const costW = W >= 42 ? 10 : 9;
  const qtyW = W >= 42 ? 10 : 8;
  const itemW = W - qtyW - costW;
  const rule = receiptRule("-", W);
  const lines: string[] = [];
  lines.push(receiptPad(cfg.shop_name, W));
  lines.push(receiptPad("PURCHASE / RESTOCK RECEIPT", W));
  lines.push(rule);
  if (purchase.supplier_name) lines.push(receiptPad("Supplier: " + purchase.supplier_name, W));
  if (purchase.supplier_invoice_no) lines.push(receiptPad("Ref/Bill: " + purchase.supplier_invoice_no, W));
  lines.push(receiptPad("No: " + purchase.purchase_no, W));
  lines.push(receiptPad(String(purchase.created_at || new Date().toISOString()).slice(0, 16), W));
  lines.push(rule);
  lines.push(receiptPad("Item", itemW) + receiptPadRight("Qty", qtyW - 1) + " " + receiptPadRight("Cost", costW));
  lines.push(rule);
  for (const it of items) {
    lines.push(
      receiptPad(String(it.name || "").slice(0, itemW - 1), itemW) +
      receiptPadRight(formatQtyWithUnit(it.quantity, it.unit, qtyW - 1), qtyW - 1) + " " +
      receiptPadRight(Number(it.line_total || 0).toFixed(2), costW)
    );
  }
  lines.push(rule);
  lines.push(receiptPad("Total Cost", W - costW) + receiptPadRight(Number(purchase.total_cost || 0).toFixed(2), costW));
  if (purchase.notes) lines.push(receiptPad("Note: " + purchase.notes, W));
  lines.push(rule);
  return lines.join("\n");
}

function generateReceipt(inv: string, cfg: FastBillConfig, items: any[], subtotal: number, tax: number, total: number, paymentTypes: string, discount: number, dateStr?: string, tendered?: number, changeDue?: number, roundOff?: number): string {
  const W = getReceiptWidth(cfg);
  const amtW = W >= 42 ? 10 : 8;
  const qtyW = W >= 42 ? 10 : 8;
  const itemW = W - qtyW - amtW;
  const rule = receiptRule("-", W);
  const lines: string[] = [];
  lines.push(receiptPad(cfg.shop_name, W));
  if (cfg.receipt_header) {
    for (const hLine of cfg.receipt_header.split(/\r?\n|\|/)) {
      const trimmed = hLine.trim();
      if (trimmed) lines.push(receiptPad(trimmed, W));
    }
  }
  lines.push(rule);
  lines.push(receiptPad("Item", itemW) + receiptPadRight("Qty", qtyW - 1) + " " + receiptPadRight("Amt", amtW));
  lines.push(rule);
  for (const it of items) {
    lines.push(
      receiptPad(String(it.name || "").slice(0, itemW - 1), itemW) +
      receiptPadRight(formatQtyWithUnit(it.quantity, it.unit, qtyW - 1), qtyW - 1) + " " +
      receiptPadRight(Number(it.line_total || 0).toFixed(2), amtW)
    );
    if (it.weight) lines.push(receiptPad("  weight: " + Number(it.weight).toFixed(3), W));
  }
  lines.push(rule);
  if (tax > 0 || discount > 0 || (roundOff && Math.abs(roundOff) > 0.004)) {
    lines.push(receiptPad("Subtotal", W - amtW) + receiptPadRight(subtotal.toFixed(2), amtW));
  }
  if (tax > 0) {
    const rate = subtotal > 0 ? Number(((tax / subtotal) * 100).toFixed(2)) : cfg.tax_rate_percent;
    const halfRate = Number((rate / 2).toFixed(2));
    const cgst = Number((tax / 2).toFixed(2));
    const sgst = Number((tax - cgst).toFixed(2));
    lines.push(receiptPad("CGST " + halfRate + "%", W - amtW) + receiptPadRight(cgst.toFixed(2), amtW));
    lines.push(receiptPad("SGST " + halfRate + "%", W - amtW) + receiptPadRight(sgst.toFixed(2), amtW));
  }
  if (discount > 0) {
    lines.push(receiptPad("Discount", W - amtW) + receiptPadRight("-" + discount.toFixed(2), amtW));
  }
  if (roundOff && Math.abs(roundOff) > 0.004) {
    lines.push(receiptPad("Round Off", W - amtW) + receiptPadRight((roundOff > 0 ? "+" : "-") + Math.abs(roundOff).toFixed(2), amtW));
  }
  lines.push(receiptPad("Total", W - amtW) + receiptPadRight(total.toFixed(2), amtW));
  if (tendered && tendered > total) {
    const chg = changeDue !== undefined ? changeDue : Math.max(0, tendered - total);
    lines.push(receiptPad("Cash Given", W - amtW) + receiptPadRight(tendered.toFixed(2), amtW));
    lines.push(receiptPad("Change", W - amtW) + receiptPadRight(chg.toFixed(2), amtW));
  } else if (paymentTypes.includes("|")) {
    for (const part of paymentTypes.split("|")) {
      const [m, a] = part.trim().split(":");
      lines.push(receiptPad("Paid (" + (m || "").toUpperCase() + ")", W - amtW) + receiptPadRight(Number(a || 0).toFixed(2), amtW));
    }
  } else {
    lines.push(receiptPad("Paid (" + paymentTypes.toUpperCase() + ")", W - amtW) + receiptPadRight(total.toFixed(2), amtW));
  }
  lines.push(rule);
  lines.push(receiptPad(inv, W));
  lines.push(receiptPad(dateStr || new Date().toISOString().slice(0, 16), W));
  lines.push(receiptPad(cfg.receipt_footer || "Thank you!", W));
  lines.push(rule);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// CSV Import
// ---------------------------------------------------------------------------

function parseCsv(text: string): Array<Record<string, string>> {
  const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) return [];
  const header = lines[0].split(",").map(h => h.trim());
  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = lines[i].split(",");
    const row: Record<string, string> = {};
    header.forEach((h, idx) => { row[h] = (vals[idx] || "").trim(); });
    rows.push(row);
  }
  return rows;
}

function importProductsFromCsv(database: Database.Database, csvText: string): { imported: number; skipped: number; total: number } {
  const rows = parseCsv(csvText);
  if (rows.length === 0) return { imported: 0, skipped: 0, total: 0 };
  const unitMap: Record<string, number> = {};
  const unitRows = database.prepare("SELECT id, name FROM units").all() as Array<{ id: number; name: string }>;
  unitRows.forEach((u) => { unitMap[u.name.toLowerCase()] = u.id; });
  const insProduct = database.prepare(
    "INSERT OR IGNORE INTO products (sku, barcode, name, category, unit_id, purchase_price, sale_price, low_stock_threshold, hsn_code, bin_location, icon, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)"
  );
  const insStock = database.prepare(
    "INSERT OR IGNORE INTO stock (product_id, quantity, updated_at) VALUES (?, ?, datetime('now'))"
  );
  let imported = 0, skipped = 0;
  const tx = database.transaction(() => {
    rows.forEach((row) => {
      const unitId = unitMap[row.unit?.toLowerCase()] || unitMap["piece"] || 1;
      const barcode = row.barcode ? row.barcode.trim() : nextUniqueBarcode(database);
      const result = insProduct.run(
        row.sku || null,
        barcode,
        row.name || "Unnamed",
        row.category || null,
        unitId,
        Number(row.purchase_price) || 0,
        Number(row.sale_price) || 0,
        Number(row.low_stock_threshold) || 0,
        row.hsn_code || null,
        row.bin_location || null,
        row.icon || null
      );
      if (result.changes > 0) {
        insStock.run(result.lastInsertRowid as number, Number(row.initial_stock) || 0);
        imported++;
      } else {
        skipped++;
      }
    });
  });
  tx();
  return { imported, skipped, total: rows.length };
}

function cmdImportCsv(filePath: string) {
  if (!existsSync(filePath)) {
    console.error("File not found: " + filePath);
    process.exit(1);
  }
  const text = readFileSync(filePath, "utf8");
  const database = openDb();
  const res = importProductsFromCsv(database, text);
  closeDb();
  if (res.total === 0) {
    console.log("No data rows found in CSV.");
    return;
  }
  console.log(`Imported ${res.imported} products, ${res.skipped} skipped (duplicate SKU/barcode or missing name).`);
}

async function apiImportCsv(req: any, res: any, database: any) {
  let body = "";
  req.on("data", (c: string) => { body += c; });
  req.on("end", () => {
    try {
      const { csv } = JSON.parse(body);
      if (!csv) {
        json(res, 400, { error: "csv field required" });
        return;
      }
      const result = importProductsFromCsv(database, csv);
      if (result.total === 0) {
        json(res, 400, { error: "no data rows" });
        return;
      }
      json(res, 200, result);
    } catch (e) {
      json(res, 500, { error: (e as Error).message });
    }
  });
}

function createDbBackup(database: Database.Database, destDir?: string): { file: string; size_bytes: number } {
  const backupDir = destDir ? destDir : join(DATA_DIR, "backups");
  if (!existsSync(backupDir)) mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const outFile = join(backupDir, `fastbill-${stamp}.sqlite`);
  const escaped = outFile.replace(/'/g, "''");
  database.exec(`VACUUM INTO '${escaped}'`);
  const size_bytes = statSync(outFile).size;
  if (!destDir) {
    const files = readdirSync(backupDir)
      .filter((f) => f.startsWith("fastbill-") && f.endsWith(".sqlite"))
      .sort()
      .reverse();
    for (const old of files.slice(30)) {
      try { unlinkSync(join(backupDir, old)); } catch {}
    }
  }
  return { file: outFile, size_bytes };
}

function cmdBackup(destDir?: string) {
  if (!existsSync(DB_PATH)) {
    console.error("Database not found. Run: fastbill init-db");
    process.exit(1);
  }
  const database = openDb();
  try {
    const res = createDbBackup(database, destDir);
    console.log(`Backup created: ${res.file} (${(res.size_bytes / 1024).toFixed(1)} KB)`);
  } finally {
    closeDb();
  }
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const program = new Command("fastbill");

program
  .description("FastBill — local-first POS, inventory & customer management for Arch Linux")
  .version("1.0.0");

program.command("init-db").description("Create the SQLite database schema").action(cmdInitDb);
program.command("doctor").description("Verify install health").action(cmdDoctor);
program.command("scale").description("Probe and test the weight scale").action(cmdScale);
program.command("config-show").description("Show current config").action(cmdConfigShow);
program.command("config-set <key> <value>").description("Set a config key").action(cmdConfigSet);
program.command("import-csv <file>").description("Import products from CSV file").action((file) => cmdImportCsv(file));
program.command("backup [dest]").description("Create a safe SQLite backup").action((dest) => cmdBackup(dest));
program.command("serve").description("Start the HTTP API + POS screen").action(() => {
  const cfg = loadConfig();
  startServer(cfg);
});
program.command("pos").description("Open the POS in a browser (kiosk mode)").action(() => {
  const url = `http://127.0.0.1:${PORT}`;
  try {
    execSync(`chromium --kiosk --app=${url} --no-first-run 2>/dev/null &`);
  } catch {
    try { execSync(`firefox --new-window ${url} 2>/dev/null &`); } catch {
      console.log(`Open this URL in your browser: ${url}`);
    }
  }
});

program.parse(process.argv);
if (!process.argv.slice(2).length) {
  program.help();
}

// Ensure DB exists for commands that need it
ensureDirs();
if (!existsSync(DB_PATH)) {
  console.log("Database not found. Run: fastbill init-db");
  process.exit(1);
}



