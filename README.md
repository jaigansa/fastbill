# FastBill — Local-First Shop POS, Inventory & Billing Manual

FastBill is an offline-first Point of Sale (POS), inventory, and customer credit management system built for a single retail shop on Arch Linux. It runs locally on SQLite with zero cloud dependencies.

---

## 1. URLs & Screens

| Screen | URL | Purpose |
|---|---|---|
| **POS Cashier Screen** | `http://localhost:8080/` (or `/pos`) | Billing, barcode/name search, weight scale, payments, receipts |
| **Owner Dashboard** | `http://localhost:8080/dashboard` | Today's sales KPIs, bar chart, low-stock alerts, recent invoices, DB backup |
| **Customer Display** | `http://localhost:8080/customer-screen` (alias: `/upi-qrcode`) | Live second-screen display showing bill items, totals, UPI QR for payment, and thank-you/review states |
| **Health Check** | `http://localhost:8080/healthz` | Returns `{"ok":true,"service":"fastbill"}` |

### Opening in Normal Browser Mode vs. Kiosk Mode
- **Normal Chromium window:**
  ```bash
  chromium http://localhost:8080 &
  ```
- **Stop / disable auto-starting Kiosk browser** (keeps the FastBill server running):
  ```bash
  systemctl --user disable --now fastbill-kiosk.service
  ```

---

## 2. Installation, Update & Management

Use `./fastbill-manage.sh` from the project root:

```bash
./fastbill-manage.sh install          # Build, deploy binary/config/db, systemd units & timers, start service
./fastbill-manage.sh update           # Rebuild + redeploy, refresh units/timers, restart service
./fastbill-manage.sh status           # Check binary, config, database, service & health endpoint
./fastbill-manage.sh backup [dest]    # Create a safe WAL-consistent SQLite backup
./fastbill-manage.sh remove           # Stop and remove install (keeps database & config)
./fastbill-manage.sh remove --purge-data  # Also archives database & config
```

### Development Commands
```bash
./fastbill-manage.sh build            # Compile Tools/FastBillApp.ts -> Tools/dist/FastBillApp.js
./fastbill-manage.sh deploy           # Copy bundle to ~/.local/bin/fastbill and restart
./fastbill-manage.sh dev              # Build + deploy + restart + health check
```

### Key File Locations
| Item | Path |
|---|---|
| Deployed binary | `~/.local/bin/fastbill` |
| Config file | `~/.config/fastbill/config.toml` |
| SQLite database | `~/.local/share/fastbill/fastbill.sqlite` |
| Automatic backups | `~/.local/share/fastbill/backups/` (retains last 30) |
| Systemd user units | `~/.config/systemd/user/fastbill.service`, `fastbill-kiosk.service`, `fastbill-backup.timer` |
| Desktop launcher | `~/.local/share/applications/fastbill.desktop` |

---

## 3. Initial Owner Setup (PIN, Brand, Print Header & UPI ID)

Brand and receipt settings are hidden from the public cashier bar and protected by an **Owner PIN**:

1. Open `http://localhost:8080`.
2. Press **`Ctrl+Shift+B`** or **double-click the Shop Name** in the top-left of the header.
3. On first use, create and confirm a **4–12 character Owner PIN**.
4. Configure:
   - **Brand / Shop Name**: Displayed in the topbar, customer display, and receipt header.
   - **Print Header**: Address, phone, or GSTIN (use `|` or newlines for multiple lines).
   - **Print Footer**: Shown at the bottom of receipts (e.g., `Thank you for visiting!`).
   - **Shop UPI ID / VPA**: Used to generate offline dynamic UPI QR codes (e.g., `myshop@okicici`).
   - **Change Owner PIN**: Optional field to update your PIN anytime.

---

## 4. Daily POS Billing Guide

### Adding Items & Bulk Quantities
- **Click a Product Card** in the grid to add 1 unit.
- **Search / Barcode Scan**: Type a name or scan a barcode into the search box.
- **Bulk Quantity Multiplier (`100x` or `100*`)**:
  - Type `100xbolt` (or `100x bolt`, `100*bolt`, `2.5xrice`) and press **Enter** to add `100` units immediately.
  - Or type `100x` and **click** any product card.
- **Edit Quantity in Cart**:
  - Use **`−`** / **`+`** for 1-unit steps, or click the number box between `−` and `+`, type any quantity (e.g., `100`), and press **Enter**.
- **Weight Scale (`Weigh`)**:
  - Add a weight-based item to the cart, place the item on the serial scale, and click **Weigh** next to the search bar to pull the live weight (`kg`) into the last cart item.

### GST & CGST / SGST
- Use the single **GST selector** (`#gstSelect`) in the topbar:
  - Select **`GST: OFF`** to disable GST.
  - Select **`GST: 0%`**, **`5%`**, **`12%`**, **`18%`**, or **`28%`** to enable GST at that rate.
- Changes save to `config.toml` immediately without restarting.
- When GST is active, both the Cart and Printed Receipt automatically split GST into **CGST** and **SGST** (half rate each, e.g., `9%` + `9%` for `18%`).

### Discounts, Sticky Bill Summary & ₹1 Round-Off
- Use the searchable **Customer** combobox in the right-hand cart panel to attach a customer to any bill.
- Click **Discount** to apply a **Percentage (%)** or **Fixed (₹)** discount to the bill.
- All bills automatically **Round Off** to the nearest **₹1** (`< ₹0.50` down, `≥ ₹0.50` up) so Cash totals and change never require paisa coins.
- The cart keeps **Total / Paid / Due** and the primary action buttons (**Cash**, **Card**, **UPI**, **Credit**, **Cancel**, **Hold**, **Recall**) pinned at the top of the summary panel.

---

## 5. Payment Methods

