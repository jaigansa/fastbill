use serde::Serialize;
use std::collections::HashSet;
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize)]
pub struct PrinterDevice {
    pub value: String,
    pub label: String,
}

pub fn list_available_printers() -> Vec<PrinterDevice> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();
    let mut add = |value: String, label: String| {
        if value.is_empty() || !seen.insert(value.clone()) {
            return;
        }
        out.push(PrinterDevice { value, label });
    };

    if let Ok(entries) = fs::read_dir("/dev/usb") {
        for entry in entries.flatten() {
            if let Ok(name) = entry.file_name().into_string() {
                if name.starts_with("lp") {
                    let p = format!("/dev/usb/{name}");
                    add(p.clone(), p);
                }
            }
        }
    }

    if let Ok(output) = Command::new("lpstat").arg("-e").output() {
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout);
            for line in stdout.lines() {
                let q = line.trim();
                if !q.is_empty() {
                    add(q.to_string(), format!("CUPS: {q}"));
                }
            }
        }
    }

    add("/dev/usb/lp0".to_string(), "/dev/usb/lp0".to_string());
    add("/dev/usb/lp1".to_string(), "/dev/usb/lp1".to_string());
    add("cups:Default".to_string(), "CUPS Default".to_string());
    out
}

fn append_escpos_code128(out: &mut Vec<u8>, value: &str) {
    // Best-effort native ESC/POS barcode (CODE128, subset B). Many raw thermal printers support this.
    let mut data: Vec<u8> = Vec::with_capacity(value.len() + 2);
    data.extend_from_slice(b"{B");
    data.extend_from_slice(value.as_bytes());
    if data.len() > 255 {
        return;
    }
    out.extend_from_slice(b"\x1b\x61\x01"); // center
    out.extend_from_slice(b"\x1d\x68\x50"); // barcode height = 80 dots
    out.extend_from_slice(b"\x1d\x77\x02"); // module width
    out.extend_from_slice(b"\x1d\x48\x02"); // HRI below
    out.extend_from_slice(b"\x1d\x66\x00"); // HRI font A
    out.extend_from_slice(b"\x1d\x6b\x49"); // GS k m = CODE128
    out.push(data.len() as u8);
    out.extend_from_slice(&data);
    out.extend_from_slice(b"\x1b\x61\x00"); // left align (line break handled by caller)
}

pub fn build_escpos_payload(text: &str) -> Vec<u8> {
    let normalized = text.replace("\r\n", "\n").replace('\r', "\n").replace('₹', "Rs.");
    let lines: Vec<&str> = normalized.split('\n').collect();
    let mut out = Vec::with_capacity(normalized.len() + 96);
    out.extend_from_slice(b"\x1b\x40"); // init

    let mut i = 0usize;
    while i < lines.len() {
        if i > 0 {
            out.push(b'\n');
        }
        let line = lines[i];
        let next = lines.get(i + 1).copied().unwrap_or("");
        let is_barcode_art = !line.trim().is_empty() && line.chars().all(|c| c == ' ' || c == '█');
        let barcode_value = next.trim();
        let is_barcode_value = !barcode_value.is_empty()
            && barcode_value.len() <= 48
            && barcode_value
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.');

        if is_barcode_art && is_barcode_value {
            // Emit native ESC/POS CODE128 for raw printers (includes HRI text); skip art+text lines.
            append_escpos_code128(&mut out, barcode_value);
            i += 2;
            continue;
        }

        let is_rule = !line.is_empty() && line.chars().all(|c| c == '-' || c == '=');
        if is_rule {
            out.extend_from_slice(b"\x1b\x45\x01"); // emphasized/bold on for separator lines
        }
        for ch in line.chars() {
            let code = ch as u32;
            if code == 0x09 || (0x20..=0x7e).contains(&code) {
                out.push(code as u8);
            } else if ch == '█' {
                out.push(b'#'); // fallback for non-matched barcode art
            } else {
                out.push(b' ');
            }
        }
        if is_rule {
            out.extend_from_slice(b"\x1b\x45\x00"); // bold off
        }
        i += 1;
    }
    out.extend_from_slice(b"\n\n\n\n\n\n\n\x1d\x56\x00");
    out
}

pub fn print_escpos_receipt(text: &str, target: &str) -> Result<(), String> {
    let payload = build_escpos_payload(text);
    if target.starts_with("/dev/") {
        fs::write(Path::new(target), &payload).map_err(|e| format!("write {target}: {e}"))?;
        return Ok(());
    }

    let mut cmd = Command::new("lp");
    if target == "cups:Default" {
        cmd.args(["-o", "raw"]);
    } else {
        cmd.args(["-d", target, "-o", "raw"]);
    }
    let mut child = cmd
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("spawn lp: {e}"))?;

    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(&payload)
            .map_err(|e| format!("write to lp stdin: {e}"))?;
    }

    let output = child
        .wait_with_output()
        .map_err(|e| format!("wait lp: {e}"))?;
    if !output.status.success() {
        let err_msg = String::from_utf8_lossy(&output.stderr);
        let out_msg = String::from_utf8_lossy(&output.stdout);
        let msg = if !err_msg.trim().is_empty() {
            err_msg.trim().to_string()
        } else if !out_msg.trim().is_empty() {
            out_msg.trim().to_string()
        } else {
            format!("lp exited with status {}", output.status)
        };
        return Err(msg);
    }
    Ok(())
}

