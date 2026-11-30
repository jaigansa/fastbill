# Setup — install and configure FastBill

Wires FastBill onto this Arch Linux machine: the binary, SQLite database, config, systemd user service, scale port, printer, and the `.desktop` launcher. Additive: only FastBill's own files are touched until you say yes to each integration step.

## Ideal State

- FastBill binary installed to `/opt/fastbill/fastbill` (or `~/.local/bin/fastbill`), with a single static binary.
- SQLite database at `~/.local/share/fastbill/fastbill.sqlite` with the full schema (products, stock, customers, sales, line items, payments, stock movements).
- Config at `~/.config/fastbill/config.toml`: shop name, currency, tax rate, scale port/baud/unit, printer path.
- systemd user service `fastbill.service` installed, enabled and started; Pulse/health endpoint answers on `127.0.0.1:8080/healthz`.
- `.desktop` file at `~/.local/share/applications/fastbill.desktop` so it appears in the app launcher.
- Scale port reachable (udev rule added if needed); a test weigh returns a stable value.
- Nothing changes without an explicit yes at each consent step.

## Anti-criteria

- Never overwrites an existing populated database or config without a backup first.
- Never installs system-wide packages without your yes; a missing prerequisite is a plain-language fix you apply yourself.
- Never claims the scale works when a test weigh has not returned a stable value.

## Steps

### 1. Detect environment
- Confirm Arch Linux (`ID=arch` or `ID_LIKE=arch`), `bun` and `git` present, `sqlite3` available.
- Check for serial ports: `/dev/ttyUSB0`, `/dev/ttyACM0`, `/dev/ttyS0`.
- Check for ESC/POS printer devices: `/dev/usb/lp0`, CUPS queues.
- Check for a browser (Chromium/Firefox) for kiosk mode.

### 2. Install the binary
- Download or build the FastBill binary (single static binary, no runtime debs/rpms).
- Place at `/opt/fastbill/fastbill` (preferred) or `~/.local/bin/fastbill`.
- Back up any existing binary at that path.

### 3. Scaffold the database
- Run `fastbill init-db` to create `~/.local/share/fastbill/fastbill.sqlite` with the schema.
- Seed default tax rate, currency (e.g. INR/USD), and units (piece, kg, gram, liter).
- Never overwrites an existing database; if one exists, report it and skip.

### 4. Write config (`~/.config/fastbill/config.toml`)
Ask once for each, with sensible defaults:
- `shop_name`, `currency`, `tax_rate_percent`
- `scale_port` (default: probe `/dev/ttyUSB0` then `/dev/ttyACM0`)
- `scale_baud` (default `9600`)
- `scale_unit_multiplier` (default `1` for kg; `1000` for g)
- `printer_path` (default: none → PDF fallback)

### 5. Configure the scale (consent)
- Ask: "Do you have a weight scale to connect?"
- If yes: open the configured serial port, read until a stable weight string appears, print it, and ask "Is this a stable, correct weight?" before saving.
- On Arch, if the port can't be opened, offer to add a udev rule (`SUBSYSTEM=="tty", ATTRS{idVendor}=="...", MODE="0666"`) and add the user to the `uucp`/`lock` group.

### 6. Configure the printer (optional)
- Ask: "Do you have an ESC/POS thermal receipt printer?"
- If yes: detect `/dev/usb/lp0` or CUPS queues, print a test receipt, ask to confirm before saving `printer_path`.
- If no: PDF fallback is used; no printer path saved.

### 7. Install the systemd user service
- Write `~/.config/systemd/user/fastbill.service`:
  ```
  [Unit]
  Description=FastBill POS API and scale listener
  After=network.target

  [Service]
  ExecStart=/opt/fastbill/fastbill serve --config ~/.config/fastbill/config.toml
  Restart=on-failure
  RestartSec=5
  Environment=FASTBILL_CONFIG=~/.config/fastbill/config.toml

  [Install]
  WantedBy=default.target
  ```
- Run `systemctl --user daemon-reload`, `systemctl --user enable --now fastbill.service`.
- Verify `systemctl --user is-active fastbill` and `curl 127.0.0.1:8080/healthz` → 200.

### 8. Install the `.desktop` launcher
- Write `~/.local/share/applications/fastbill.desktop`:
  ```
  [Desktop Entry]
  Name=FastBill POS
  Exec=fastbill kiosk
  Icon=fastbill
  Type=Application
  Categories=Office;Finance;
  ```
- `fastbill kiosk` launches Chromium in kiosk mode at `http://localhost:8080` (falls back to the default browser).

### 9. Verify (Doctor)
- Run `fastbill doctor`:
  - binary present and executable
  - database schema present and writable
  - config.toml parseable
  - systemd service active
  - `/healthz` → 200
  - scale port readable (if configured)
  - printer path writable (if configured)
- Report OK or the exact fix for each failure.

### 10. Transition
- Print: "FastBill is installed. Open the POS at http://localhost:8080 or run `fastbill pos`."
- Roll into `Intents/Interview.md` to capture the shop's TELOS (shop identity, tax rules, default customers, low-stock thresholds).
