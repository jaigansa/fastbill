use qrcode::render::svg;
use qrcode::QrCode;

pub fn generate_qr_svg(text: &str, size_px: u32) -> Result<String, String> {
    if text.trim().is_empty() {
        return Err("QR text is required".to_string());
    }
    let code = QrCode::new(text.as_bytes()).map_err(|e| format!("QR encode error: {e}"))?;
    let svg_str = code
        .render()
        .min_dimensions(size_px, size_px)
        .dark_color(svg::Color("#000000"))
        .light_color(svg::Color("#FFFFFF"))
        .build();
    Ok(svg_str)
}

pub fn generate_qr_label_svg(text: &str) -> Result<String, String> {
    if text.trim().is_empty() {
        return Err("QR text is required".to_string());
    }
    let code = QrCode::new(text.as_bytes()).map_err(|e| format!("QR encode error: {e}"))?;
    let raw = code
        .render()
        .quiet_zone(false)
        .min_dimensions(120, 120)
        .dark_color(svg::Color("#000000"))
        .light_color(svg::Color("#FFFFFF"))
        .build();

    // Strip <?xml ...?> header and replace fixed pixel width/height with responsive attributes
    let without_xml = raw
        .strip_prefix("<?xml version=\"1.0\" standalone=\"yes\"?>")
        .unwrap_or(&raw)
        .trim_start();

    let responsive = if let Some(idx) = without_xml.find("viewBox=") {
        let prefix_end = without_xml.find("width=").unwrap_or(idx);
        format!(
            "{}width=\"100%\" height=\"100%\" preserveAspectRatio=\"xMidYMid meet\" shape-rendering=\"crispEdges\" {}",
            &without_xml[..prefix_end],
            &without_xml[idx..]
        )
    } else {
        without_xml.to_string()
    };
    Ok(responsive)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn label_qr_svg_is_responsive_and_clean() {
        let svg = generate_qr_label_svg("2000000000015").unwrap();
        assert!(svg.starts_with("<svg"));
        assert!(svg.contains("width=\"100%\" height=\"100%\""));
        assert!(svg.contains("viewBox="));
        assert!(svg.contains("shape-rendering=\"crispEdges\""));
    }
}
