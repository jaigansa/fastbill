---
name: FastBill
metadata:
  short-description: "POS billing, stock and customer management for Arch Linux with USB/RS-232 weight scale support."
version: 1.0.0
evals:
  deterministic:
    - command: "bun skills/FastBill/Tools/FastBillApp.ts --check"
      falsifier: "the command exits nonzero when the SQLite schema, scale serial config, or receipt printer config is missing or invalid"
description: "FastBill is a local-first POS and inventory app for a single shop machine running Arch Linux. It handles billing, stock maintenance, customer details, and POS billing with weight-scale support for loose items sold by weight. Runs fully offline on SQLite, exposes a local HTTP API, and serves a browser-based POS screen (kiosk-ready). USE WHEN pos billing, billing app, shop billing, stock maintenance, inventory, customer details, customer registry, weight scale, scale support, retail pos, point of sale, arch linux pos, local pos, receipt printer. NOT FOR multi-branch sync, cloud POS, e-commerce storefront, or accounting software beyond shop-level P&L."
argument-hint: "[setup|interview|pos|stock|customer|scale|doctor|report]"
---

# FastBill

Local-first point-of-sale, inventory and customer management for a single shop on Arch Linux.

## Ideal State

- One machine, one SQLite database: no separate database server, no cloud account, works fully offline.
- Cashier screen (browser-based, kiosk-ready) for adding items by barcode or name, adjusting quantity, and applying taxes.
- Weight scale integration: click "Weigh" (or a hotkey) to pull live weight from a USB/RS-232 scale into a line item, with tare/zero/hold support and configurable port, baud rate and unit multiplier.
- Stock levels auto-decrement on sale; low-stock alerts; stock adjustments (damage, return, stock-take) with movement history.
- Customer registry: name, phone, address, GST/tax ID, credit limit; purchase history and credit ledger per customer.
- Multiple payment types: cash, card, UPI/wallet, customer credit.
- Receipt printing to ESC/POS thermal printer, with PDF fallback.
- Daily/period sales reports, top products, stock valuation, customer outstanding dues.

## Intent Routing

| Intent | Trigger | File |
|--------|---------|------|
| **Setup** | `setup`, "install FastBill", "set up pos", "install billing app" | `Intents/Setup.md` |
| **Interview** | `interview`, "onboard FastBill", "configure shop", TELOS capture for the business | `Intents/Interview.md` |
| **POS** | `pos`, "open pos", "cashier screen", "start billing" | `Tools/FastBillApp.ts --pos` |
| **Stock** | `stock`, "manage stock", "inventory", "low stock" | `Tools/FastBillApp.ts --stock` |
| **Customer** | `customer`, "customer details", "add customer", "customer registry" | `Tools/FastBillApp.ts --customer` |
| **Scale** | `scale`, "weight scale", "configure scale", "weigh" | `Tools/FastBillApp.ts --scale` |
| **Doctor** | `doctor`, "check install", "is FastBill healthy" | `Tools/FastBillApp.ts --doctor` |
| **Report** | `report`, "sales report", "daily report" | `Tools/FastBillApp.ts --report` |

## Data & Config

- Database: `~/.local/share/fastbill/fastbill.sqlite` (single file, easy backups).
- Config: `~/.config/fastbill/config.toml` — scale port/baud/unit, printer path, tax rate, currency, shop name.
- Logs: `~/.local/share/fastbill/logs/`.
- systemd user service: `fastbill.service` (auto-starts the API + scale listener at login).
- `.desktop` entry: shows in the app launcher; optionally launches Chromium in kiosk mode at `http://localhost:8080`.

## Gotchas

- **Weight scale protocol varies by model.** Most scales appear as `/dev/ttyUSB0` or `/dev/ttyACM0` at 9600 baud, but the exact weight string format differs. The setup step probes the port and asks you to confirm a stable reading before saving.
- **Serial port permissions.** On Arch Linux the user needs `uucp` or `lock` group access (or udev rules) to open `/dev/ttyUSB*`. Setup checks and offers to add a udev rule.
- **Receipt printer.** ESC/POS thermal printers usually appear as `/dev/usb/lp0` or a USB printer. PDF fallback is always available if no printer is configured.
- **One principal, one shop.** FastBill is a personal single-shop system. A second shop or a second person gets a separate install with its own database and config.

## Examples

- "install FastBill" → Setup: installs the binary, configures SQLite, systemd service, scale port, printer; prints the POS URL.
- "open pos" → launches the browser POS screen at `http://localhost:8080`.
- "configure scale" → probes `/dev/ttyUSB0`, reads a stable weight, saves port/baud/unit to config.toml.
- "fastbill doctor" → checks the database, config, systemd service, scale port and printer; reports OK or the fix for anything broken.
