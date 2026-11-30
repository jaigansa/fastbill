# HSN Codes — Hardware & Fasteners (Tamil Nadu, GST)

Copy these HSN codes into the `hsn_code` field of your products in FastBill.

## Chapter 73 — Articles of Iron or Steel

| HSN Code | Description | Typical GST |
|----------|-------------|-------------|
| 7318 | Screws, bolts, nuts, washers, rivets, cotters, cotter-pins, screws (iron/steel) | 18% |
| 7319 | Sewing needles, knitting needles, bodkins, crochet hooks, embroidery stilettos (iron/steel) | 18% |
| 7320 | Springs and leaves for springs (iron/steel) | 18% |
| 7326 | Other articles of iron or steel (brackets, anchors, clamps, fasteners not elsewhere classified) | 18% |

## Chapter 83 — Miscellaneous Articles of Base Metal

| HSN Code | Description | Typical GST |
|----------|-------------|-------------|
| 8301 | Padlocks, locks (key, combination, electrically operated), keys | 18% |
| 8302 | Hinges, castors, mountings, fittings (base metal), hat-racks, hat-pegs, brackets | 18% |
| 8303 | Armoured safes, strong-boxes, doors, safe deposit lockers (base metal) | 18% |
| 8306 | Bells, gongs, non-electric (base metal) | 18% |

## Chapter 39 — Plastics

| HSN Code | Description | Typical GST |
|----------|-------------|-------------|
| 3917 | Plastic tubes, pipes, hoses, fittings | 18% |
| 3923 | Plastic boxes, cases, crates, containers | 18% |

## Chapter 68 — Stone, Plaster, Cement, Asbestos, Mica

| HSN Code | Description | Typical GST |
|----------|-------------|-------------|
| 6804 | Millstones, grindstones, grinding wheels, abrasives | 18% |

## Chapter 85 — Electrical Machinery

| HSN Code | Description | Typical GST |
|----------|-------------|-------------|
| 8536 | Electrical switches, sockets, plugs (for circuits ≤ 1000V) | 18% |
| 8544 | Insulated wire, cable (electric) | 18% |

## Common Fastener Items & Suggested HSN

| Item | Suggested HSN | Unit |
|------|-------------|------|
| M6 x 20mm SS Bolt | 7318 | piece |
| M6 Nut (SS) | 7318 | piece |
| M6 Washer (SS) | 7318 | piece |
| Wood Screw 3" | 7318 | piece |
| SS Hinge 3 inch | 8302 | piece |
| Padlock 40mm | 8301 | piece |
| Door Handle (SS) | 8302 | piece |
| PVC Pipe 1 inch | 3917 | meter |
| Electrical Wire 1.5mm | 8544 | meter |
| Welding Rod | 8311 | kg |

---

## How to add HSN in FastBill

When adding a product in the POS or directly in the database:

```sql
INSERT INTO products (sku, name, category, unit_id, sale_price, hsn_code, bin_location, low_stock_threshold)
VALUES ('BOLT-M6-20-SS', 'M6 x 20mm SS Bolt', 'Fasteners', 2, 12.00, '7318', 'Aisle 3 Shelf B', 50);
```

GST rate defaults to 18% for most hardware. Set `gst_enabled = true` in config.toml once you have your GSTIN, and invoices will show CGST + SGST split for Tamil Nadu intrastate sales.
