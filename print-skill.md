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

## 3. ESC/POS Payload Framing & Thermal Hardware Quirks

Implemented in `Tools/FastBillApp.ts` (`buildEscPosPayload`, `printEscPosReceipt`, `receiptRule`, `formatQtyWithUnit`):

### A. ASCII Sanitization
- Normalize `\r\n` → `\n`.
- Replace currency symbols that are missing from CP437 (e.g., `₹` → `Rs.`).
- Strip remaining non-ASCII bytes (`[^\x09\x0a\x20-\x7e]` → space) so thermal codepages never print garbage glyphs.

### B. Divider Lines (`- - - -` instead of `----` / `____` / `====`)
- **Problem:** A full 48-character solid line (`----`, `____`, `====`) fires ~576 heating dots across the printhead on the exact same 1–2 dot rows simultaneously. On many 80mm thermal units, current draw / thermal energy limits cause solid lines to appear blank or faint while normal text prints dark.
- **Fix:** Use **spaced dashes** (`"- ".repeat(Math.floor(W / 2)).padEnd(W, " ")`) — half the simultaneous dots per row, printing crisp and dark across the full width.

### C. Top & Bottom Margins vs. Auto-Cutter Offset
- **Hardware geometry:** On 80mm auto-cutter printers, the cutter blade sits ~15–18mm above the thermal printhead, creating an unavoidable physical minimum top margin after every cut.
- **Avoid extra top gap:** Start the receipt directly with `shop_name` on line 1 (no top border/blank line).
- **Avoid clipped bottom:** `\x1d\x56\x00` (`GS V 0`) cuts immediately without feeding. Feeding only 4 lines (`\n\n\n\n`) leaves zero margin below the footer. Feed **7 newlines** (`\n\n\n\n\n\n\n`) before `\x1d\x56\x00` for clean space below the footer.

```ts
// Framing pattern used in FastBill:
// ESC @ (init) + clean ASCII receipt + 7 line feeds + GS V 0 (cut)
Buffer.from("\x1b\x40" + clean + "\n\n\n\n\n\n\n\x1d\x56\x00", "ascii");
```

---

## 4. Paper Widths & Column Layout (80mm vs 58mm)

Configured via `receipt_width` in `~/.config/fastbill/config.toml` (or **Brand & Print Header Settings** via `Ctrl+Shift+B`):

| Paper | `receipt_width` | Item Col | Qty Col | Amt Col | Notes |
|---|---|---|---|---|---|
| **80mm (Standard)** | `48` | `28` | `10` | `10` | Default; fits `qty + unit` cleanly |
| **80mm (Compact)** | `42` | `22` | `10` | `10` | Use if 48 cols clips right edge |
| **58mm** | `32` | `16` | `8` | `8` | Compact unit mode drops space if needed |

### Quantity + Unit Formatting
Short unit suffixes make hardware/loose-weight receipts clear while staying within column limits:
- `piece` → `pcs`, `gram` → `g`, `liter` → `l`, `meter` → `m`, `packet` → `pkt`, `kg` → `kg`, `box` → `box`.
- Use spaced format (`3 pcs`, `0.5 kg`) when it fits `qtyW - 1`, falling back to compact (`3pcs`) on narrow widths.
- Keep `.receipt-panel` CSS at `white-space: pre; overflow-x: auto;` so 48-column previews do not wrap on screen, and `@page { size: 80mm auto; margin: 2mm; }` inside `@media print` for browser fallback.

---

## 5. FastBill Integration Reference

- **Config keys** (`~/.config/fastbill/config.toml`):
  - `printer_path` — CUPS queue name (e.g. `"Everycom_EC901C"`), `"cups:Default"`, `"/dev/usb/lp0"`, or `null` (browser print).
  - `receipt_width` — `48` (80mm standard), `42` (80mm compact), or `32` (58mm).
- **CLI commands:**
  - `fastbill config-set printer_path Everycom_EC901C`
  - `fastbill config-set receipt_width 48`
  - `fastbill doctor` (verifies `/dev/...` path or CUPS queue via `lpstat -e`)
- **HTTP API (`Tools/FastBillApp.ts`):**
  - `GET /api/printers` — lists `/dev/usb/lp*` and CUPS queues (`lpstat -e`).
  - `POST /api/printer` — saves `printer_path` to `config.toml`.
  - `POST /api/print` — sends `{ text, device? }` as raw ESC/POS.
- **Deploy changes:** `./fastbill-manage.sh deploy`
