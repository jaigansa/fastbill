---
name: fastbill-thermal-printing
description: "Configure, troubleshoot, and format 80mm/58mm ESC/POS thermal receipt printing on Arch Linux (direct /dev/usb/lp* or CUPS -o raw) for FastBill and similar POS apps."
---

# FastBill Thermal Printing Skill

Practical guide and implementation checklist for reliable 80mm / 58mm thermal receipt printing on Linux (verified on Arch Linux with Everycom EC-901C / STMicroelectronics `0456:0808`).

---

## 1. Core Principle: Send Raw ESC/POS, Not Raster Graphics

Most POS receipt printers (Everycom EC-901C, Epson TM-T20/T88, generic 58mm/80mm USB thermal printers) speak **ESC/POS** natively.

- **Do not rely on Windows `.exe` drivers** — they do not run on Linux.
- **Avoid mismatched CUPS raster PPDs** (for example, `xprinter-cups` filters `rastertosnailep-xprinter` / `rastertosnailtspl-xprinter` on non-Xprinter hardware). When browser `window.print()` sends PDF/raster through an incompatible filter, the printer dumps raw bitmap/control bytes as garbled CP437 text (`C ó p`, `■`, etc.).
- **Use raw ESC/POS text instead:**
  - Via **CUPS raw queue**: `lp -d <queue> -o raw` (bypasses CUPS filters; no `/dev/usb/lp*` group setup needed).
  - Via **direct USB node**: write directly to `/dev/usb/lp0` (requires `lp` group membership: `sudo usermod -aG lp $USER`).
  - Keep **browser `window.print()`** only as a PDF/fallback when no thermal printer is selected.

---

## 2. Device Discovery & Quick Hardware Test

Check USB device nodes and CUPS queues:

```bash
ls -la /dev/usb/lp*
lpstat -e
```

Test raw ESC/POS directly from terminal before blaming app code:

```bash
# Via CUPS queue (recommended, bypasses PPD filters)
printf '\x1b\x40Hello FastBill\n- - - - - - - - - - - - - - - - - - - - - - - - \n\n\n\n\n\n\n\x1d\x56\x00' | lp -d Everycom_EC901C -o raw

# Or direct USB device (if user is in lp group)
printf '\x1b\x40Hello FastBill\n\n\n\n\n\n\n\x1d\x56\x00' > /dev/usb/lp0
```

If CUPS browser printing is ever needed for other apps, switch the queue PPD in `http://localhost:631` from `xprinter-cups` to **Generic → Generic Text-Only Printer** or an **Epson ESC/POS** profile.

---

## 3. Implementation (Rust)

- `Tools/src/receipt.rs` — receipt text layout (sales + purchase/restock receipts), wrapping, totals, date formatting.
- `Tools/src/hardware.rs` — ESC/POS payload framing, raw printer dispatch (`/dev/usb/lp*` or `lp -o raw`), printer discovery.
- `Tools/src/barcode.rs` — barcode SVG/text generation; receipt text includes barcode art/value used by ESC/POS native-barcode detection.
- `Tools/src/server.rs` — `/api/printers`, `/api/printer`, `/api/print`, and sale receipt generation.

---

## 4. ESC/POS Payload Framing & Thermal Hardware Quirks

Implemented in `Tools/src/hardware.rs` (`build_escpos_payload`, `append_escpos_code128`, `print_escpos_receipt`):

### A. ASCII Sanitization
- Normalize `\r\n`/`\r` → `\n`.
- Replace currency symbols missing from CP437 (e.g., `₹` → `Rs.`).
- Map printable ASCII as-is; map `█` (barcode art fallback) to `#`; replace remaining non-ASCII with space so thermal codepages never print garbage glyphs.

### B. Divider / Rule Lines
- Receipt layout uses solid rule lines (`"-".repeat(width)` in `receipt.rs`).
- ESC/POS payload detects rule lines made only of `-` or `=` and wraps them with emphasized/bold (`ESC E 1` / `ESC E 0`) so they print clearly.
- **Thermal note:** if a specific printer prints faint/blank solid rules (too many dots heated at once), switch the rule to spaced dashes (`"- ".repeat(...)`) in `receipt.rs`.

### C. Top & Bottom Margins vs. Auto-Cutter Offset
- **Hardware geometry:** on many 80mm auto-cutter printers, the cutter blade sits above the thermal printhead, creating an unavoidable physical minimum top margin after every cut.
- **Avoid extra top gap:** start the receipt directly with `shop_name` on line 1 (no top border/blank line).
- **Avoid clipped bottom:** `\x1d\x56\x00` (`GS V 0`) cuts immediately without feeding. Feed **7 newlines** (`\n\n\n\n\n\n\n`) before `\x1d\x56\x00` for clean space below the footer.

