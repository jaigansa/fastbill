use crate::barcode::generate_barcode_text;
use crate::config::FastBillConfig;
use chrono::{NaiveDateTime, Utc};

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

fn receipt_pad_center(s: &str, len: usize) -> String {
    let count = s.chars().count();
    if count >= len {
        return s.chars().take(len).collect();
    }
    let total_pad = len - count;
    let left_pad = total_pad / 2;
    let right_pad = total_pad - left_pad;
    format!("{}{}{}", " ".repeat(left_pad), s, " ".repeat(right_pad))
}

fn receipt_rule(ch: &str, width: usize) -> String {
    ch.repeat(width)
}

fn wrap_words(text: &str, max_width: usize) -> Vec<String> {
    let width = max_width.max(1);
    let mut lines = Vec::new();
    let mut current = String::new();
    let mut current_len = 0usize;

    for word in text.split_whitespace() {
        let wlen = word.chars().count();
        if current.is_empty() {
            if wlen <= width {
                current.push_str(word);
                current_len = wlen;
            } else {
                let chars: Vec<char> = word.chars().collect();
                for chunk in chars.chunks(width) {
                    let s: String = chunk.iter().collect();
                    if chunk.len() == width {
                        lines.push(s);
                    } else {
                        current = s;
                        current_len = chunk.len();
                    }
                }
            }
        } else if current_len + 1 + wlen <= width {
            current.push(' ');
            current.push_str(word);
            current_len += 1 + wlen;
        } else {
            lines.push(std::mem::take(&mut current));
            current_len = 0;
            if wlen <= width {
                current.push_str(word);
                current_len = wlen;
            } else {
                let chars: Vec<char> = word.chars().collect();
                for chunk in chars.chunks(width) {
                    let s: String = chunk.iter().collect();
                    if chunk.len() == width {
                        lines.push(s);
                    } else {
                        current = s;
                        current_len = chunk.len();
                    }
                }
            }
        }
    }
    if !current.is_empty() {
        lines.push(current);
    }
    if lines.is_empty() {
        lines.push(String::new());
    }
    lines
}

fn words_below_100(n: u64) -> String {
    const ONES: [&str; 20] = [
        "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
        "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
        "Seventeen", "Eighteen", "Nineteen",
    ];
    const TENS: [&str; 10] = [
        "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
    ];
    if n < 20 {
        ONES[n as usize].to_string()
    } else {
        let t = TENS[(n / 10) as usize];
        let o = ONES[(n % 10) as usize];
        if o.is_empty() {
            t.to_string()
        } else {
            format!("{t} {o}")
        }
    }
}

fn words_below_1000(n: u64) -> String {
    let h = n / 100;
    let rem = n % 100;
    let mut parts = Vec::new();
    if h > 0 {
        parts.push(format!("{} Hundred", words_below_100(h)));
    }
    if rem > 0 {
        parts.push(words_below_100(rem));
    }
    parts.join(" ")
}

fn indian_number_words(n: u128) -> String {
    if n == 0 {
        return "Zero".to_string();
    }
    let mut parts = Vec::new();
    let crore = n / 10_000_000;
    let rem = n % 10_000_000;
    if crore > 0 {
        parts.push(format!("{} Crore", indian_number_words(crore)));
    }
    let lakh = rem / 100_000;
    let rem = rem % 100_000;
    if lakh > 0 {
        parts.push(format!("{} Lakh", words_below_100(lakh as u64)));
    }
    let thousand = rem / 1_000;
    let rem = rem % 1_000;
    if thousand > 0 {
        parts.push(format!("{} Thousand", words_below_100(thousand as u64)));
    }
    if rem > 0 {
        parts.push(words_below_1000(rem as u64));
    }
    parts.join(" ")
}

