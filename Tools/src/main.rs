mod auth;
mod barcode;
mod config;
mod db;
mod fasteners_seed;
mod hardware;
mod qr;
mod receipt;
mod server;

use clap::{Parser, Subcommand};
use config::{config_path, db_path, ensure_dirs, home_dir, load_config, save_config, set_config_key, FastBillConfig, PORT};
use db::{create_db_backup, import_products_from_csv, init_db, open_db};
use hardware::{list_available_printers, test_scale_port};
use std::fs;
use std::io::{self, Read, Write};
use std::net::TcpStream;
use std::path::Path;
use std::process::{exit, Command};
use std::time::Duration;

#[derive(Parser)]
#[command(
    name = "fastbill",
    version = "1.0.0",
    about = "FastBill — local-first POS, inventory & customer management for Arch Linux",
    arg_required_else_help = true
)]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Create the SQLite database schema
    InitDb,
    /// Verify install health
    Doctor,
    /// Probe and test the weight scale
    Scale,
    /// Show current config
    ConfigShow,
    /// Set a config key
    ConfigSet {
        key: String,
        value: String,
    },
    /// Import products from CSV file
    ImportCsv {
        file: String,
    },
    /// Seed the full fasteners stock catalog (non-destructive)
    SeedFasteners,
    /// Create a safe SQLite backup
    Backup {
        dest: Option<String>,
    },
    /// Start the HTTP API + POS screen
    Serve,
    /// Open the POS in a browser (kiosk mode)
    Pos,
}

fn confirm_prompt(msg: &str) -> bool {
    print!("{msg}");
    let _ = io::stdout().flush();
    let mut input = String::new();
    if io::stdin().read_line(&mut input).is_ok() {
        let trimmed = input.trim().to_lowercase();
        return trimmed == "y" || trimmed == "yes";
    }
    false
}

