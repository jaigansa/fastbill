use crate::config::FastBillConfig;
use chrono::Utc;

pub struct ReceiptItem {
    pub name: String,
    pub unit: String,
    pub quantity: f64,
    pub weight: Option<f64>,
    pub line_total: f64,
}

pub fn get_receipt_width(cfg: &FastBillConfig) -> usize {
    let w = cfg.receipt_width;
    if w < 24 {
        48
    } else {
        (w as usize).min(80)
    }
}

fn receipt_pad(s: &str, len: usize) -> String {
    let mut out: String = s.chars().take(len).collect();
    let cur = out.chars().count();
    if cur < len {
        out.push_str(&" ".repeat(len - cur));
    }
    out
}

fn receipt_pad_right(s: &str, len: usize) -> String {
    let count = s.chars().count();
    if count >= len {
        s.chars().take(len).collect()
    } else {
        format!("{}{s}", " ".repeat(len - count))
    }
}

fn receipt_rule(ch: &str, width: usize) -> String {
    let mut out = format!("{ch} ").repeat(width / 2);
    while out.chars().count() < width {
        out.push(' ');
    }
    out
}

fn format_qty_with_unit(qty: f64, unit: &str, max_len: usize) -> String {
    let q = if (qty - qty.trunc()).abs() < 1e-9 {
        format!("{}", qty as i64)
    } else {
        format!("{qty}")
    };
    let raw = unit.trim().to_lowercase();
    let u = match raw.as_str() {
        "piece" => "pcs",
        "gram" => "g",
        "liter" => "l",
        "meter" => "m",
        "packet" => "pkt",
        other => other,
    };
    if u.is_empty() {
        return q;
    }
    let spaced = format!("{q} {u}");
    if spaced.len() <= max_len {
        spaced
    } else {
        format!("{q}{u}")
    }
}

#[allow(clippy::too_many_arguments)]
pub fn generate_purchase_receipt(
    purchase_no: &str,
    supplier_name: Option<&str>,
    supplier_invoice_no: Option<&str>,
    total_cost: f64,
    notes: Option<&str>,
    created_at: Option<&str>,
    items: &[ReceiptItem],
    cfg: &FastBillConfig,
) -> String {
    let w = get_receipt_width(cfg);
    let cost_w = if w >= 42 { 10 } else { 9 };
    let qty_w = if w >= 42 { 10 } else { 8 };
    let item_w = w - qty_w - cost_w;
    let rule = receipt_rule("-", w);

    let mut lines = Vec::new();
    lines.push(receipt_pad(&cfg.shop_name, w));
    lines.push(receipt_pad("PURCHASE / RESTOCK RECEIPT", w));
    lines.push(rule.clone());
    if let Some(s) = supplier_name.filter(|s| !s.is_empty()) {
        lines.push(receipt_pad(&format!("Supplier: {s}"), w));
    }
    if let Some(inv) = supplier_invoice_no.filter(|s| !s.is_empty()) {
        lines.push(receipt_pad(&format!("Ref/Bill: {inv}"), w));
    }
    lines.push(receipt_pad(&format!("No: {purchase_no}"), w));
    let dt = created_at
        .map(|s| s.chars().take(16).collect::<String>())
        .unwrap_or_else(|| Utc::now().format("%Y-%m-%d %H:%M").to_string());
    lines.push(receipt_pad(&dt, w));
    lines.push(rule.clone());
    lines.push(format!(
        "{}{} {}",
        receipt_pad("Item", item_w),
        receipt_pad_right("Qty", qty_w - 1),
        receipt_pad_right("Cost", cost_w)
    ));
    lines.push(rule.clone());
    for it in items {
        let name_slice: String = it.name.chars().take(item_w.saturating_sub(1)).collect();
        lines.push(format!(
            "{}{} {}",
            receipt_pad(&name_slice, item_w),
            receipt_pad_right(&format_qty_with_unit(it.quantity, &it.unit, qty_w - 1), qty_w - 1),
            receipt_pad_right(&format!("{:.2}", it.line_total), cost_w)
        ));
    }
    lines.push(rule.clone());
    lines.push(format!(
        "{}{}",
        receipt_pad("Total Cost", w - cost_w),
        receipt_pad_right(&format!("{:.2}", total_cost), cost_w)
    ));
    if let Some(n) = notes.filter(|s| !s.is_empty()) {
        lines.push(receipt_pad(&format!("Note: {n}"), w));
    }
    lines.push(rule);
    lines.join("\n")
}

