use serde::{Deserialize, Serialize};
use std::env;
use std::fs;
use std::path::PathBuf;

pub const PORT: u16 = 8080;

pub fn server_port() -> u16 {
    env::var("FASTBILL_PORT")
        .ok()
        .and_then(|s| s.parse::<u16>().ok())
        .unwrap_or(PORT)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FastBillConfig {
    pub gst_enabled: bool,
    pub shop_name: String,
    pub currency: String,
    pub tax_rate_percent: f64,
    pub tax_inclusive: bool,
    pub tax_name: String,
    pub scale_port: Option<String>,
    pub scale_baud: u32,
    pub scale_unit_multiplier: f64,
    pub printer_path: Option<String>,
    pub receipt_width: i64,
    pub receipt_header: String,
    pub receipt_footer: String,
    pub default_low_stock: f64,
    pub credit_allowed: bool,
    pub default_credit_limit: f64,
}

impl Default for FastBillConfig {
    fn default() -> Self {
        Self {
            gst_enabled: false,
            shop_name: "My Shop".to_string(),
            currency: "INR".to_string(),
            tax_rate_percent: 18.0,
            tax_inclusive: true,
            tax_name: "GST".to_string(),
            scale_port: None,
            scale_baud: 9600,
            scale_unit_multiplier: 1.0,
            printer_path: None,
            receipt_width: 48,
            receipt_header: String::new(),
            receipt_footer: "Thank you for visiting!".to_string(),
            default_low_stock: 10.0,
            credit_allowed: false,
            default_credit_limit: 0.0,
        }
    }
}

pub fn home_dir() -> PathBuf {
    env::var_os("HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("/tmp"))
}

pub fn config_path() -> PathBuf {
    if let Ok(p) = env::var("FASTBILL_CONFIG") {
        if !p.trim().is_empty() {
            return PathBuf::from(p);
        }
    }
    home_dir().join(".config").join("fastbill").join("config.toml")
}

pub fn data_dir() -> PathBuf {
    if let Ok(p) = env::var("FASTBILL_DATA") {
        if !p.trim().is_empty() {
            return PathBuf::from(p);
        }
    }
    home_dir().join(".local").join("share").join("fastbill")
}

pub fn db_path() -> PathBuf {
    data_dir().join("fastbill.sqlite")
}

pub fn log_dir() -> PathBuf {
    data_dir().join("logs")
}

pub fn ensure_dirs() -> Result<(), String> {
    if let Some(parent) = config_path().parent() {
        fs::create_dir_all(parent).map_err(|e| format!("create config dir: {e}"))?;
    }
    fs::create_dir_all(data_dir()).map_err(|e| format!("create data dir: {e}"))?;
    fs::create_dir_all(log_dir()).map_err(|e| format!("create log dir: {e}"))?;
    Ok(())
}

fn format_opt_str(v: &Option<String>) -> String {
    match v {
        Some(s) if !s.is_empty() => format!("\"{}\"", s),
        _ => "null".to_string(),
    }
}

fn format_num(v: f64) -> String {
    if (v - v.trunc()).abs() < f64::EPSILON {
        format!("{}", v as i64)
    } else {
        format!("{}", v)
    }
}

pub fn serialize_config(cfg: &FastBillConfig) -> String {
    [
        "[gst]".to_string(),
        format!("gst_enabled = {}", cfg.gst_enabled),
        String::new(),
        "[shop]".to_string(),
        format!("shop_name = \"{}\"", cfg.shop_name),
        format!("currency = \"{}\"", cfg.currency),
        String::new(),
        "[tax]".to_string(),
        format!("tax_rate_percent = {}", format_num(cfg.tax_rate_percent)),
        format!("tax_inclusive = {}", cfg.tax_inclusive),
        format!("tax_name = \"{}\"", cfg.tax_name),
        String::new(),
        "[scale]".to_string(),
        format!("scale_port = {}", format_opt_str(&cfg.scale_port)),
        format!("scale_baud = {}", cfg.scale_baud),
        format!(
            "scale_unit_multiplier = {}",
            format_num(cfg.scale_unit_multiplier)
        ),
        String::new(),
        "[printer]".to_string(),
        format!("printer_path = {}", format_opt_str(&cfg.printer_path)),
        String::new(),
        "[receipt]".to_string(),
        format!("receipt_width = {}", cfg.receipt_width),
        format!("receipt_header = \"{}\"", cfg.receipt_header),
        format!("receipt_footer = \"{}\"", cfg.receipt_footer),
        String::new(),
        "[stock]".to_string(),
        format!("default_low_stock = {}", format_num(cfg.default_low_stock)),
        String::new(),
        "[credit]".to_string(),
        format!("credit_allowed = {}", cfg.credit_allowed),
        format!(
            "default_credit_limit = {}",
            format_num(cfg.default_credit_limit)
        ),
    ]
    .join("\n")
        + "\n"
}

fn parse_toml_into(raw: &str, cfg: &mut FastBillConfig) {
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            continue;
        }
        let Some((k, v)) = trimmed.split_once('=') else {
            continue;
        };
        let key = k.trim();
        let val_raw = v.trim();
        let unquoted = if val_raw.starts_with('"') && val_raw.ends_with('"') && val_raw.len() >= 2
        {
            Some(&val_raw[1..val_raw.len() - 1])
        } else {
            None
        };

        match key {
            "gst_enabled" => {
                if let Ok(b) = val_raw.parse::<bool>() {
                    cfg.gst_enabled = b;
                }
            }
            "shop_name" => {
                cfg.shop_name = unquoted.unwrap_or(val_raw).to_string();
            }
            "currency" => {
                cfg.currency = unquoted.unwrap_or(val_raw).to_string();
            }
            "tax_rate_percent" => {
                if let Ok(n) = val_raw.parse::<f64>() {
                    cfg.tax_rate_percent = n;
                }
            }
            "tax_inclusive" => {
                if let Ok(b) = val_raw.parse::<bool>() {
                    cfg.tax_inclusive = b;
                }
            }
            "tax_name" => {
                cfg.tax_name = unquoted.unwrap_or(val_raw).to_string();
            }
            "scale_port" => {
                cfg.scale_port = if val_raw == "null" {
                    None
                } else {
                    Some(unquoted.unwrap_or(val_raw).to_string())
                };
            }
            "scale_baud" => {
                if let Ok(n) = val_raw.parse::<u32>() {
                    cfg.scale_baud = n;
                }
            }
            "scale_unit_multiplier" => {
                if let Ok(n) = val_raw.parse::<f64>() {
                    cfg.scale_unit_multiplier = n;
                }
            }
            "printer_path" => {
                cfg.printer_path = if val_raw == "null" {
                    None
                } else {
                    Some(unquoted.unwrap_or(val_raw).to_string())
                };
            }
            "receipt_width" => {
                if let Ok(n) = val_raw.parse::<i64>() {
                    cfg.receipt_width = n;
                }
            }
            "receipt_header" => {
                cfg.receipt_header = unquoted.unwrap_or(val_raw).to_string();
            }
            "receipt_footer" => {
                cfg.receipt_footer = unquoted.unwrap_or(val_raw).to_string();
            }
            "default_low_stock" => {
                if let Ok(n) = val_raw.parse::<f64>() {
                    cfg.default_low_stock = n;
                }
            }
            "credit_allowed" => {
                if let Ok(b) = val_raw.parse::<bool>() {
                    cfg.credit_allowed = b;
                }
            }
            "default_credit_limit" => {
                if let Ok(n) = val_raw.parse::<f64>() {
                    cfg.default_credit_limit = n;
                }
            }
            _ => {}
        }
    }
}