fn check_healthz() -> Option<String> {
    let addr = format!("127.0.0.1:{PORT}");
    let Ok(mut stream) = TcpStream::connect_timeout(&addr.parse().ok()?, Duration::from_secs(2)) else {
        return None;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
    let req = format!("GET /healthz HTTP/1.1\r\nHost: 127.0.0.1:{PORT}\r\nConnection: close\r\n\r\n");
    if stream.write_all(req.as_bytes()).is_err() {
        return None;
    }
    let mut resp = String::new();
    let _ = stream.read_to_string(&mut resp);
    resp.lines().next().map(String::from)
}

fn cmd_doctor() {
    let mut ok = true;
    let mut check = |name: &str, pass: bool, detail: Option<&str>| {
        let mark = if pass { "✓" } else { "✗" };
        match detail {
            Some(d) if !d.is_empty() => println!("{mark} {name} — {d}"),
            _ => println!("{mark} {name}"),
        }
        if !pass {
            ok = false;
        }
    };

    if let Err(e) = ensure_dirs() {
        eprintln!("Failed to ensure directories: {e}");
        exit(1);
    }

    let bin_exists = Path::new("/opt/fastbill/fastbill").exists()
        || home_dir().join(".local").join("bin").join("fastbill").exists();
    check("binary", bin_exists, None);

    let dbp = db_path();
    check("database file", dbp.exists(), Some(&dbp.to_string_lossy()));

    let cfgp = config_path();
    check("config file", cfgp.exists(), Some(&cfgp.to_string_lossy()));

    let cfg = match load_config() {
        Ok(c) => {
            check("config parses", true, None);
            c
        }
        Err(e) => {
            check("config parses", false, Some(&e));
            FastBillConfig::default()
        }
    };

    match open_db() {
        Ok(conn) => {
            let mut stmt = conn
                .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
                .ok();
            let tables: Vec<String> = stmt
                .as_mut()
                .and_then(|s| {
                    s.query_map([], |r| r.get::<_, String>(0))
                        .ok()
                        .map(|m| m.filter_map(Result::ok).collect())
                })
                .unwrap_or_default();
            let expected = [
                "shop_profile",
                "tax_rates",
                "units",
                "products",
                "stock",
                "stock_movements",
                "customers",
                "sales",
                "sale_items",
                "payments",
                "customer_credit_ledger",
                "settings",
            ];
            let missing: Vec<&str> = expected
                .iter()
                .copied()
                .filter(|t| !tables.iter().any(|x| x == t))
                .collect();
            if missing.is_empty() {
                check("database schema", true, Some(&format!("{} tables", tables.len())));
            } else {
                check("database schema", false, Some(&format!("missing: {}", missing.join(", "))));
            }
        }
        Err(e) => {
            check("database schema", false, Some(&e));
        }
    }

    let svc_active = Command::new("systemctl")
        .args(["--user", "is-active", "fastbill"])
        .output()
        .ok()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .unwrap_or_default();
    if svc_active == "active" {
        check("systemd service active", true, Some("active"));
    } else {
        check(
            "systemd service active",
            false,
            Some(if svc_active.is_empty() { "not running or not installed" } else { &svc_active }),
        );
    }

    match check_healthz() {
        Some(status_line) => {
            let pass = status_line.contains("200");
            check("health endpoint", pass, Some(&status_line));
        }
        None => {
            check(
                "health endpoint",
                false,
                Some(&format!("nothing on :{PORT} (run 'fastbill serve')")),
            );
        }
    }

    if let Some(ref port) = cfg.scale_port {
        match test_scale_port(port, cfg.scale_baud) {
            Ok(_) => check(&format!("scale port {port}"), true, Some("readable")),
            Err(e) => check(&format!("scale port {port}"), false, Some(&e)),
        }
    } else {
        check("scale port", true, Some("not configured (optional)"));
    }

    if let Some(ref ppath) = cfg.printer_path {
        if ppath.starts_with('/') {
            check(&format!("printer {ppath}"), Path::new(ppath).exists(), Some("exists"));
        } else {
            let printers = list_available_printers();
            let found = ppath == "cups:Default" || printers.iter().any(|p| &p.value == ppath);
            check(
                &format!("printer {ppath}"),
                found,
                Some(if found { "CUPS queue available" } else { "CUPS queue not found" }),
            );
        }
    } else {
        check("printer", true, Some("not configured (PDF fallback)"));
    }

    if let Ok(out) = Command::new("groups").output() {
        let groups = String::from_utf8_lossy(&out.stdout);
        let in_uucp = groups.contains("uucp") || groups.contains("lock");
        check(
            "serial group access",
            in_uucp,
            Some(if in_uucp { "uucp/lock present" } else { "add user to uucp/lock group" }),
        );
    } else {
        check("serial group access", true, Some("could not check groups"));
    }

    println!(
        "{}",
        if ok {
            "\nAll checks passed."
        } else {
            "\nSome checks failed. See above."
        }
    );
    exit(if ok { 0 } else { 1 });
}

fn cmd_scale() {
    let mut cfg = match load_config() {
        Ok(c) => c,
        Err(e) => {
            eprintln!("Config error: {e}");
            exit(1);
        }
    };
    let port = cfg.scale_port.clone().unwrap_or_else(|| "/dev/ttyUSB0".to_string());
    let baud = cfg.scale_baud;
    println!("Probing scale on {port}@{baud}...");
    match test_scale_port(&port, baud) {
        Ok(weight) => {
            println!("Stable weight: {weight}");
            if confirm_prompt(&format!("Save port {port} baud {baud} to config? (y/N) ")) {
                cfg.scale_port = Some(port);
                cfg.scale_baud = baud;
                if let Err(e) = save_config(&cfg) {
                    eprintln!("Failed to save config: {e}");
                    exit(1);
                }
                println!("Scale config saved.");
            }
        }
        Err(e) => {
            eprintln!("Scale probe failed: {e}");
            exit(1);
        }
    }
}

fn cmd_import_csv(file_path: &str) {
    if !Path::new(file_path).exists() {
        eprintln!("File not found: {file_path}");
        exit(1);
    }
    let text = match fs::read_to_string(file_path) {
        Ok(t) => t,
        Err(e) => {
            eprintln!("Failed to read {file_path}: {e}");
            exit(1);
        }
    };
    let mut conn = match open_db() {
        Ok(c) => c,
        Err(e) => {
            eprintln!("Database error: {e}");
            exit(1);
        }
    };
    match import_products_from_csv(&mut conn, &text) {
        Ok(res) => {
            if res.total == 0 {
                println!("No data rows found in CSV.");
            } else {
                println!(
                    "Imported {} products, {} skipped (duplicate SKU/barcode or missing name).",
                    res.imported, res.skipped
                );
            }
        }
        Err(e) => {
            eprintln!("Import failed: {e}");
            exit(1);
        }
    }
}

fn cmd_backup(dest: Option<&str>) {
    if !db_path().exists() {
        eprintln!("Database not found. Run: fastbill init-db");
        exit(1);
    }
    let conn = match open_db() {
        Ok(c) => c,
        Err(e) => {
            eprintln!("Database error: {e}");
            exit(1);
        }
    };
    match create_db_backup(&conn, dest) {
        Ok(res) => {
            println!(
                "Backup created: {} ({:.1} KB)",
                res.file,
                res.size_bytes as f64 / 1024.0
            );
        }
        Err(e) => {
            eprintln!("Backup failed: {e}");
            exit(1);
        }
    }
}

fn cmd_pos() {
    let url = format!("http://127.0.0.1:{PORT}");
    if Command::new("chromium")
        .args(["--kiosk", &format!("--app={url}"), "--no-first-run"])
        .spawn()
        .is_ok()
    {
        return;
    }
    if Command::new("firefox")
        .args(["--new-window", &url])
        .spawn()
        .is_ok()
    {
        return;
    }
    println!("Open this URL in your browser: {url}");
}

fn main() {
    let cli = Cli::parse();

    match cli.command {
        Commands::InitDb => {
            if let Err(e) = init_db() {
                eprintln!("init-db failed: {e}");
                exit(1);
            }
        }
        Commands::Doctor => cmd_doctor(),
        Commands::Scale => cmd_scale(),
        Commands::ConfigShow => match load_config() {
            Ok(cfg) => println!("{}", serde_json::to_string_pretty(&cfg).unwrap_or_default()),
            Err(e) => {
                eprintln!("config-show failed: {e}");
                exit(1);
            }
        },
        Commands::ConfigSet { key, value } => {
            let mut cfg = match load_config() {
                Ok(c) => c,
                Err(e) => {
                    eprintln!("config error: {e}");
                    exit(1);
                }
            };
            match set_config_key(&mut cfg, &key, &value) {
                Ok(val) => {
                    if let Err(e) = save_config(&cfg) {
                        eprintln!("Failed to save config: {e}");
                        exit(1);
                    }
                    println!("Set {key} = {val}");
                }
                Err(e) => {
                    eprintln!("{e}");
                    exit(1);
                }
            }
        }
        Commands::ImportCsv { file } => cmd_import_csv(&file),
        Commands::SeedFasteners => {
            let mut conn = match open_db() {
                Ok(c) => c,
                Err(e) => {
                    eprintln!("Database error: {e}");
                    exit(1);
                }
            };
            match fasteners_seed::seed_fasteners_dataset(&mut conn) {
                Ok(res) => println!(
                    "Fasteners catalog seeded: {} inserted, {} skipped ({} total).",
                    res.inserted, res.skipped, res.total
                ),
                Err(e) => {
                    eprintln!("Seed failed: {e}");
                    exit(1);
                }
            }
        }
        Commands::Backup { dest } => cmd_backup(dest.as_deref()),
        Commands::Serve => {
            let cfg = match load_config() {
                Ok(c) => c,
                Err(e) => {
                    eprintln!("Failed to load config: {e}");
                    exit(1);
                }
            };
            if let Err(e) = server::start_server(cfg) {
                eprintln!("Server error: {e}");
                exit(1);
            }
        }
        Commands::Pos => cmd_pos(),
    }
}