fn international_number_words(n: u128) -> String {
    if n == 0 {
        return "Zero".to_string();
    }
    const SCALES: [&str; 5] = ["", "Thousand", "Million", "Billion", "Trillion"];
    let mut rem = n;
    let mut groups = Vec::new();
    let mut scale_idx = 0;
    while rem > 0 {
        let chunk = (rem % 1000) as u64;
        if chunk > 0 {
            let chunk_words = words_below_1000(chunk);
            if scale_idx < SCALES.len() && !SCALES[scale_idx].is_empty() {
                groups.push(format!("{chunk_words} {}", SCALES[scale_idx]));
            } else {
                groups.push(chunk_words);
            }
        }
        rem /= 1000;
        scale_idx += 1;
    }
    groups.reverse();
    groups.join(" ")
}

pub fn amount_in_words(amount: f64, currency: &str) -> String {
    let safe = if amount.is_finite() { amount } else { 0.0 };
    let total_minor = (safe * 100.0).round() as i128;
    let neg = total_minor < 0;
    let abs_minor = total_minor.unsigned_abs();
    let major = abs_minor / 100;
    let minor = (abs_minor % 100) as u64;

    let code = currency.trim().to_uppercase();
    let is_inr = matches!(code.as_str(), "" | "INR" | "RS" | "RS." | "₹");

    let text = if is_inr {
        let major_unit = if major == 1 { "Rupee" } else { "Rupees" };
        let minor_unit = if minor == 1 { "Paisa" } else { "Paise" };
        match (major, minor) {
            (0, 0) => "Zero Rupees Only".to_string(),
            (0, m) => format!("{} {minor_unit} Only", words_below_100(m)),
            (maj, 0) => format!("{} {major_unit} Only", indian_number_words(maj)),
            (maj, m) => format!(
                "{} {major_unit} and {} {minor_unit} Only",
                indian_number_words(maj),
                words_below_100(m)
            ),
        }
    } else {
        let (major_sing, major_plur, minor_sing, minor_plur) = match code.as_str() {
            "USD" => ("Dollar", "Dollars", "Cent", "Cents"),
            "EUR" => ("Euro", "Euros", "Cent", "Cents"),
            "GBP" => ("Pound", "Pounds", "Penny", "Pence"),
            other => (other, other, "Cent", "Cents"),
        };
        let major_unit = if major == 1 { major_sing } else { major_plur };
        let minor_unit = if minor == 1 { minor_sing } else { minor_plur };
        match (major, minor) {
            (0, 0) => format!("Zero {major_plur} Only"),
            (0, m) => format!("{} {minor_unit} Only", words_below_100(m)),
            (maj, 0) => format!("{} {major_unit} Only", international_number_words(maj)),
            (maj, m) => format!(
                "{} {major_unit} and {} {minor_unit} Only",
                international_number_words(maj),
                words_below_100(m)
            ),
        }
    };

    if neg {
        format!("Minus {text}")
    } else {
        text
    }
}

fn format_receipt_datetime(raw: Option<&str>) -> String {
    if let Some(s) = raw {
        let s = s.trim();
        if let Ok(dt) = NaiveDateTime::parse_from_str(s, "%Y-%m-%d %H:%M:%S") {
            return dt.format("%d %b %Y %I:%M %p").to_string();
        }
        if let Ok(dt) = NaiveDateTime::parse_from_str(s, "%Y-%m-%d %H:%M") {
            return dt.format("%d %b %Y %I:%M %p").to_string();
        }
        // Fallback: if we got an unexpected format, keep it readable rather than ambiguous.
        return s.to_string();
    }
    Utc::now().format("%d %b %Y %I:%M %p").to_string()
}