pub fn parse_weight(line: &str) -> Option<f64> {
    let bytes = line.as_bytes();
    let len = bytes.len();
    let mut i = 0;
    while i < len {
        let b = bytes[i];
        let is_sign = b == b'-' || b == b'+';
        let is_dot = b == b'.';
        if b.is_ascii_digit() || is_sign || is_dot {
            let start = i;
            if is_sign {
                i += 1;
            }
            let mut has_digit = false;
            let mut has_dot = false;
            while i < len {
                let c = bytes[i];
                if c.is_ascii_digit() {
                    has_digit = true;
                    i += 1;
                } else if c == b'.' && !has_dot {
                    has_dot = true;
                    i += 1;
                } else {
                    break;
                }
            }
            if has_digit {
                if let Ok(v) = line[start..i].parse::<f64>() {
                    return Some(v);
                }
            }
        } else {
            i += 1;
        }
    }
    None
}

pub fn test_scale_port(port: &str, baud: u32) -> Result<String, String> {
    let sp = serialport::new(port, baud)
        .timeout(Duration::from_millis(500))
        .open()
        .map_err(|e| format!("open {port}@{baud}: {e}"))?;

    let mut reader = BufReader::new(sp);
    let deadline = Instant::now() + Duration::from_secs(5);
    let mut line = String::new();
    let mut last_weight: Option<f64> = None;

    while Instant::now() < deadline {
        line.clear();
        match reader.read_line(&mut line) {
            Ok(0) => break,
            Ok(_) => {
                if let Some(w) = parse_weight(&line) {
                    if let Some(prev) = last_weight {
                        if (prev - w).abs() < 1e-4 {
                            return Ok(w.to_string());
                        }
                    }
                    last_weight = Some(w);
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::TimedOut => continue,
            Err(e) => return Err(format!("read {port}: {e}")),
        }
    }

    if let Some(w) = last_weight {
        return Ok(w.to_string());
    }

    Err(format!("timeout: no stable weight on {port}@{baud}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_weight_formats() {
        assert_eq!(parse_weight("ST,GS,+  1.250 kg\r\n"), Some(1.25));
        assert_eq!(parse_weight("0.500kg"), Some(0.5));
        assert_eq!(parse_weight("  -0.015 g "), Some(-0.015));
        assert_eq!(parse_weight("NO DATA"), None);
    }

    #[test]
    fn escpos_payload_replaces_rupee_and_cuts() {
        let payload = build_escpos_payload("Total ₹150.00\r\n");
        assert!(payload.starts_with(b"\x1b\x40"));
        assert!(payload.ends_with(b"\x1d\x56\x00"));
        assert!(payload.windows(3).any(|w| w == b"Rs."));
    }

    #[test]
    fn escpos_payload_bolds_rule_lines() {
        let payload = build_escpos_payload("Header\n----------\nItem\n");
        // bold on/off around separator line
        assert!(payload.windows(3).any(|w| w == b"\x1b\x45\x01"));
        assert!(payload.windows(3).any(|w| w == b"\x1b\x45\x00"));
        // plain text lines still present
        let s = String::from_utf8_lossy(&payload);
        assert!(s.contains("Header"));
        assert!(s.contains("Item"));
    }

    #[test]
    fn escpos_payload_maps_block_barcode_to_ascii() {
        let payload = build_escpos_payload("██ █  █\n");
        let s = String::from_utf8_lossy(&payload);
        assert!(s.contains("## #  #"));
    }

    #[test]
    fn escpos_payload_emits_native_code128_for_receipt_barcode() {
        let payload = build_escpos_payload("Total\n------------------------------------------------\n██ █  █\nINV-123\n------------------------------------------------\n");
        // GS k (CODE128) + HRI below
        assert!(payload.windows(2).any(|w| w == b"\x1d\x6b"));
        assert!(payload.windows(3).any(|w| w == b"\x1d\x48\x02"));
        // CODE128 subset B prefix + value bytes
        assert!(payload.windows(2).any(|w| w == b"{B"));
        assert!(payload.windows(7).any(|w| w == b"INV-123"));
        // raw barcode art should not be printed as hashes in this case
        let s = String::from_utf8_lossy(&payload);
        assert!(!s.contains("## #  #"));
    }
}