#[allow(clippy::too_many_arguments)]
pub fn generate_receipt(
    inv: &str,
    cfg: &FastBillConfig,
    items: &[ReceiptItem],
    subtotal: f64,
    tax: f64,
    total: f64,
    payment_types: &str,
    discount: f64,
    date_str: Option<&str>,
    tendered: Option<f64>,
    change_due: Option<f64>,
    round_off: Option<f64>,
) -> String {
    let w = get_receipt_width(cfg);
    let amt_w = if w >= 42 { 10 } else { 8 };
    let qty_w = if w >= 42 { 10 } else { 8 };
    let item_w = w - qty_w - amt_w;
    let rule = receipt_rule("-", w);

    let mut lines = Vec::new();
    lines.push(receipt_pad(&cfg.shop_name, w));
    if !cfg.receipt_header.is_empty() {
        for h_line in cfg.receipt_header.split(['\n', '|']) {
            let trimmed = h_line.trim();
            if !trimmed.is_empty() {
                lines.push(receipt_pad(trimmed, w));
            }
        }
    }
    lines.push(rule.clone());
    lines.push(format!(
        "{}{} {}",
        receipt_pad("Item", item_w),
        receipt_pad_right("Qty", qty_w - 1),
        receipt_pad_right("Amt", amt_w)
    ));
    lines.push(rule.clone());

    for it in items {
        let name_slice: String = it.name.chars().take(item_w.saturating_sub(1)).collect();
        lines.push(format!(
            "{}{} {}",
            receipt_pad(&name_slice, item_w),
            receipt_pad_right(&format_qty_with_unit(it.quantity, &it.unit, qty_w - 1), qty_w - 1),
            receipt_pad_right(&format!("{:.2}", it.line_total), amt_w)
        ));
        if let Some(wt) = it.weight {
            if wt != 0.0 {
                lines.push(receipt_pad(&format!("  weight: {wt:.3}"), w));
            }
        }
    }
    lines.push(rule.clone());

    let ro = round_off.unwrap_or(0.0);
    if tax > 0.0 || discount > 0.0 || ro.abs() > 0.004 {
        lines.push(format!(
            "{}{}",
            receipt_pad("Subtotal", w - amt_w),
            receipt_pad_right(&format!("{subtotal:.2}"), amt_w)
        ));
    }
    if tax > 0.0 {
        let rate = if subtotal > 0.0 {
            ((tax / subtotal) * 10000.0).round() / 100.0
        } else {
            cfg.tax_rate_percent
        };
        let half_rate = ((rate / 2.0) * 100.0).round() / 100.0;
        let cgst = ((tax / 2.0) * 100.0).round() / 100.0;
        let sgst = ((tax - cgst) * 100.0).round() / 100.0;
        lines.push(format!(
            "{}{}",
            receipt_pad(&format!("CGST {half_rate}%"), w - amt_w),
            receipt_pad_right(&format!("{cgst:.2}"), amt_w)
        ));
        lines.push(format!(
            "{}{}",
            receipt_pad(&format!("SGST {half_rate}%"), w - amt_w),
            receipt_pad_right(&format!("{sgst:.2}"), amt_w)
        ));
    }
    if discount > 0.0 {
        lines.push(format!(
            "{}{}",
            receipt_pad("Discount", w - amt_w),
            receipt_pad_right(&format!("-{discount:.2}"), amt_w)
        ));
    }
    if ro.abs() > 0.004 {
        let sign = if ro > 0.0 { "+" } else { "-" };
        lines.push(format!(
            "{}{}",
            receipt_pad("Round Off", w - amt_w),
            receipt_pad_right(&format!("{sign}{:.2}", ro.abs()), amt_w)
        ));
    }
    lines.push(format!(
        "{}{}",
        receipt_pad("Total", w - amt_w),
        receipt_pad_right(&format!("{total:.2}"), amt_w)
    ));

    if let Some(t) = tendered {
        if t > total {
            let chg = change_due.unwrap_or_else(|| (t - total).max(0.0));
            lines.push(format!(
                "{}{}",
                receipt_pad("Cash Given", w - amt_w),
                receipt_pad_right(&format!("{t:.2}"), amt_w)
            ));
            lines.push(format!(
                "{}{}",
                receipt_pad("Change", w - amt_w),
                receipt_pad_right(&format!("{chg:.2}"), amt_w)
            ));
        } else {
            append_payment_lines(&mut lines, payment_types, total, w, amt_w);
        }
    } else {
        append_payment_lines(&mut lines, payment_types, total, w, amt_w);
    }

    lines.push(rule.clone());
    lines.push(receipt_pad(inv, w));
    let dt = date_str
        .map(|s| s.to_string())
        .unwrap_or_else(|| Utc::now().format("%Y-%m-%d %H:%M").to_string());
    lines.push(receipt_pad(&dt, w));
    let footer = if cfg.receipt_footer.is_empty() {
        "Thank you!"
    } else {
        &cfg.receipt_footer
    };
    lines.push(receipt_pad(footer, w));
    lines.push(rule);
    lines.join("\n")
}

fn append_payment_lines(
    lines: &mut Vec<String>,
    payment_types: &str,
    total: f64,
    w: usize,
    amt_w: usize,
) {
    if payment_types.contains('|') {
        for part in payment_types.split('|') {
            let mut split = part.trim().splitn(2, ':');
            let m = split.next().unwrap_or("").to_uppercase();
            let a: f64 = split.next().and_then(|v| v.parse().ok()).unwrap_or(0.0);
            lines.push(format!(
                "{}{}",
                receipt_pad(&format!("Paid ({m})"), w - amt_w),
                receipt_pad_right(&format!("{a:.2}"), amt_w)
            ));
        }
    } else {
        lines.push(format!(
            "{}{}",
            receipt_pad(&format!("Paid ({})", payment_types.to_uppercase()), w - amt_w),
            receipt_pad_right(&format!("{total:.2}"), amt_w)
        ));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn receipt_formats_items_and_totals() {
        let cfg = FastBillConfig {
            shop_name: "Test Hardware".to_string(),
            receipt_width: 48,
            ..Default::default()
        };
        let items = vec![ReceiptItem {
            name: "Hex Bolt M8".to_string(),
            unit: "piece".to_string(),
            quantity: 5.0,
            weight: None,
            line_total: 45.0,
        }];
        let txt = generate_receipt(
            "INV-TEST1",
            &cfg,
            &items,
            45.0,
            0.0,
            45.0,
            "cash",
            0.0,
            Some("2026-12-11 10:00"),
            Some(50.0),
            Some(5.0),
            None,
        );
        assert!(txt.contains("Test Hardware"));
        assert!(txt.contains("Hex Bolt M8"));
        assert!(txt.contains("5 pcs"));
        assert!(txt.contains("Cash Given"));
        assert!(txt.contains("Change"));
    }
}