fn append_receipt_item(
    lines: &mut Vec<String>,
    it: &ReceiptItem,
    _w: usize,
    item_w: usize,
    qty_w: usize,
    amt_w: usize,
) {
    let qty_str = receipt_pad_right(&format_qty_with_unit(it.quantity, &it.unit, qty_w - 1), qty_w - 1);
    let amt_str = receipt_pad_right(&format!("{:.2}", it.line_total), amt_w);
    let name_width = item_w.saturating_sub(1).max(4);
    let wrapped = wrap_words(it.name.trim(), name_width);

    for (idx, line) in wrapped.iter().enumerate() {
        let is_last = idx + 1 == wrapped.len();
        if is_last {
            let name_len = line.chars().count();
            let mut name_col = line.clone();
            // Fill gap between item name and qty with dot leaders for readability.
            if name_len + 2 <= item_w {
                let dots = item_w - (name_len + 1);
                name_col.push(' ');
                name_col.push_str(&".".repeat(dots));
            } else {
                name_col = receipt_pad(line, item_w);
            }
            lines.push(format!(
                "{}{} {}",
                name_col,
                qty_str,
                amt_str
            ));
        } else {
            lines.push(format!(
                "{}{} {}",
                receipt_pad(line, item_w),
                receipt_pad("", qty_w - 1),
                receipt_pad("", amt_w)
            ));
        }
    }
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
    lines.push(receipt_pad_center(&cfg.shop_name, w));
    lines.push(receipt_pad_center("PURCHASE / RESTOCK RECEIPT", w));
    lines.push(rule.clone());
    if let Some(s) = supplier_name.filter(|s| !s.is_empty()) {
        lines.push(receipt_pad(&format!("Supplier: {s}"), w));
    }
    if let Some(inv) = supplier_invoice_no.filter(|s| !s.is_empty()) {
        lines.push(receipt_pad(&format!("Ref/Bill: {inv}"), w));
    }
    lines.push(receipt_pad(&format!("No: {purchase_no}"), w));
    let dt = format_receipt_datetime(created_at);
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
        append_receipt_item(&mut lines, it, w, item_w, qty_w, cost_w);
    }
    lines.push(rule.clone());
    lines.push(format!(
        "{}{}",
        receipt_pad("Total Cost", w - cost_w),
        receipt_pad_right(&format!("{:.2}", total_cost), cost_w)
    ));
    let words = amount_in_words(total_cost, &cfg.currency);
    for line in wrap_words(&format!("In words: {words}"), w) {
        lines.push(line);
    }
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
    customer_name: Option<&str>,
    customer_phone: Option<&str>,
    cashier: Option<&str>,
) -> String {
    let w = get_receipt_width(cfg);
    let amt_w = if w >= 42 { 10 } else { 8 };
    let qty_w = if w >= 42 { 10 } else { 8 };
    let item_w = w - qty_w - amt_w;
    let rule = receipt_rule("-", w);

    let mut lines = Vec::new();
    lines.push(receipt_pad_center(&cfg.shop_name, w));
    if !cfg.receipt_header.is_empty() {
        for h_line in cfg.receipt_header.split(['\n', '|']) {
            let trimmed = h_line.trim();
            if !trimmed.is_empty() {
                lines.push(receipt_pad_center(trimmed, w));
            }
        }
    }
    lines.push(rule.clone());
    lines.push(receipt_pad(&format!("Invoice: {inv}"), w));
    if let Some(c) = cashier.filter(|s| !s.trim().is_empty()) {
        lines.push(receipt_pad(&format!("Cashier: {}", c.trim()), w));
    }
    lines.push(format!(
        "{}{} {}",
        receipt_pad("Item", item_w),
        receipt_pad_right("Qty", qty_w - 1),
        receipt_pad_right("Amt", amt_w)
    ));
    lines.push(rule.clone());

    for it in items {
        append_receipt_item(&mut lines, it, w, item_w, qty_w, amt_w);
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
    let words = amount_in_words(total, &cfg.currency);
    for line in wrap_words(&format!("In words: {words}"), w) {
        lines.push(line);
    }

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
    // Customer details block (bottom, before date)
    if let Some(name) = customer_name.filter(|s| !s.is_empty()) {
        lines.push(receipt_pad(&format!("Customer: {name}"), w));
        if let Some(phone) = customer_phone.filter(|s| !s.is_empty()) {
            lines.push(receipt_pad(&format!("Phone: {phone}"), w));
        }
    }
    let dt = format_receipt_datetime(date_str);
    lines.push(receipt_pad(&dt, w));
    lines.push(receipt_pad("No exchanges, No Returns", w));
    let footer = if cfg.receipt_footer.is_empty() {
        "Thank you!"
    } else {
        &cfg.receipt_footer
    };
    lines.push(receipt_pad_center(footer.trim(), w));
    // Barcode at bottom (invoice number) for re-scanning at the POS
    if let Ok(bc) = generate_barcode_text(inv) {
        lines.push(receipt_pad_center(&bc, w));
        lines.push(receipt_pad_center(inv, w));
    }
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
            None,
            None,
            Some("cashier1"),
        );
        assert!(txt.contains("Test Hardware"));
        assert!(txt.contains("Hex Bolt M8"));
        assert!(txt.contains("5 pcs"));
        assert!(txt.contains("Cash Given"));
        assert!(txt.contains("Change"));
        assert!(txt.contains("In words: Forty Five Rupees Only"));
    }

    #[test]
    fn amount_in_words_formats_inr_and_other_currencies() {
        assert_eq!(amount_in_words(0.0, "INR"), "Zero Rupees Only");
        assert_eq!(amount_in_words(1.0, "INR"), "One Rupee Only");
        assert_eq!(amount_in_words(1.01, "INR"), "One Rupee and One Paisa Only");
        assert_eq!(amount_in_words(0.5, "INR"), "Fifty Paise Only");
        assert_eq!(
            amount_in_words(1250.5, "INR"),
            "One Thousand Two Hundred Fifty Rupees and Fifty Paise Only"
        );
        assert_eq!(
            amount_in_words(100_000.0, "INR"),
            "One Lakh Rupees Only"
        );
        assert_eq!(
            amount_in_words(12_345_678.9, "INR"),
            "One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight Rupees and Ninety Paise Only"
        );
        assert_eq!(
            amount_in_words(1_000_000_000.0, "INR"),
            "One Hundred Crore Rupees Only"
        );
        assert_eq!(amount_in_words(99.999, "INR"), "One Hundred Rupees Only");
        assert_eq!(
            amount_in_words(-45.5, "INR"),
            "Minus Forty Five Rupees and Fifty Paise Only"
        );
        assert_eq!(amount_in_words(f64::NAN, "INR"), "Zero Rupees Only");
        assert_eq!(
            amount_in_words(1250.5, "USD"),
            "One Thousand Two Hundred Fifty Dollars and Fifty Cents Only"
        );
        assert_eq!(
            amount_in_words(1.0, "GBP"),
            "One Pound Only"
        );
        assert_eq!(
            amount_in_words(2.25, "AED"),
            "Two AED and Twenty Five Cents Only"
        );
    }

    #[test]
    fn receipt_wraps_amount_in_words_within_width() {
        let cfg = FastBillConfig {
            shop_name: "Test Hardware".to_string(),
            receipt_width: 32,
            ..Default::default()
        };
        let items = vec![ReceiptItem {
            name: "Item".to_string(),
            unit: "piece".to_string(),
            quantity: 1.0,
            weight: None,
            line_total: 123456.78,
        }];
        let txt = generate_receipt(
            "INV-WORDS",
            &cfg,
            &items,
            123456.78,
            0.0,
            123456.78,
            "cash",
            0.0,
            Some("2026-12-20 12:00"),
            None,
            None,
            None,
            None,
            None,
            None,
        );
        let normalized = txt.lines().collect::<Vec<_>>().join(" ");
        assert!(normalized.contains("In words:"));
        assert!(normalized.contains("Lakh"));
        assert!(normalized.contains("Rupees and Seventy Eight Paise Only"));
        for line in txt.lines() {
            assert!(
                line.chars().count() <= 32,
                "line exceeded 32 chars ({}): {line}",
                line.chars().count()
            );
        }

        let p_txt = generate_purchase_receipt(
            "PUR-WORDS",
            None,
            None,
            123456.78,
            None,
            Some("2026-12-20 12:00"),
            &items,
            &cfg,
        );
        let p_normalized = p_txt.lines().collect::<Vec<_>>().join(" ");
        assert!(p_normalized.contains("In words:"));
        assert!(p_normalized.contains("Rupees and Seventy Eight Paise Only"));
        for line in p_txt.lines() {
            assert!(
                line.chars().count() <= 32,
                "purchase line exceeded 32 chars ({}): {line}",
                line.chars().count()
            );
        }
    }

    #[test]
    fn receipt_prints_full_long_item_names_without_truncation() {
        let cfg = FastBillConfig {
            shop_name: "Test Hardware".to_string(),
            receipt_width: 48,
            ..Default::default()
        };
        let items = vec![
            ReceiptItem {
                name: "Combo Spanner Set 12pc (6-22mm)".to_string(),
                unit: "box".to_string(),
                quantity: 1.0,
                weight: None,
                line_total: 950.0,
            },
            ReceiptItem {
                name: "Truss Head Mach Screw Serr (Zn) 5/16 x 1/2".to_string(),
                unit: "piece".to_string(),
                quantity: 12.0,
                weight: None,
                line_total: 60.0,
            },
        ];
        let txt = generate_receipt(
            "INV-LONG1",
            &cfg,
            &items,
            1010.0,
            0.0,
            1010.0,
            "cash",
            0.0,
            Some("2026-12-12 12:50"),
            None,
            None,
            None,
            None,
            None,
            None,
        );
        assert!(txt.contains("Combo Spanner Set 12pc"));
        assert!(txt.contains("(6-22mm)"));
        assert!(txt.contains("950.00"));
        assert!(txt.contains("Truss Head Mach Screw Serr"));
        assert!(txt.contains("5/16 x 1/2"));
        assert!(txt.contains("12 pcs"));
        assert!(txt.contains("60.00"));

        let p_txt = generate_purchase_receipt(
            "PUR-LONG1",
            Some("Vendor"),
            None,
            950.0,
            None,
            Some("2026-12-12 12:50"),
            &items[..1],
            &cfg,
        );
        assert!(p_txt.contains("Combo Spanner Set 12pc"));
        assert!(p_txt.contains("(6-22mm)"));

        // >48-char item name wraps across multiple lines without dropping words
        let cfg32 = FastBillConfig {
            shop_name: "Test Hardware".to_string(),
            receipt_width: 32,
            ..Default::default()
        };
        let extra = vec![ReceiptItem {
            name: "Short Neck M8.8 Carriage Bolt (ZnY) M10-1.50 x 35mm".to_string(),
            unit: "piece".to_string(),
            quantity: 20.0,
            weight: None,
            line_total: 240.0,
        }];
        let txt48 = generate_receipt(
            "INV-WRAP48", &cfg, &extra, 240.0, 0.0, 240.0, "cash", 0.0,
            Some("2026-12-12 12:50"), None, None, None, None, None, None,
        );
        let txt32 = generate_receipt(
            "INV-WRAP32", &cfg32, &extra, 240.0, 0.0, 240.0, "cash", 0.0,
            Some("2026-12-12 12:50"), None, None, None, None, None, None,
        );
        for out in [&txt48, &txt32] {
            for word in ["Short", "Neck", "M8.8", "Carriage", "Bolt", "(ZnY)", "M10-1.50", "35mm", "240.00"] {
                assert!(out.contains(word), "missing '{word}' in:\n{out}");
            }
        }
    }
}
