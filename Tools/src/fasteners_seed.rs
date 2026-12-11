use crate::db::next_unique_barcode;
use rusqlite::{params, Connection};
use serde::Serialize;
use std::collections::HashMap;

pub struct FastenerItem {
    pub sku: &'static str,
    pub name: &'static str,
    pub category: &'static str,
    pub unit: &'static str,
    pub purchase_price: f64,
    pub sale_price: f64,
    pub low_stock_threshold: f64,
    pub hsn_code: &'static str,
    pub bin_location: &'static str,
    pub icon: &'static str,
    pub initial_stock: f64,
}

#[derive(Debug, Serialize)]
pub struct SeedResult {
    pub inserted: usize,
    pub skipped: usize,
    pub total: usize,
}

pub const FASTENERS_DATASET: &[FastenerItem] = &[
    // --- Hex Bolts (High Tensile 8.8) ---
    FastenerItem { sku: "FB-HB8-M6X20", name: "Hex Bolt HT 8.8 M6 x 20mm", category: "Hex Bolts", unit: "piece", purchase_price: 2.20, sale_price: 4.00, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "A1-01", icon: "bolt", initial_stock: 500.0 },
    FastenerItem { sku: "FB-HB8-M6X30", name: "Hex Bolt HT 8.8 M6 x 30mm", category: "Hex Bolts", unit: "piece", purchase_price: 2.60, sale_price: 5.00, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "A1-02", icon: "bolt", initial_stock: 450.0 },
    FastenerItem { sku: "FB-HB8-M6X50", name: "Hex Bolt HT 8.8 M6 x 50mm", category: "Hex Bolts", unit: "piece", purchase_price: 3.40, sale_price: 6.00, low_stock_threshold: 80.0, hsn_code: "7318", bin_location: "A1-03", icon: "bolt", initial_stock: 300.0 },
    FastenerItem { sku: "FB-HB8-M8X25", name: "Hex Bolt HT 8.8 M8 x 25mm", category: "Hex Bolts", unit: "piece", purchase_price: 4.00, sale_price: 7.00, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "A1-04", icon: "bolt", initial_stock: 500.0 },
    FastenerItem { sku: "FB-HB8-M8X40", name: "Hex Bolt HT 8.8 M8 x 40mm", category: "Hex Bolts", unit: "piece", purchase_price: 5.20, sale_price: 9.00, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "A1-05", icon: "bolt", initial_stock: 400.0 },
    FastenerItem { sku: "FB-HB8-M8X60", name: "Hex Bolt HT 8.8 M8 x 60mm", category: "Hex Bolts", unit: "piece", purchase_price: 6.80, sale_price: 12.00, low_stock_threshold: 60.0, hsn_code: "7318", bin_location: "A1-06", icon: "bolt", initial_stock: 250.0 },
    FastenerItem { sku: "FB-HB8-M10X30", name: "Hex Bolt HT 8.8 M10 x 30mm", category: "Hex Bolts", unit: "piece", purchase_price: 7.50, sale_price: 13.00, low_stock_threshold: 80.0, hsn_code: "7318", bin_location: "A2-01", icon: "bolt", initial_stock: 350.0 },
    FastenerItem { sku: "FB-HB8-M10X50", name: "Hex Bolt HT 8.8 M10 x 50mm", category: "Hex Bolts", unit: "piece", purchase_price: 9.80, sale_price: 16.00, low_stock_threshold: 80.0, hsn_code: "7318", bin_location: "A2-02", icon: "bolt", initial_stock: 300.0 },
    FastenerItem { sku: "FB-HB8-M10X75", name: "Hex Bolt HT 8.8 M10 x 75mm", category: "Hex Bolts", unit: "piece", purchase_price: 12.50, sale_price: 20.00, low_stock_threshold: 50.0, hsn_code: "7318", bin_location: "A2-03", icon: "bolt", initial_stock: 200.0 },
    FastenerItem { sku: "FB-HB8-M12X40", name: "Hex Bolt HT 8.8 M12 x 40mm", category: "Hex Bolts", unit: "piece", purchase_price: 13.00, sale_price: 22.00, low_stock_threshold: 60.0, hsn_code: "7318", bin_location: "A2-04", icon: "bolt", initial_stock: 250.0 },
    FastenerItem { sku: "FB-HB8-M12X65", name: "Hex Bolt HT 8.8 M12 x 65mm", category: "Hex Bolts", unit: "piece", purchase_price: 16.50, sale_price: 28.00, low_stock_threshold: 50.0, hsn_code: "7318", bin_location: "A2-05", icon: "bolt", initial_stock: 200.0 },
    FastenerItem { sku: "FB-HB8-M12X100", name: "Hex Bolt HT 8.8 M12 x 100mm", category: "Hex Bolts", unit: "piece", purchase_price: 22.00, sale_price: 36.00, low_stock_threshold: 40.0, hsn_code: "7318", bin_location: "A2-06", icon: "bolt", initial_stock: 150.0 },
    FastenerItem { sku: "FB-HB8-M16X50", name: "Hex Bolt HT 8.8 M16 x 50mm", category: "Hex Bolts", unit: "piece", purchase_price: 26.00, sale_price: 42.00, low_stock_threshold: 40.0, hsn_code: "7318", bin_location: "A3-01", icon: "bolt", initial_stock: 140.0 },
    FastenerItem { sku: "FB-HB8-M16X80", name: "Hex Bolt HT 8.8 M16 x 80mm", category: "Hex Bolts", unit: "piece", purchase_price: 34.00, sale_price: 55.00, low_stock_threshold: 30.0, hsn_code: "7318", bin_location: "A3-02", icon: "bolt", initial_stock: 100.0 },
    FastenerItem { sku: "FB-HB8-M16X100", name: "Hex Bolt HT 8.8 M16 x 100mm", category: "Hex Bolts", unit: "piece", purchase_price: 40.00, sale_price: 65.00, low_stock_threshold: 25.0, hsn_code: "7318", bin_location: "A3-03", icon: "bolt", initial_stock: 80.0 },

    // --- Hex Bolts (SS304 Stainless) ---
    FastenerItem { sku: "FB-HBSS-M6X25", name: "Hex Bolt SS304 M6 x 25mm", category: "Hex Bolts", unit: "piece", purchase_price: 4.50, sale_price: 8.00, low_stock_threshold: 80.0, hsn_code: "7318", bin_location: "A4-01", icon: "bolt", initial_stock: 300.0 },
    FastenerItem { sku: "FB-HBSS-M8X35", name: "Hex Bolt SS304 M8 x 35mm", category: "Hex Bolts", unit: "piece", purchase_price: 8.50, sale_price: 15.00, low_stock_threshold: 60.0, hsn_code: "7318", bin_location: "A4-02", icon: "bolt", initial_stock: 250.0 },
    FastenerItem { sku: "FB-HBSS-M10X50", name: "Hex Bolt SS304 M10 x 50mm", category: "Hex Bolts", unit: "piece", purchase_price: 16.00, sale_price: 26.00, low_stock_threshold: 50.0, hsn_code: "7318", bin_location: "A4-03", icon: "bolt", initial_stock: 180.0 },
    FastenerItem { sku: "FB-HBSS-M12X60", name: "Hex Bolt SS304 M12 x 60mm", category: "Hex Bolts", unit: "piece", purchase_price: 25.00, sale_price: 40.00, low_stock_threshold: 40.0, hsn_code: "7318", bin_location: "A4-04", icon: "bolt", initial_stock: 120.0 },

    // --- Allen / Socket Head Cap Screws (SHCS 12.9) ---
    FastenerItem { sku: "FB-SHCS-M4X16", name: "Allen Cap Screw 12.9 M4 x 16mm", category: "Allen Screws", unit: "piece", purchase_price: 1.50, sale_price: 3.00, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "B1-01", icon: "screw", initial_stock: 600.0 },
    FastenerItem { sku: "FB-SHCS-M5X20", name: "Allen Cap Screw 12.9 M5 x 20mm", category: "Allen Screws", unit: "piece", purchase_price: 2.00, sale_price: 4.00, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "B1-02", icon: "screw", initial_stock: 500.0 },
    FastenerItem { sku: "FB-SHCS-M6X25", name: "Allen Cap Screw 12.9 M6 x 25mm", category: "Allen Screws", unit: "piece", purchase_price: 3.00, sale_price: 6.00, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "B1-03", icon: "screw", initial_stock: 450.0 },
    FastenerItem { sku: "FB-SHCS-M6X40", name: "Allen Cap Screw 12.9 M6 x 40mm", category: "Allen Screws", unit: "piece", purchase_price: 4.20, sale_price: 8.00, low_stock_threshold: 80.0, hsn_code: "7318", bin_location: "B1-04", icon: "screw", initial_stock: 300.0 },
    FastenerItem { sku: "FB-SHCS-M8X30", name: "Allen Cap Screw 12.9 M8 x 30mm", category: "Allen Screws", unit: "piece", purchase_price: 5.50, sale_price: 10.00, low_stock_threshold: 80.0, hsn_code: "7318", bin_location: "B1-05", icon: "screw", initial_stock: 350.0 },
    FastenerItem { sku: "FB-SHCS-M8X50", name: "Allen Cap Screw 12.9 M8 x 50mm", category: "Allen Screws", unit: "piece", purchase_price: 7.50, sale_price: 14.00, low_stock_threshold: 60.0, hsn_code: "7318", bin_location: "B1-06", icon: "screw", initial_stock: 220.0 },
    FastenerItem { sku: "FB-SHCS-M10X40", name: "Allen Cap Screw 12.9 M10 x 40mm", category: "Allen Screws", unit: "piece", purchase_price: 10.50, sale_price: 18.00, low_stock_threshold: 50.0, hsn_code: "7318", bin_location: "B2-01", icon: "screw", initial_stock: 200.0 },
    FastenerItem { sku: "FB-SHCS-M12X50", name: "Allen Cap Screw 12.9 M12 x 50mm", category: "Allen Screws", unit: "piece", purchase_price: 16.00, sale_price: 26.00, low_stock_threshold: 40.0, hsn_code: "7318", bin_location: "B2-02", icon: "screw", initial_stock: 150.0 },

    // --- Carriage Bolts ---
    FastenerItem { sku: "FB-CB-M6X40", name: "Carriage Bolt GI M6 x 40mm", category: "Carriage Bolts", unit: "piece", purchase_price: 3.20, sale_price: 6.00, low_stock_threshold: 60.0, hsn_code: "7318", bin_location: "B3-01", icon: "bolt", initial_stock: 250.0 },
    FastenerItem { sku: "FB-CB-M8X50", name: "Carriage Bolt GI M8 x 50mm", category: "Carriage Bolts", unit: "piece", purchase_price: 5.50, sale_price: 10.00, low_stock_threshold: 60.0, hsn_code: "7318", bin_location: "B3-02", icon: "bolt", initial_stock: 200.0 },
    FastenerItem { sku: "FB-CB-M10X75", name: "Carriage Bolt GI M10 x 75mm", category: "Carriage Bolts", unit: "piece", purchase_price: 10.00, sale_price: 18.00, low_stock_threshold: 40.0, hsn_code: "7318", bin_location: "B3-03", icon: "bolt", initial_stock: 150.0 },

    // --- Anchor & Wedge Bolts ---
    FastenerItem { sku: "FB-ANC-M8X75", name: "Wedge Anchor Bolt M8 x 75mm", category: "Anchor Bolts", unit: "piece", purchase_price: 14.00, sale_price: 24.00, low_stock_threshold: 50.0, hsn_code: "7318", bin_location: "C1-01", icon: "bolt", initial_stock: 200.0 },
    FastenerItem { sku: "FB-ANC-M10X100", name: "Wedge Anchor Bolt M10 x 100mm", category: "Anchor Bolts", unit: "piece", purchase_price: 22.00, sale_price: 36.00, low_stock_threshold: 40.0, hsn_code: "7318", bin_location: "C1-02", icon: "bolt", initial_stock: 180.0 },
    FastenerItem { sku: "FB-ANC-M12X110", name: "Wedge Anchor Bolt M12 x 110mm", category: "Anchor Bolts", unit: "piece", purchase_price: 34.00, sale_price: 55.00, low_stock_threshold: 30.0, hsn_code: "7318", bin_location: "C1-03", icon: "bolt", initial_stock: 120.0 },
    FastenerItem { sku: "FB-ANC-M16X140", name: "Wedge Anchor Bolt M16 x 140mm", category: "Anchor Bolts", unit: "piece", purchase_price: 62.00, sale_price: 95.00, low_stock_threshold: 20.0, hsn_code: "7318", bin_location: "C1-04", icon: "bolt", initial_stock: 80.0 },
    FastenerItem { sku: "FB-SLV-M8X65", name: "Sleeve Anchor Fastener M8 x 65mm", category: "Anchor Bolts", unit: "piece", purchase_price: 11.00, sale_price: 18.00, low_stock_threshold: 50.0, hsn_code: "7318", bin_location: "C1-05", icon: "bolt", initial_stock: 220.0 },
    FastenerItem { sku: "FB-SLV-M10X80", name: "Sleeve Anchor Fastener M10 x 80mm", category: "Anchor Bolts", unit: "piece", purchase_price: 17.00, sale_price: 28.00, low_stock_threshold: 40.0, hsn_code: "7318", bin_location: "C1-06", icon: "bolt", initial_stock: 160.0 },

    // --- Nuts (Hex, Nylock, Flange, Wing, Dome) ---
    FastenerItem { sku: "FB-HN-M4", name: "Hex Nut MS Zinc M4", category: "Nuts", unit: "piece", purchase_price: 0.40, sale_price: 1.00, low_stock_threshold: 200.0, hsn_code: "7318", bin_location: "D1-01", icon: "nut", initial_stock: 1500.0 },
    FastenerItem { sku: "FB-HN-M5", name: "Hex Nut MS Zinc M5", category: "Nuts", unit: "piece", purchase_price: 0.50, sale_price: 1.00, low_stock_threshold: 200.0, hsn_code: "7318", bin_location: "D1-02", icon: "nut", initial_stock: 1500.0 },
    FastenerItem { sku: "FB-HN-M6", name: "Hex Nut MS Zinc M6", category: "Nuts", unit: "piece", purchase_price: 0.80, sale_price: 2.00, low_stock_threshold: 200.0, hsn_code: "7318", bin_location: "D1-03", icon: "nut", initial_stock: 1200.0 },
    FastenerItem { sku: "FB-HN-M8", name: "Hex Nut MS Zinc M8", category: "Nuts", unit: "piece", purchase_price: 1.50, sale_price: 3.00, low_stock_threshold: 200.0, hsn_code: "7318", bin_location: "D1-04", icon: "nut", initial_stock: 1000.0 },
    FastenerItem { sku: "FB-HN-M10", name: "Hex Nut MS Zinc M10", category: "Nuts", unit: "piece", purchase_price: 2.50, sale_price: 5.00, low_stock_threshold: 150.0, hsn_code: "7318", bin_location: "D1-05", icon: "nut", initial_stock: 800.0 },
    FastenerItem { sku: "FB-HN-M12", name: "Hex Nut MS Zinc M12", category: "Nuts", unit: "piece", purchase_price: 4.20, sale_price: 8.00, low_stock_threshold: 120.0, hsn_code: "7318", bin_location: "D1-06", icon: "nut", initial_stock: 600.0 },
    FastenerItem { sku: "FB-HN-M16", name: "Hex Nut MS Zinc M16", category: "Nuts", unit: "piece", purchase_price: 8.50, sale_price: 15.00, low_stock_threshold: 80.0, hsn_code: "7318", bin_location: "D1-07", icon: "nut", initial_stock: 350.0 },
    FastenerItem { sku: "FB-HNSS-M8", name: "Hex Nut SS304 M8", category: "Nuts", unit: "piece", purchase_price: 3.00, sale_price: 6.00, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "D2-01", icon: "nut", initial_stock: 500.0 },
    FastenerItem { sku: "FB-HNSS-M10", name: "Hex Nut SS304 M10", category: "Nuts", unit: "piece", purchase_price: 5.20, sale_price: 10.00, low_stock_threshold: 80.0, hsn_code: "7318", bin_location: "D2-02", icon: "nut", initial_stock: 400.0 },
    FastenerItem { sku: "FB-NYL-M6", name: "Nylock Lock Nut M6", category: "Nuts", unit: "piece", purchase_price: 1.40, sale_price: 3.00, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "D2-03", icon: "nut", initial_stock: 600.0 },
    FastenerItem { sku: "FB-NYL-M8", name: "Nylock Lock Nut M8", category: "Nuts", unit: "piece", purchase_price: 2.20, sale_price: 4.00, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "D2-04", icon: "nut", initial_stock: 500.0 },
    FastenerItem { sku: "FB-NYL-M10", name: "Nylock Lock Nut M10", category: "Nuts", unit: "piece", purchase_price: 3.80, sale_price: 7.00, low_stock_threshold: 80.0, hsn_code: "7318", bin_location: "D2-05", icon: "nut", initial_stock: 400.0 },
    FastenerItem { sku: "FB-NYL-M12", name: "Nylock Lock Nut M12", category: "Nuts", unit: "piece", purchase_price: 6.00, sale_price: 11.00, low_stock_threshold: 60.0, hsn_code: "7318", bin_location: "D2-06", icon: "nut", initial_stock: 300.0 },
    FastenerItem { sku: "FB-FLN-M6", name: "Serrated Flange Nut M6", category: "Nuts", unit: "piece", purchase_price: 1.60, sale_price: 3.50, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "D3-01", icon: "nut", initial_stock: 400.0 },
    FastenerItem { sku: "FB-FLN-M8", name: "Serrated Flange Nut M8", category: "Nuts", unit: "piece", purchase_price: 2.60, sale_price: 5.00, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "D3-02", icon: "nut", initial_stock: 350.0 },
    FastenerItem { sku: "FB-WNG-M6", name: "Wing Nut MS Zinc M6", category: "Nuts", unit: "piece", purchase_price: 3.00, sale_price: 6.00, low_stock_threshold: 50.0, hsn_code: "7318", bin_location: "D3-03", icon: "nut", initial_stock: 200.0 },
    FastenerItem { sku: "FB-WNG-M8", name: "Wing Nut MS Zinc M8", category: "Nuts", unit: "piece", purchase_price: 4.50, sale_price: 8.00, low_stock_threshold: 50.0, hsn_code: "7318", bin_location: "D3-04", icon: "nut", initial_stock: 180.0 },

    // --- Washers (Flat, Spring Lock, Fender) ---
    FastenerItem { sku: "FB-FW-M5", name: "Flat Washer MS Zinc M5", category: "Washers", unit: "piece", purchase_price: 0.25, sale_price: 1.00, low_stock_threshold: 250.0, hsn_code: "7318", bin_location: "E1-01", icon: "washer", initial_stock: 2000.0 },
    FastenerItem { sku: "FB-FW-M6", name: "Flat Washer MS Zinc M6", category: "Washers", unit: "piece", purchase_price: 0.35, sale_price: 1.00, low_stock_threshold: 250.0, hsn_code: "7318", bin_location: "E1-02", icon: "washer", initial_stock: 2000.0 },
    FastenerItem { sku: "FB-FW-M8", name: "Flat Washer MS Zinc M8", category: "Washers", unit: "piece", purchase_price: 0.60, sale_price: 1.50, low_stock_threshold: 200.0, hsn_code: "7318", bin_location: "E1-03", icon: "washer", initial_stock: 1500.0 },
    FastenerItem { sku: "FB-FW-M10", name: "Flat Washer MS Zinc M10", category: "Washers", unit: "piece", purchase_price: 1.00, sale_price: 2.00, low_stock_threshold: 200.0, hsn_code: "7318", bin_location: "E1-04", icon: "washer", initial_stock: 1200.0 },
    FastenerItem { sku: "FB-FW-M12", name: "Flat Washer MS Zinc M12", category: "Washers", unit: "piece", purchase_price: 1.60, sale_price: 3.00, low_stock_threshold: 150.0, hsn_code: "7318", bin_location: "E1-05", icon: "washer", initial_stock: 900.0 },
    FastenerItem { sku: "FB-FW-M16", name: "Flat Washer MS Zinc M16", category: "Washers", unit: "piece", purchase_price: 3.00, sale_price: 5.00, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "E1-06", icon: "washer", initial_stock: 500.0 },
    FastenerItem { sku: "FB-SW-M6", name: "Spring Lock Washer M6", category: "Washers", unit: "piece", purchase_price: 0.45, sale_price: 1.00, low_stock_threshold: 200.0, hsn_code: "7318", bin_location: "E2-01", icon: "washer", initial_stock: 1500.0 },
    FastenerItem { sku: "FB-SW-M8", name: "Spring Lock Washer M8", category: "Washers", unit: "piece", purchase_price: 0.75, sale_price: 1.50, low_stock_threshold: 200.0, hsn_code: "7318", bin_location: "E2-02", icon: "washer", initial_stock: 1200.0 },
    FastenerItem { sku: "FB-SW-M10", name: "Spring Lock Washer M10", category: "Washers", unit: "piece", purchase_price: 1.20, sale_price: 2.50, low_stock_threshold: 150.0, hsn_code: "7318", bin_location: "E2-03", icon: "washer", initial_stock: 1000.0 },
    FastenerItem { sku: "FB-SW-M12", name: "Spring Lock Washer M12", category: "Washers", unit: "piece", purchase_price: 1.90, sale_price: 3.50, low_stock_threshold: 120.0, hsn_code: "7318", bin_location: "E2-04", icon: "washer", initial_stock: 700.0 },
    FastenerItem { sku: "FB-FNW-M6", name: "Fender / Penny Washer M6 x 25mm", category: "Washers", unit: "piece", purchase_price: 1.10, sale_price: 2.50, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "E2-05", icon: "washer", initial_stock: 500.0 },
    FastenerItem { sku: "FB-FNW-M8", name: "Fender / Penny Washer M8 x 30mm", category: "Washers", unit: "piece", purchase_price: 1.80, sale_price: 3.50, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "E2-06", icon: "washer", initial_stock: 450.0 },

    // --- Machine Screws ---
    FastenerItem { sku: "FB-MS-M3X12", name: "Pan Head Machine Screw M3 x 12mm", category: "Machine Screws", unit: "piece", purchase_price: 0.60, sale_price: 1.50, low_stock_threshold: 150.0, hsn_code: "7318", bin_location: "F1-01", icon: "screw", initial_stock: 800.0 },
    FastenerItem { sku: "FB-MS-M4X16", name: "Pan Head Machine Screw M4 x 16mm", category: "Machine Screws", unit: "piece", purchase_price: 0.80, sale_price: 2.00, low_stock_threshold: 150.0, hsn_code: "7318", bin_location: "F1-02", icon: "screw", initial_stock: 800.0 },
    FastenerItem { sku: "FB-MS-M5X20", name: "Pan Head Machine Screw M5 x 20mm", category: "Machine Screws", unit: "piece", purchase_price: 1.20, sale_price: 2.50, low_stock_threshold: 120.0, hsn_code: "7318", bin_location: "F1-03", icon: "screw", initial_stock: 600.0 },
    FastenerItem { sku: "FB-MS-M6X25", name: "CSK Phillips Machine Screw M6 x 25mm", category: "Machine Screws", unit: "piece", purchase_price: 1.80, sale_price: 3.50, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "F1-04", icon: "screw", initial_stock: 500.0 },
    FastenerItem { sku: "FB-BRS-M4X20", name: "Brass Machine Screw M4 x 20mm", category: "Machine Screws", unit: "piece", purchase_price: 3.50, sale_price: 6.00, low_stock_threshold: 80.0, hsn_code: "7415", bin_location: "F1-05", icon: "screw", initial_stock: 300.0 },

    // --- Self-Tapping, Drywall, Wood & SDS Screws ---
    FastenerItem { sku: "FB-DW-6X25", name: "Drywall Gypsum Screw #6 x 25mm", category: "Self-Tapping & Wood Screws", unit: "piece", purchase_price: 0.55, sale_price: 1.50, low_stock_threshold: 250.0, hsn_code: "7318", bin_location: "F2-01", icon: "screw", initial_stock: 2000.0 },
    FastenerItem { sku: "FB-DW-6X38", name: "Drywall Gypsum Screw #6 x 38mm", category: "Self-Tapping & Wood Screws", unit: "piece", purchase_price: 0.75, sale_price: 2.00, low_stock_threshold: 250.0, hsn_code: "7318", bin_location: "F2-02", icon: "screw", initial_stock: 1800.0 },
    FastenerItem { sku: "FB-DW-8X50", name: "Drywall Gypsum Screw #8 x 50mm", category: "Self-Tapping & Wood Screws", unit: "piece", purchase_price: 1.10, sale_price: 2.50, low_stock_threshold: 200.0, hsn_code: "7318", bin_location: "F2-03", icon: "screw", initial_stock: 1200.0 },
    FastenerItem { sku: "FB-WD-8X25", name: "CSK Wood Screw #8 x 25mm", category: "Self-Tapping & Wood Screws", unit: "piece", purchase_price: 0.80, sale_price: 2.00, low_stock_threshold: 200.0, hsn_code: "7318", bin_location: "F2-04", icon: "screw", initial_stock: 1500.0 },
    FastenerItem { sku: "FB-WD-8X38", name: "CSK Wood Screw #8 x 38mm", category: "Self-Tapping & Wood Screws", unit: "piece", purchase_price: 1.10, sale_price: 2.50, low_stock_threshold: 200.0, hsn_code: "7318", bin_location: "F2-05", icon: "screw", initial_stock: 1200.0 },
    FastenerItem { sku: "FB-WD-10X50", name: "CSK Wood Screw #10 x 50mm", category: "Self-Tapping & Wood Screws", unit: "piece", purchase_price: 1.70, sale_price: 3.50, low_stock_threshold: 150.0, hsn_code: "7318", bin_location: "F2-06", icon: "screw", initial_stock: 800.0 },
    FastenerItem { sku: "FB-SDS-12X25", name: "Self-Drilling Hex Screw 12 x 25mm", category: "Self-Tapping & Wood Screws", unit: "piece", purchase_price: 1.90, sale_price: 4.00, low_stock_threshold: 150.0, hsn_code: "7318", bin_location: "F3-01", icon: "screw", initial_stock: 900.0 },
    FastenerItem { sku: "FB-SDS-12X50", name: "Self-Drilling Roofing Screw 12 x 50mm", category: "Self-Tapping & Wood Screws", unit: "piece", purchase_price: 3.20, sale_price: 6.00, low_stock_threshold: 150.0, hsn_code: "7318", bin_location: "F3-02", icon: "screw", initial_stock: 800.0 },
    FastenerItem { sku: "FB-ST-8X19", name: "SS Self-Tapping Pan Screw #8 x 19mm", category: "Self-Tapping & Wood Screws", unit: "piece", purchase_price: 1.50, sale_price: 3.00, low_stock_threshold: 150.0, hsn_code: "7318", bin_location: "F3-03", icon: "screw", initial_stock: 700.0 },

    // --- Threaded Rods (1 Meter) ---
    FastenerItem { sku: "FB-TR-M6X1M", name: "Threaded Rod GI M6 x 1 Meter", category: "Threaded Rods", unit: "piece", purchase_price: 32.00, sale_price: 55.00, low_stock_threshold: 20.0, hsn_code: "7318", bin_location: "G1-01", icon: "bolt", initial_stock: 60.0 },
    FastenerItem { sku: "FB-TR-M8X1M", name: "Threaded Rod GI M8 x 1 Meter", category: "Threaded Rods", unit: "piece", purchase_price: 52.00, sale_price: 85.00, low_stock_threshold: 20.0, hsn_code: "7318", bin_location: "G1-02", icon: "bolt", initial_stock: 60.0 },
    FastenerItem { sku: "FB-TR-M10X1M", name: "Threaded Rod GI M10 x 1 Meter", category: "Threaded Rods", unit: "piece", purchase_price: 78.00, sale_price: 125.00, low_stock_threshold: 15.0, hsn_code: "7318", bin_location: "G1-03", icon: "bolt", initial_stock: 45.0 },
    FastenerItem { sku: "FB-TR-M12X1M", name: "Threaded Rod GI M12 x 1 Meter", category: "Threaded Rods", unit: "piece", purchase_price: 110.00, sale_price: 175.00, low_stock_threshold: 15.0, hsn_code: "7318", bin_location: "G1-04", icon: "bolt", initial_stock: 40.0 },
    FastenerItem { sku: "FB-TR-M16X1M", name: "Threaded Rod GI M16 x 1 Meter", category: "Threaded Rods", unit: "piece", purchase_price: 195.00, sale_price: 295.00, low_stock_threshold: 10.0, hsn_code: "7318", bin_location: "G1-05", icon: "bolt", initial_stock: 25.0 },
    FastenerItem { sku: "FB-TRSS-M10X1M", name: "Threaded Rod SS304 M10 x 1 Meter", category: "Threaded Rods", unit: "piece", purchase_price: 220.00, sale_price: 340.00, low_stock_threshold: 10.0, hsn_code: "7318", bin_location: "G1-06", icon: "bolt", initial_stock: 20.0 },

    // --- Rivets & Circlips ---
    FastenerItem { sku: "FB-RV-3.2X10", name: "Blind Pop Rivet Alu 3.2 x 10mm", category: "Rivets & Circlips", unit: "piece", purchase_price: 0.65, sale_price: 1.50, low_stock_threshold: 200.0, hsn_code: "7616", bin_location: "H1-01", icon: "bolt", initial_stock: 1000.0 },
    FastenerItem { sku: "FB-RV-4.0X12", name: "Blind Pop Rivet Alu 4.0 x 12mm", category: "Rivets & Circlips", unit: "piece", purchase_price: 0.90, sale_price: 2.00, low_stock_threshold: 200.0, hsn_code: "7616", bin_location: "H1-02", icon: "bolt", initial_stock: 1000.0 },
    FastenerItem { sku: "FB-RV-4.8X16", name: "Blind Pop Rivet Alu 4.8 x 16mm", category: "Rivets & Circlips", unit: "piece", purchase_price: 1.40, sale_price: 3.00, low_stock_threshold: 150.0, hsn_code: "7616", bin_location: "H1-03", icon: "bolt", initial_stock: 700.0 },
    FastenerItem { sku: "FB-CRC-12EXT", name: "External Circlip 12mm", category: "Rivets & Circlips", unit: "piece", purchase_price: 1.20, sale_price: 3.00, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "H1-04", icon: "washer", initial_stock: 400.0 },
    FastenerItem { sku: "FB-CRC-20EXT", name: "External Circlip 20mm", category: "Rivets & Circlips", unit: "piece", purchase_price: 1.80, sale_price: 4.00, low_stock_threshold: 100.0, hsn_code: "7318", bin_location: "H1-05", icon: "washer", initial_stock: 350.0 },

    // --- Wall Plugs & Bulk Packs ---
    FastenerItem { sku: "FB-WP-6MM", name: "Nylon Wall Plug Fischer-Type 6mm", category: "Wall Plugs", unit: "piece", purchase_price: 0.45, sale_price: 1.00, low_stock_threshold: 200.0, hsn_code: "3926", bin_location: "H2-01", icon: "screw", initial_stock: 1500.0 },
    FastenerItem { sku: "FB-WP-8MM", name: "Nylon Wall Plug Fischer-Type 8mm", category: "Wall Plugs", unit: "piece", purchase_price: 0.70, sale_price: 1.50, low_stock_threshold: 200.0, hsn_code: "3926", bin_location: "H2-02", icon: "screw", initial_stock: 1200.0 },
    FastenerItem { sku: "FB-WP-10MM", name: "Nylon Wall Plug Fischer-Type 10mm", category: "Wall Plugs", unit: "piece", purchase_price: 1.20, sale_price: 2.50, low_stock_threshold: 150.0, hsn_code: "3926", bin_location: "H2-03", icon: "screw", initial_stock: 800.0 },
    FastenerItem { sku: "FB-KG-MIXBOLT", name: "Assorted MS Bolt & Nut Mix (Bulk)", category: "Bulk Weight", unit: "kg", purchase_price: 135.00, sale_price: 190.00, low_stock_threshold: 10.0, hsn_code: "7318", bin_location: "J1-01", icon: "bolt", initial_stock: 50.0 },
    FastenerItem { sku: "FB-KG-NAIL2", name: "MS Wire Nail 2 inch (Bulk)", category: "Bulk Weight", unit: "kg", purchase_price: 95.00, sale_price: 140.00, low_stock_threshold: 15.0, hsn_code: "7317", bin_location: "J1-02", icon: "screw", initial_stock: 80.0 },
    FastenerItem { sku: "FB-KG-NAIL3", name: "MS Wire Nail 3 inch (Bulk)", category: "Bulk Weight", unit: "kg", purchase_price: 95.00, sale_price: 140.00, low_stock_threshold: 15.0, hsn_code: "7317", bin_location: "J1-03", icon: "screw", initial_stock: 75.0 },

    // --- Heavy Metric M20 / M24 ---
    FastenerItem { sku: "FB-HB8-M20X75", name: "Hex Bolt HT 8.8 M20 x 75mm", category: "Hex Bolts", unit: "piece", purchase_price: 55.00, sale_price: 88.00, low_stock_threshold: 20.0, hsn_code: "7318", bin_location: "A3-04", icon: "bolt", initial_stock: 80.0 },
    FastenerItem { sku: "FB-HB8-M20X100", name: "Hex Bolt HT 8.8 M20 x 100mm", category: "Hex Bolts", unit: "piece", purchase_price: 68.00, sale_price: 110.00, low_stock_threshold: 15.0, hsn_code: "7318", bin_location: "A3-05", icon: "bolt", initial_stock: 60.0 },
    FastenerItem { sku: "FB-HB8-M24X100", name: "Hex Bolt HT 8.8 M24 x 100mm", category: "Hex Bolts", unit: "piece", purchase_price: 105.00, sale_price: 165.00, low_stock_threshold: 10.0, hsn_code: "7318", bin_location: "A3-06", icon: "bolt", initial_stock: 40.0 },
    FastenerItem { sku: "FB-HN-M20", name: "Hex Nut MS Zinc M20", category: "Nuts", unit: "piece", purchase_price: 16.00, sale_price: 28.00, low_stock_threshold: 40.0, hsn_code: "7318", bin_location: "D1-08", icon: "nut", initial_stock: 200.0 },
    FastenerItem { sku: "FB-HN-M24", name: "Hex Nut MS Zinc M24", category: "Nuts", unit: "piece", purchase_price: 28.00, sale_price: 46.00, low_stock_threshold: 25.0, hsn_code: "7318", bin_location: "D1-09", icon: "nut", initial_stock: 120.0 },
    FastenerItem { sku: "FB-FW-M20", name: "Flat Washer MS Zinc M20", category: "Washers", unit: "piece", purchase_price: 5.50, sale_price: 10.00, low_stock_threshold: 60.0, hsn_code: "7318", bin_location: "E1-07", icon: "washer", initial_stock: 300.0 },
    FastenerItem { sku: "FB-FW-M24", name: "Flat Washer MS Zinc M24", category: "Washers", unit: "piece", purchase_price: 9.00, sale_price: 16.00, low_stock_threshold: 40.0, hsn_code: "7318", bin_location: "E1-08", icon: "washer", initial_stock: 200.0 },

    // --- Specialty Bolts & Clamps (U-Bolt, J-Bolt, Eye Bolt, Cotter Pin, Hose Clamp) ---
    FastenerItem { sku: "FB-UB-M8X50", name: "U-Bolt GI Pipe Clamp M8 x 50mm (2 inch)", category: "Specialty Bolts", unit: "piece", purchase_price: 24.00, sale_price: 42.00, low_stock_threshold: 25.0, hsn_code: "7318", bin_location: "K1-01", icon: "bolt", initial_stock: 100.0 },
    FastenerItem { sku: "FB-UB-M10X75", name: "U-Bolt GI Pipe Clamp M10 x 75mm (3 inch)", category: "Specialty Bolts", unit: "piece", purchase_price: 38.00, sale_price: 65.00, low_stock_threshold: 20.0, hsn_code: "7318", bin_location: "K1-02", icon: "bolt", initial_stock: 80.0 },
    FastenerItem { sku: "FB-JB-M8X100", name: "Foundation J-Bolt GI M8 x 100mm", category: "Specialty Bolts", unit: "piece", purchase_price: 18.00, sale_price: 32.00, low_stock_threshold: 30.0, hsn_code: "7318", bin_location: "K1-03", icon: "bolt", initial_stock: 120.0 },
    FastenerItem { sku: "FB-EB-M10", name: "Lifting Eye Bolt Forged M10", category: "Specialty Bolts", unit: "piece", purchase_price: 48.00, sale_price: 80.00, low_stock_threshold: 15.0, hsn_code: "7318", bin_location: "K1-04", icon: "bolt", initial_stock: 60.0 },
    FastenerItem { sku: "FB-EB-M12", name: "Lifting Eye Bolt Forged M12", category: "Specialty Bolts", unit: "piece", purchase_price: 65.00, sale_price: 110.00, low_stock_threshold: 15.0, hsn_code: "7318", bin_location: "K1-05", icon: "bolt", initial_stock: 50.0 },
    FastenerItem { sku: "FB-CP-3X30", name: "Split Cotter Pin GI 3.2 x 30mm", category: "Rivets & Circlips", unit: "piece", purchase_price: 0.90, sale_price: 2.00, low_stock_threshold: 150.0, hsn_code: "7318", bin_location: "H1-06", icon: "screw", initial_stock: 600.0 },
    FastenerItem { sku: "FB-HC-16X25", name: "SS Worm-Drive Hose Clamp 16-25mm", category: "Clamps", unit: "piece", purchase_price: 12.00, sale_price: 22.00, low_stock_threshold: 40.0, hsn_code: "7326", bin_location: "K2-01", icon: "washer", initial_stock: 200.0 },
    FastenerItem { sku: "FB-HC-25X40", name: "SS Worm-Drive Hose Clamp 25-40mm", category: "Clamps", unit: "piece", purchase_price: 16.00, sale_price: 28.00, low_stock_threshold: 40.0, hsn_code: "7326", bin_location: "K2-02", icon: "washer", initial_stock: 180.0 },
];

