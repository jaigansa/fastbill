use serde::Serialize;

const EAN_PARITY: &[&str] = &[
    "LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG",
    "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL",
];

const EAN_L: &[&str] = &[
    "0001101", "0011001", "0010011", "0111101", "0100011",
    "0110001", "0101111", "0111011", "0110111", "0001011",
];

const EAN_G: &[&str] = &[
    "0100111", "0110011", "0011011", "0100001", "0011101",
    "0111001", "0000101", "0010001", "0001001", "0010111",
];

const EAN_R: &[&str] = &[
    "1110010", "1100110", "1101100", "1000010", "1011100",
    "1001110", "1010000", "1000100", "1001000", "1110100",
];

const CODE128_WIDTHS: &[&str] = &[
    "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
    "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
    "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
    "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
    "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
    "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
    "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
    "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
    "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
    "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
    "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

#[derive(Debug, Clone, Serialize)]
pub struct BarcodeSvgResult {
    pub svg: String,
    pub format: String,
    pub normalized: String,
}

fn esc_xml(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

pub fn ean13_check_digit(first12: &str) -> u32 {
    let sum: u32 = first12
        .bytes()
        .take(12)
        .enumerate()
        .map(|(i, b)| ((b - b'0') as u32) * if i % 2 == 0 { 1 } else { 3 })
        .sum();
    (10 - (sum % 10)) % 10
}

pub fn normalize_ean13(raw: &str) -> Option<String> {
    let digits = raw.trim();
    if digits.len() == 12 && digits.bytes().all(|b| b.is_ascii_digit()) {
        return Some(format!("{digits}{}", ean13_check_digit(digits)));
    }
    if digits.len() == 13 && digits.bytes().all(|b| b.is_ascii_digit()) {
        let expected = ean13_check_digit(&digits[..12]);
        let actual = (digits.as_bytes()[12] - b'0') as u32;
        if actual == expected {
            return Some(digits.to_string());
        }
    }
    None
}

pub fn encode_ean13_modules(ean13: &str) -> String {
    let bytes = ean13.as_bytes();
    let first = (bytes[0] - b'0') as usize;
    let parity = EAN_PARITY[first].as_bytes();
    let mut bits = String::from("101");
    for i in 1..=6 {
        let d = (bytes[i] - b'0') as usize;
        bits.push_str(if parity[i - 1] == b'L' { EAN_L[d] } else { EAN_G[d] });
    }
    bits.push_str("01010");
    for &b in &bytes[7..=12] {
        let d = (b - b'0') as usize;
        bits.push_str(EAN_R[d]);
    }
    bits.push_str("101");
    bits
}

fn widths_to_bits(widths: &str) -> String {
    let mut out = String::new();
    for (i, b) in widths.bytes().enumerate() {
        let count = (b - b'0') as usize;
        let ch = if i % 2 == 0 { '1' } else { '0' };
        for _ in 0..count {
            out.push(ch);
        }
    }
    out
}

pub fn encode_code128b_modules(text: &str) -> Result<String, String> {
    let mut values: Vec<usize> = vec![104]; // Start Code B
    for b in text.bytes() {
        if !(32..=126).contains(&b) {
            return Err(format!("Unsupported Code 128B character code: {b}"));
        }
        values.push((b - 32) as usize);
    }
    let mut checksum = values[0];
    for (i, &v) in values.iter().enumerate().skip(1) {
        checksum += i * v;
    }
    values.push(checksum % 103);
    values.push(106); // Stop

    let mut out = String::new();
    for v in values {
        out.push_str(&widths_to_bits(CODE128_WIDTHS[v]));
    }
    Ok(out)
}

fn build_bar_runs(bits: &str) -> Vec<(usize, usize)> {
    let bytes = bits.as_bytes();
    let mut runs = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'1' {
            let start = i;
            while i < bytes.len() && bytes[i] == b'1' {
                i += 1;
            }
            runs.push((start, i - start));
        } else {
            i += 1;
        }
    }
    runs
}

pub fn generate_barcode_svg(value: &str) -> Result<BarcodeSvgResult, String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Err("Barcode value is required".to_string());
    }

    let bar_height: usize = 44;
    let quiet_zone: usize = 9;
    let show_text = true;

    if let Some(ean) = normalize_ean13(trimmed) {
        let bits = encode_ean13_modules(&ean);
        let guard_ext = if show_text { 6 } else { 0 };
        let text_h = if show_text { 12 } else { 0 };
        let total_w = bits.len() + quiet_zone * 2;
        let total_h = bar_height + text_h;

        let mut rects = String::new();
        for (x, w) in build_bar_runs(&bits) {
            let is_guard = x < 3 || (45..50).contains(&x) || x >= 92;
            let h = if is_guard { bar_height + guard_ext } else { bar_height };
            rects.push_str(&format!(
                r#"<rect x="{}" y="0" width="{w}" height="{h}"/>"#,
                x + quiet_zone
            ));
        }

        let text_y = bar_height + 10;
        let text_svg = format!(
            r##"<g font-family="ui-monospace,monospace" font-size="9" font-weight="600" fill="#0F172A"><text x="{}" y="{text_y}" text-anchor="end">{}</text><text x="{}" y="{text_y}" text-anchor="middle">{}</text><text x="{}" y="{text_y}" text-anchor="middle">{}</text></g>"##,
            quiet_zone - 1,
            &ean[0..1],
            quiet_zone + 24,
            &ean[1..7],
            quiet_zone + 71,
            &ean[7..13]
        );

        let svg = format!(
            r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total_w} {total_h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges" role="img" aria-label="Barcode {}"><rect width="{total_w}" height="{total_h}" fill="#FFFFFF"/><g fill="#000000">{rects}</g>{text_svg}</svg>"##,
            esc_xml(&ean)
        );

        return Ok(BarcodeSvgResult {
            svg,
            format: "EAN13".to_string(),
            normalized: ean,
        });
    }

    let sanitized: String = trimmed
        .chars()
        .map(|c| {
            let cp = c as u32;
            if (0x20..=0x7e).contains(&cp) {
                c
            } else {
                '?'
            }
        })
        .collect();
    let bits = encode_code128b_modules(&sanitized)?;
    let text_h = if show_text { 12 } else { 0 };
    let total_w = bits.len() + quiet_zone * 2;
    let total_h = bar_height + text_h;

    let mut rects = String::new();
    for (x, w) in build_bar_runs(&bits) {
        rects.push_str(&format!(
            r#"<rect x="{}" y="0" width="{w}" height="{bar_height}"/>"#,
            x + quiet_zone
        ));
    }

    let text_svg = format!(
        r##"<text x="{}" y="{}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="8.5" font-weight="600" fill="#0F172A">{}</text>"##,
        total_w as f64 / 2.0,
        bar_height + 10,
        esc_xml(&sanitized)
    );

    let svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total_w} {total_h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges" role="img" aria-label="Barcode {}"><rect width="{total_w}" height="{total_h}" fill="#FFFFFF"/><g fill="#000000">{rects}</g>{text_svg}</svg>"##,
        esc_xml(&sanitized)
    );

    Ok(BarcodeSvgResult {
        svg,
        format: "CODE128".to_string(),
        normalized: sanitized,
    })
}

