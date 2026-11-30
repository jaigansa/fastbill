# FastBill — AGENTS.md

Local-first POS, inventory and customer management for a single shop on Arch Linux.

## What FastBill does

- **POS billing** — browser-based cashier screen at `http://localhost:8080`, add items by barcode/name, adjust quantity, multiple payment types (cash/card/UPI/credit), receipt printing (ESC/POS thermal or PDF fallback).
- **Stock maintenance** — products with SKU, category, unit (piece/kg/gram/liter), purchase & sale price, auto-decrement on sale, low-stock alerts, stock adjustments with movement history.
- **Customer details** — registry with name, phone, address, tax ID, credit limit; purchase history and credit ledger per customer.
- **Weight scale support** — USB/RS-232 serial scale; click "Weigh" on the POS to pull live weight into a line item; configurable port, baud rate, unit multiplier; tare/zero/hold-style stable-read probing.
- **Offline-first** — single SQLite file, no database server, no cloud account. Works fully offline.

## Project layout

```
~/.claude/skills/FastBill/
├── SKILL.md              # skill metadata + intent routing
├── Intents/
│   ├── Setup.md          # install & configure (binary, db, systemd, scale, printer, .desktop)
│   └── Interview.md      # shop TELOS capture (identity, tax, units, credit, receipt)
├── Tools/
│   ├── package.json      # bun deps: better-sqlite3, serialport, commander
│   └── FastBillApp.ts    # CLI + HTTP server + POS screen (init-db, doctor, scale, serve, pos)
├── References/           # (reserved for scale protocol notes, printer docs)
```

## Key commands (run from `~/.claude/skills/FastBill/Tools/`)

| Command | Purpose |
|---------|---------|
| `bun install` | install dependencies |
| `bun run build` | build a single static binary (`dist/FastBillApp.js`) |
| `bun run init-db` | create the SQLite schema + seed units/tax |
| `bun run doctor` | verify binary, db, config, systemd service, health endpoint, scale port, printer |
| `bun run scale` | probe the configured serial port for a stable weight |
| `bun run serve` | start the HTTP API + POS screen on `:8080` |
| `bun run pos` | open Chromium in kiosk mode at `http://localhost:8080` |
| `bun run config-show` / `bun run config-set <key> <value>` | read / write `~/.config/fastbill/config.toml` |

## Management script

`./fastbill-manage.sh` handles install, update, removal and development cycles from this project directory:

```bash
./fastbill-manage.sh install          # build, deploy binary/config/db, units, launcher, start service
./fastbill-manage.sh update           # rebuild + redeploy, refresh units/launcher, restart
./fastbill-manage.sh remove           # stop and remove install; keeps database and config
./fastbill-manage.sh remove --purge-data   # also archives database and config
./fastbill-manage.sh status           # show paths, service state and health

# Development: only the bundle and deployed binary are touched — no config/db/unit rewrites
./fastbill-manage.sh build            # compile only; prints bundle path and sha256
./fastbill-manage.sh deploy           # copy existing bundle to install path + restart + health check
./fastbill-manage.sh deploy --no-restart   # ship the bundle without restarting the service
./fastbill-manage.sh dev              # build + deploy + restart + health check in one loop
```

`remove` asks for confirmation (add `--yes` to skip) and archives removed files under `~/.local/share/fastbill-removed-<timestamp>/` so nothing is lost silently. Paths can be overridden with `FASTBILL_BIN`, `FASTBILL_CONFIG`, `FASTBILL_DATA` and `BUN_BIN`.

## Data & config locations

- Binary: `/opt/fastbill/fastbill` (or `~/.local/bin/fastbill`)
- Database: `~/.local/share/fastbill/fastbill.sqlite`
- Config: `~/.config/fastbill/config.toml`
- Logs: `~/.local/share/fastbill/logs/`
- systemd user service: `~/.config/systemd/user/fastbill.service`
- Launcher: `~/.local/share/applications/fastbill.desktop`

## Config schema (`config.toml`)

```toml
[shop]
shop_name = "My Shop"
currency = "INR"

[tax]
tax_rate_percent = 0
tax_inclusive = true
tax_name = "GST"

[scale]
scale_port = null        # e.g. "/dev/ttyUSB0" or null
scale_baud = 9600
scale_unit_multiplier = 1   # 1 = kg, 1000 = g

[printer]
printer_path = null      # e.g. "/dev/usb/lp0" or null (PDF fallback)

[receipt]
receipt_header = ""
receipt_footer = "Thank you for visiting!"

[stock]
default_low_stock = 5

[credit]
credit_allowed = false
default_credit_limit = 0
```

## Weight scale

Most scales appear as `/dev/ttyUSB0` or `/dev/ttyACM0` at 9600 baud. The exact weight-string format varies by model. `bun run scale` probes the port, reads until a stable value appears, prints it, and asks to confirm before saving to config. On Arch Linux the user needs `uucp` or `lock` group access (or a udev rule) to open the serial port.

## Database schema (single SQLite file)

`shop_profile`, `tax_rates`, `units`, `products`, `stock`, `stock_movements`, `customers`, `sales`, `sale_items`, `payments`, `customer_credit_ledger`, `settings`.

## Guidelines for editing

- **One shop, one database.** FastBill is a personal single-shop system. Do not add multi-branch sync or cloud features.
- **Additive changes only.** Don't overwrite an existing populated database or config without a backup.
- **Serial scale protocol varies.** If adding a new scale model, document its probe pattern in `References/` and add a parser in `parseWeight()` / `testScalePort()`.
- **Nothing changes without consent.** In Setup/Interview, show the exact change before writing, back up settings/rc files first, wait for yes.
- **Auto mode is off by default** and must be explicitly opted into; never deploy it on `--all`.