pub fn load_config() -> Result<FastBillConfig, String> {
    ensure_dirs()?;
    let path = config_path();
    let mut cfg = FastBillConfig::default();
    if !path.exists() {
        fs::write(&path, serialize_config(&cfg)).map_err(|e| format!("write default config: {e}"))?;
        return Ok(cfg);
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("read config: {e}"))?;
    parse_toml_into(&raw, &mut cfg);
    Ok(cfg)
}

pub fn save_config(cfg: &FastBillConfig) -> Result<(), String> {
    ensure_dirs()?;
    fs::write(config_path(), serialize_config(cfg)).map_err(|e| format!("write config: {e}"))
}

pub const VALID_CONFIG_KEYS: &[&str] = &[
    "gst_enabled",
    "shop_name",
    "currency",
    "tax_rate_percent",
    "tax_inclusive",
    "tax_name",
    "scale_port",
    "scale_baud",
    "scale_unit_multiplier",
    "printer_path",
    "receipt_width",
    "receipt_header",
    "receipt_footer",
    "default_low_stock",
    "credit_allowed",
    "default_credit_limit",
];

pub fn set_config_key(cfg: &mut FastBillConfig, key: &str, value: &str) -> Result<serde_json::Value, String> {
    let out = match key {
        "gst_enabled" => {
            cfg.gst_enabled = value == "true";
            serde_json::Value::Bool(cfg.gst_enabled)
        }
        "shop_name" => {
            cfg.shop_name = value.to_string();
            serde_json::Value::String(cfg.shop_name.clone())
        }
        "currency" => {
            cfg.currency = value.to_string();
            serde_json::Value::String(cfg.currency.clone())
        }
        "tax_rate_percent" => {
            let n: f64 = value.parse().map_err(|_| format!("invalid number: {value}"))?;
            cfg.tax_rate_percent = n;
            serde_json::json!(n)
        }
        "tax_inclusive" => {
            cfg.tax_inclusive = value == "true";
            serde_json::Value::Bool(cfg.tax_inclusive)
        }
        "tax_name" => {
            cfg.tax_name = value.to_string();
            serde_json::Value::String(cfg.tax_name.clone())
        }
        "scale_port" => {
            cfg.scale_port = if value == "null" { None } else { Some(value.to_string()) };
            serde_json::json!(cfg.scale_port)
        }
        "scale_baud" => {
            let n: u32 = value.parse().map_err(|_| format!("invalid integer: {value}"))?;
            cfg.scale_baud = n;
            serde_json::json!(n)
        }
        "scale_unit_multiplier" => {
            let n: f64 = value.parse().map_err(|_| format!("invalid number: {value}"))?;
            cfg.scale_unit_multiplier = n;
            serde_json::json!(n)
        }
        "printer_path" => {
            cfg.printer_path = if value == "null" { None } else { Some(value.to_string()) };
            serde_json::json!(cfg.printer_path)
        }
        "receipt_width" => {
            let n: i64 = value.parse().map_err(|_| format!("invalid integer: {value}"))?;
            cfg.receipt_width = n;
            serde_json::json!(n)
        }
        "receipt_header" => {
            cfg.receipt_header = value.to_string();
            serde_json::Value::String(cfg.receipt_header.clone())
        }
        "receipt_footer" => {
            cfg.receipt_footer = value.to_string();
            serde_json::Value::String(cfg.receipt_footer.clone())
        }
        "default_low_stock" => {
            let n: f64 = value.parse().map_err(|_| format!("invalid number: {value}"))?;
            cfg.default_low_stock = n;
            serde_json::json!(n)
        }
        "credit_allowed" => {
            cfg.credit_allowed = value == "true";
            serde_json::Value::Bool(cfg.credit_allowed)
        }
        "default_credit_limit" => {
            let n: f64 = value.parse().map_err(|_| format!("invalid number: {value}"))?;
            cfg.default_credit_limit = n;
            serde_json::json!(n)
        }
        _ => {
            return Err(format!(
                "Unknown config key: {key}\nValid keys: {}",
                VALID_CONFIG_KEYS.join(", ")
            ));
        }
    };
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn toml_roundtrip_preserves_values() {
        let mut cfg = FastBillConfig::default();
        cfg.shop_name = "Apex Fasteners".to_string();
        cfg.gst_enabled = true;
        cfg.scale_port = Some("/dev/ttyUSB0".to_string());
        cfg.receipt_width = 32;

        let serialized = serialize_config(&cfg);
        let mut parsed = FastBillConfig::default();
        parse_toml_into(&serialized, &mut parsed);

        assert_eq!(parsed.shop_name, "Apex Fasteners");
        assert!(parsed.gst_enabled);
        assert_eq!(parsed.scale_port.as_deref(), Some("/dev/ttyUSB0"));
        assert_eq!(parsed.receipt_width, 32);
    }
}