| Button | Behavior |
|---|---|
| **Cash** | Opens the **Cash Payment** modal with quick note buttons (`Exact`, `₹100`, `₹200`, `₹500`, `₹1000`, `₹2000`), calculates **Change to Return** live, and prints **Cash Given** & **Change** on the receipt. |
| **Card** | Completes the sale as a card payment. |
| **UPI** | Opens the **UPI Payment** modal with an offline-generated SVG QR code (`upi://pay?...`) and pushes the live QR + bill state to `http://localhost:8080/customer-screen` for the customer display. Click **Payment Received** to complete. |
| **Credit** | Opens the **Credit / Partial Payment** modal (requires a selected customer): charge the full bill to credit, or record a partial Cash/Card/UPI payment now and post the remaining balance to the customer's credit ledger. |
| **+ Payment Split** | Combine multiple methods on one bill (e.g., part Cash + part UPI + part Credit). |

---

## 6. Customers & Credit Balance Payments

1. **Add Customer**: Click **+ Customer** in the toolbar to add Name, Phone, Address, GSTIN, and Credit Limit.
2. **Customer Actions (`⋮`)**: Click **Customers** in the toolbar to search customers and inspect `Balance` vs. `Limit`. Click the `⋮` actions button on any customer row to open the action popup:
   - **Record Payment**: Collect a cash/card/UPI credit payment (`POST /api/customers/:id/credit`).
   - **Edit Customer**: Update customer details and credit limit.
   - **Delete Customer**: Available when the customer has no linked receipts.

---

## 7. Products, Stock, Purchase Bills & Low Stock Alerts

- **Add Product (`+ Product`)**: Available inside **Stock** — enter SKU, Name, Category, Unit (`piece`, `kg`, `gram`, `meter`, `packet`, `box`), Purchase/Sale Price, Low Stock Threshold, HSN Code, Bin Location, Initial Stock, and **Product Icon**.
- **Product Icon Picker**:
  - Click **Choose Icon…** to open the searchable, categorized icon modal (with **Recent** icons and batched loading, loaded from `Tools/items-icons.js` via `/api/icons`).
  - Choose **Auto** to assign an icon automatically by unit (`kg`/`gram` → Scale, `meter` → Ruler, `box`/`packet` → Package, `piece` → Tag).
  - Selected icons appear as a subtle watermark in the top-right corner of each product card.
- **Stock Management (`Stock`)**:
  - Search inventory, check low-stock warnings, and use the `⋮` menu on any product to **Adjust stock**, **Edit product**, or **Delete product**.
  - Click **`+ Purchase Bill`** to record a multi-item supplier restock bill (Supplier, Invoice Ref, Qty, Unit Cost) — updates stock, records `purchase` movements, and generates a `PUR-...` receipt.
- **Dashboard Low Stock Alerts (`/dashboard`)**:
  - Filter by **`All`**, **`Out of Stock`** (`OUT` badge), or **`Low`** (`LOW` badge) and search by product name/SKU.
  - Click **`+ Restock`** on any alert row to open the quick Restock modal (Qty, Unit Cost, Supplier, Notes), which increments stock and automatically creates a `PUR-...` purchase receipt.

---

## 8. Past Invoices, Purchase Receipts & Reprinting

- **From POS (`Receipts`)**:
  - Switch between **`Sales`** and **`Purchases`** tabs.
  - **Sales**: Search by invoice number / customer name / phone or filter by date, click **View** → **Print Receipt**, or **Delete** (owner PIN-protected; restores product stock and reverses customer credit).
  - **Purchases**: Browse `PUR-...` purchase and restock receipts by supplier or receipt number, click **View** → **Print Receipt**, or **Delete** (owner PIN-protected; reverses restocked stock and warns if any items were already sold).
- **From Dashboard**: Click any invoice number in **Recent Sales** on `/dashboard` (or open a generated `PUR-...` receipt after restocking) to view and print its receipt.

---

## 9. Database Backup & Restore

FastBill uses SQLite `VACUUM INTO` for safe online backups even while the server is running in WAL mode.

- **Automatic Daily Backup**: `fastbill-backup.timer` runs daily (`Persistent=true`) and stores snapshots in `~/.local/share/fastbill/backups/` (keeping the last 30).
- **From Dashboard**: Click **Backup DB** (saves locally) or **Download DB** (downloads `.sqlite` via browser to save to a USB drive).
- **From Terminal**:
  ```bash
  ./fastbill-manage.sh backup                    # Save to ~/.local/share/fastbill/backups/
  ./fastbill-manage.sh backup /run/media/USB     # Save directly to a USB drive
  ```
- **Restore from Backup**:
  ```bash
  systemctl --user stop fastbill.service
  cp ~/.local/share/fastbill/backups/fastbill-YYYY-MM-DDTHH-MM-SS.sqlite ~/.local/share/fastbill/fastbill.sqlite
  systemctl --user start fastbill.service
  ```

---

## 10. CLI Reference & Hardware Diagnostics

Run via `fastbill <command>` (or `bun run Tools/FastBillApp.ts <command>`):

| Command | Description |
|---|---|
| `fastbill serve` | Start the HTTP API + POS server on port `8080` |
| `fastbill pos` | Open Chromium in kiosk mode at `http://127.0.0.1:8080` |
| `fastbill doctor` | Check binary, config, SQLite DB, systemd service, health endpoint, scale port & printer |
| `fastbill scale` | Probe the configured serial scale port for a stable weight reading |
| `fastbill config-show` | Print current `~/.config/fastbill/config.toml` |
| `fastbill config-set <k> <v>` | Update a config key |
| `fastbill import-csv <file>` | Bulk import products from a CSV file |
| `fastbill backup [dest]` | Create a safe SQLite backup |