pub fn seed_fasteners_dataset(conn: &mut Connection) -> Result<SeedResult, String> {
    let mut unit_map: HashMap<String, i64> = HashMap::new();
    {
        let mut stmt = conn
            .prepare("SELECT id, name FROM units")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))
            .map_err(|e| e.to_string())?;
        for r in rows {
            let (id, name) = r.map_err(|e| e.to_string())?;
            unit_map.insert(name.to_lowercase(), id);
        }
    }

    let total = FASTENERS_DATASET.len();
    let mut inserted = 0usize;
    let mut skipped = 0usize;

    let tx = conn.transaction().map_err(|e| e.to_string())?;
    for item in FASTENERS_DATASET {
        let unit_id = *unit_map
            .get(&item.unit.to_lowercase())
            .or_else(|| unit_map.get("piece"))
            .unwrap_or(&1);

        let exists: bool = tx
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM products WHERE sku = ?1)",
                params![item.sku],
                |r| r.get(0),
            )
            .unwrap_or(false);
        if exists {
            skipped += 1;
            continue;
        }

        let barcode = next_unique_barcode(&tx, None)?;
        let changes = tx
            .execute(
                "INSERT OR IGNORE INTO products (sku, barcode, name, category, unit_id, purchase_price, sale_price, low_stock_threshold, hsn_code, bin_location, icon, active) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 1)",
                params![
                    item.sku,
                    barcode,
                    item.name,
                    item.category,
                    unit_id,
                    item.purchase_price,
                    item.sale_price,
                    item.low_stock_threshold,
                    item.hsn_code,
                    item.bin_location,
                    item.icon,
                ],
            )
            .map_err(|e| e.to_string())?;

        if changes > 0 {
            let pid = tx.last_insert_rowid();
            tx.execute(
                "INSERT OR IGNORE INTO stock (product_id, quantity, updated_at) VALUES (?1, ?2, datetime('now'))",
                params![pid, item.initial_stock],
            )
            .map_err(|e| e.to_string())?;
            tx.execute(
                "INSERT INTO stock_movements (product_id, change_qty, reason, reference_id) VALUES (?1, ?2, 'seed', 'fasteners-catalog')",
                params![pid, item.initial_stock],
            )
            .map_err(|e| e.to_string())?;
            inserted += 1;
        } else {
            skipped += 1;
        }
    }
    tx.commit().map_err(|e| e.to_string())?;

    Ok(SeedResult {
        inserted,
        skipped,
        total,
    })
}