```text
ESC @ (init) + sanitized receipt lines + 7 line feeds + GS V 0 (cut)
```

### D. Barcode (Raw ESC/POS)
- Sales receipt text includes an invoice barcode-art line + invoice value line at the bottom (for browser/preview/fallback).
- `build_escpos_payload()` detects that pattern and emits a **native ESC/POS CODE128 barcode** (`GS k`, centered, HRI below) instead of printing barcode-art characters.
- The native-barcode path includes normal line flow spacing (no extra padding before/after beyond receipt layout) so the footer/barcode area stays compact.
- If the pattern is not matched, `█` falls back to `#` (visible but not ideal/scannable).

---

## 5. Receipt Layout (POS)

Implemented in `Tools/src/receipt.rs` (`generate_receipt`, `generate_purchase_receipt`).

### Sales receipt order
1. Shop name (centered), optional header lines (split by `\n` / `|`, centered).
2. Rule line.
3. `Invoice: <id>`.
4. `Cashier: <username>` (when available).
5. Item table header: `Item | Qty | Amt`.
6. Item rows.
7. Totals block (subtotal/tax split CGST+SGST/discount/round-off/total/payment or cash-given+change as applicable).
8. Rule line.
9. Customer block (when available): `Customer:` and `Phone:`.
10. Date/time.
11. `No exchanges, No Returns` (left-aligned).
12. Footer (centered; default `Thank you!`, configurable via `receipt_footer`).
13. Invoice barcode (native ESC/POS CODE128 on thermal path; browser preview shows barcode text/art).

### Item line formatting
- Long item names wrap **inside the item column** (by receipt width), never overflow/truncate.
- Continuation lines print name only (qty/amount columns blank).
- The last wrapped line prints qty+amount and fills the gap between name and qty with dot leaders for readability:
  - example: `Bolt M6 x 20mm ........  2 pcs   30.00`
- Weight is printed on its own indented line when present (`weight: 1.250`).
- Qty formatting uses compact unit suffixes (`piece`→`pcs`, `gram`→`g`, `liter`→`l`, `meter`→`m`, `packet`→`pkt`, `kg`/`box` kept).

### Date format
- Printed as `DD Mon YYYY hh:mm AM/PM` (example: `12 Dec 2026 12:50 PM`) to avoid month/day confusion.
- Accepts stored timestamps like `YYYY-MM-DD HH:MM` / `YYYY-MM-DD HH:MM:SS`; falls back to the original string if parsing fails.

---

## 6. Paper Widths & Column Layout (80mm vs 58mm)

Configured via `receipt_width` in `~/.config/fastbill/config.toml` (or **Brand & Print Header Settings** via `Ctrl+Shift+B`):

| Paper | `receipt_width` | Item Col | Qty Col | Amt Col | Notes |
|---|---:|---:|---:|---:|---|
| **80mm (Standard)** | `48` | `28` | `10` | `10` | Default; fits `qty + unit` cleanly |
| **80mm (Compact)** | `42` | `22` | `10` | `10` | Use if 48 cols clips right edge |
| **58mm** | `32` | `16` | `8` | `8` | Compact unit mode drops space if needed |

- Keep `.receipt-panel` CSS at `white-space: pre; overflow-x: auto;` so fixed-column previews do not wrap on screen.
- Browser fallback print uses `@media print` with `@page { size: 80mm auto; margin: 2mm; }` in the POS page.

---

## 7. FastBill Integration Reference

- **Config keys** (`~/.config/fastbill/config.toml`):
  - `printer_path` — CUPS queue name (e.g. `"Everycom_EC901C"`), `"cups:Default"`, `"/dev/usb/lp0"`, or `null` (browser print).
  - `receipt_width` — `48` (80mm standard), `42` (80mm compact), or `32` (58mm).
  - `receipt_header`, `receipt_footer`, `shop_name`.
- **CLI commands:**
  - `fastbill config-set printer_path Everycom_EC901C`
  - `fastbill config-set receipt_width 48`
  - `fastbill doctor` (verifies `/dev/...` path or CUPS queue via `lpstat -e`)
- **HTTP API (`Tools/src/server.rs`):**
  - `GET /api/printers` — lists `/dev/usb/lp*` and CUPS queues (`lpstat -e`).
  - `POST /api/printer` — saves `printer_path` to `config.toml`.
  - `POST /api/print` — sends `{ text, device? }` as raw ESC/POS.
- **Deploy changes:** `./fastbill-manage.sh dev` (or `build` + `deploy`) because Rust code/assets are embedded in the binary.