/// Render a barcode as plain text (█ = bar, space = gap) for thermal receipt printing.
pub fn generate_barcode_text(value: &str) -> Result<String, String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Err("Barcode value is required".to_string());
    }

    let bits = if let Some(ean) = normalize_ean13(trimmed) {
        encode_ean13_modules(&ean)
    } else {
        let sanitized: String = trimmed
            .chars()
            .map(|c| {
                let cp = c as u32;
                if (0x20..=0x7e).contains(&cp) {
                    c
                } else {
                    '?'
                }
            })
            .collect();
        encode_code128b_modules(&sanitized)?
    };

    let mut out = String::new();
    for bit in bits.chars() {
        if bit == '1' {
            out.push('█');
        } else {
            out.push(' ');
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ean13_normalization_and_svg() {
        assert_eq!(normalize_ean13("200000000001"), Some("2000000000015".to_string()));
        assert_eq!(normalize_ean13("2000000000015"), Some("2000000000015".to_string()));
        assert_eq!(normalize_ean13("2000000000019"), None);
        let res = generate_barcode_svg("2000000000015").unwrap();
        assert_eq!(res.format, "EAN13");
        assert!(res.svg.contains("<svg"));
    }

    #[test]
    fn code128_fallback_for_sku() {
        let res = generate_barcode_svg("FB-HB8-M8X40").unwrap();
        assert_eq!(res.format, "CODE128");
        assert_eq!(res.normalized, "FB-HB8-M8X40");
        assert!(res.svg.contains("FB-HB8-M8X40"));
    }

    #[test]
    fn barcode_text_renders_bars() {
        let text = generate_barcode_text("INV-Z7K9M2").unwrap();
        // Non-empty, contains bars and gaps
        assert!(!text.is_empty());
        assert!(text.contains('█'));
        assert!(text.contains(' '));
        // EAN13 path produces fixed-length output (95 modules/bits)
        let ean_text = generate_barcode_text("2000000000015").unwrap();
        assert_eq!(ean_text.chars().count(), 95);
    }
}
