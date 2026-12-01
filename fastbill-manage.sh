#!/usr/bin/env bash
# FastBill installer / updater / remover for Arch Linux (user-level install).
#
# Usage:
#   ./fastbill-manage.sh install [--yes]
#   ./fastbill-manage.sh update
#   ./fastbill-manage.sh remove [--yes] [--purge-data]
#   ./fastbill-manage.sh status
#   ./fastbill-manage.sh build                 # compile only (development)
#   ./fastbill-manage.sh deploy [--no-restart] # ship existing bundle (development)
#   ./fastbill-manage.sh dev                   # build + deploy + restart loop (development)
#
# Paths can be overridden with FASTBILL_BIN, FASTBILL_CONFIG, FASTBILL_DATA,
# BUN_BIN. The database and config are never deleted by default.

set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
TOOLS="$ROOT/Tools"
BIN="${FASTBILL_BIN:-$HOME/.local/bin/fastbill}"
CONFIG="${FASTBILL_CONFIG:-$HOME/.config/fastbill/config.toml}"
DATA_DIR="${FASTBILL_DATA:-$HOME/.local/share/fastbill}"
DB="$DATA_DIR/fastbill.sqlite"
UNIT="fastbill.service"
KIOSK_UNIT="fastbill-kiosk.service"
BACKUP_UNIT="fastbill-backup.service"
BACKUP_TIMER="fastbill-backup.timer"
SYSTEMD_DIR="$HOME/.config/systemd/user"
DESKTOP="$HOME/.local/share/applications/fastbill.desktop"
SKILL_LINK="$HOME/.claude/skills/FastBill"
STAMP="$(date +%Y%m%d-%H%M%S)"

BUN_BIN="${BUN_BIN:-}"

log() { printf '[fastbill] %s\n' "$*"; }
die() { printf '[fastbill] ERROR: %s\n' "$*" >&2; exit 1; }

has_flag() {
  local flag="$1"
  local arg
  for arg in "${ARGS[@]+"${ARGS[@]}"}"; do
    [ "$arg" = "$flag" ] && return 0
  done
  return 1
}

resolve_bun() {
  local candidate=""
  if [ -n "$BUN_BIN" ]; then
    if [[ "$BUN_BIN" != */* ]]; then
      candidate="$(command -v "$BUN_BIN" 2>/dev/null || true)"
    elif [ -x "$BUN_BIN" ]; then
      candidate="$BUN_BIN"
    fi
  else
    for candidate in \
      "$(command -v bun 2>/dev/null || true)" \
      "$HOME/.bun/bin/bun" \
      "$HOME/.local/share/mise/shims/bun" \
      "$HOME/.local/bin/bun" \
      "/usr/local/bin/bun" \
      "/usr/bin/bun"; do
      if [ -n "$candidate" ] && [ -x "$candidate" ]; then
        break
      fi
      candidate=""
    done
  fi

  if [ -n "$candidate" ] && [[ "$candidate" == */mise/shims/bun ]] && command -v mise >/dev/null 2>&1; then
    local real_mise_bun
    real_mise_bun="$(mise which bun 2>/dev/null || true)"
    [ -n "$real_mise_bun" ] && [ -x "$real_mise_bun" ] && candidate="$real_mise_bun"
  fi

  if [ -n "$candidate" ] && [ -x "$candidate" ]; then
    BUN_BIN="$(cd -- "$(dirname -- "$candidate")" && pwd)/$(basename -- "$candidate")"
    export PATH="$(dirname "$BUN_BIN"):$PATH"
    return 0
  fi
  return 1
}

need_bun() {
  resolve_bun && return 0
  die "bun not found — install it with 'sudo pacman -S --needed bun' or 'curl -fsSL https://bun.sh/install | bash' (or set BUN_BIN)"
}

ensure_bun() {
  resolve_bun && return 0

  if command -v curl >/dev/null 2>&1 && command -v unzip >/dev/null 2>&1; then
    if has_flag "--yes" || { [ -t 0 ] && prompt_yes "bun is not installed. Install bun to ~/.bun/bin/bun now?"; }; then
      log "installing bun via https://bun.sh/install"
      if curl -fsSL https://bun.sh/install | bash; then
        BUN_BIN=""
        resolve_bun && return 0
      fi
      die "automatic bun installation failed — install manually with 'sudo pacman -S --needed bun' or 'curl -fsSL https://bun.sh/install | bash'"
    fi
  fi

  die "bun not found — install it with 'sudo pacman -S --needed bun' or 'curl -fsSL https://bun.sh/install | bash' (or set BUN_BIN)"
}

init_systemd_env() {
  if [ -z "${XDG_RUNTIME_DIR:-}" ] && [ -d "/run/user/$(id -u)" ]; then
    export XDG_RUNTIME_DIR="/run/user/$(id -u)"
  fi
  if [ -z "${DBUS_SESSION_BUS_ADDRESS:-}" ] && [ -n "${XDG_RUNTIME_DIR:-}" ] && [ -S "$XDG_RUNTIME_DIR/bus" ]; then
    export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
  fi
}

ensure_systemd_user() {
  init_systemd_env
  systemctl --user show-environment >/dev/null 2>&1 || \
    die "systemd --user bus is unreachable — run from a normal login session (not su/root) or ensure XDG_RUNTIME_DIR and DBUS_SESSION_BUS_ADDRESS are set"
}

backup() {
  local file="$1"
  [ -e "$file" ] || return 0
  cp -a -- "$file" "$file.bak-$STAMP"
  log "backed up $file"
}

prompt_yes() {
  local prompt="$1"
  printf '[fastbill] %s [y/N] ' "$prompt"
  local answer
  read -r answer || return 1
  case "$answer" in
    y|Y|yes|YES) return 0 ;;
    *) return 1 ;;
  esac
}

confirm() {
  local prompt="$1"
  has_flag "--yes" && return 0
  if ! prompt_yes "$prompt"; then
    log "aborted"
    exit 0
  fi
}

build() {
  ensure_bun
  [ -f "$TOOLS/FastBillApp.ts" ] || die "source not found: $TOOLS/FastBillApp.ts"
  if [ ! -d "$TOOLS/node_modules/serialport" ] || [ ! -d "$TOOLS/node_modules/commander" ] || \
     [ "$TOOLS/package.json" -nt "$TOOLS/node_modules" ] || [ "$TOOLS/bun.lock" -nt "$TOOLS/node_modules" ]; then
    log "installing dependencies"
    (cd "$TOOLS" && "$BUN_BIN" install)
    touch "$TOOLS/node_modules"
  fi
  log "building bundle"
  (cd "$TOOLS" && "$BUN_BIN" run build)
  [ -f "$TOOLS/dist/FastBillApp.js" ] || die "build produced no bundle"
}

deploy_binary() {
  mkdir -p "$(dirname "$BIN")"
  backup "$BIN"
  cp -- "$TOOLS/dist/FastBillApp.js" "$BIN"
  chmod 755 "$BIN"
  log "installed binary at $BIN"
}

ensure_config() {
  mkdir -p "$(dirname "$CONFIG")"
  if [ -f "$CONFIG" ]; then
    log "keeping existing config $CONFIG"
    return 0
  fi
  cat > "$CONFIG" <<'EOF'
[gst]
gst_enabled = false

[shop]
shop_name = "Hardware & Fasteners"
currency = "INR"

[tax]
tax_rate_percent = 18
tax_inclusive = true
tax_name = "GST"

[scale]
scale_port = null
scale_baud = 9600
scale_unit_multiplier = 1

[printer]
printer_path = null

[receipt]
receipt_width = 48
receipt_header = ""
receipt_footer = "Thank you for visiting!"

[stock]
default_low_stock = 10

[credit]
credit_allowed = false
default_credit_limit = 0
EOF
  log "wrote default config $CONFIG (GST disabled)"
}

init_db() {
  mkdir -p "$DATA_DIR/logs"
  if [ -f "$DB" ]; then
    log "keeping existing database $DB"
    return 0
  fi
  log "initializing database"
  "$BUN_BIN" "$BIN" init-db
}

write_units() {
  mkdir -p "$SYSTEMD_DIR"
  backup "$SYSTEMD_DIR/$UNIT"
  cat > "$SYSTEMD_DIR/$UNIT" <<EOF
[Unit]
Description=FastBill POS API and scale listener
After=network.target

[Service]
ExecStart=$BUN_BIN $BIN serve
Restart=on-failure
RestartSec=5
Environment=FASTBILL_CONFIG=$CONFIG
Environment=PATH=$(dirname "$BUN_BIN"):/usr/bin:/bin

[Install]
WantedBy=default.target
EOF
  backup "$SYSTEMD_DIR/$KIOSK_UNIT"
  cat > "$SYSTEMD_DIR/$KIOSK_UNIT" <<'EOF'
[Unit]
Description=FastBill POS Kiosk Browser
After=fastbill.service graphical-session.target
Wants=fastbill.service

[Service]
ExecStartPre=/bin/sleep 3
ExecStart=/usr/bin/chromium --kiosk --app=http://localhost:8080/pos --no-first-run --disable-infobars --disable-session-crashed-bubble --disable-translate --disable-features=TranslateUI
Restart=on-failure
RestartSec=10
Environment=DISPLAY=:0
Environment=XAUTHORITY=%h/.Xauthority

[Install]
WantedBy=graphical-session.target
EOF
  backup "$SYSTEMD_DIR/$BACKUP_UNIT"
  cat > "$SYSTEMD_DIR/$BACKUP_UNIT" <<EOF
[Unit]
Description=FastBill Daily Database Backup

[Service]
Type=oneshot
ExecStart=$BUN_BIN $BIN backup
Environment=FASTBILL_CONFIG=$CONFIG
Environment=PATH=$(dirname "$BUN_BIN"):/usr/bin:/bin
EOF
  backup "$SYSTEMD_DIR/$BACKUP_TIMER"
  cat > "$SYSTEMD_DIR/$BACKUP_TIMER" <<'EOF'
[Unit]
Description=Run FastBill Daily Database Backup

[Timer]
OnCalendar=daily
Persistent=true

[Install]
WantedBy=timers.target
EOF
  log "wrote systemd units $UNIT, $KIOSK_UNIT, $BACKUP_UNIT, and $BACKUP_TIMER"
}

write_desktop() {
  mkdir -p "$(dirname "$DESKTOP")"
  backup "$DESKTOP"
  cat > "$DESKTOP" <<EOF
[Desktop Entry]
Name=FastBill POS
GenericName=Point of Sale Billing
Comment=Hardware shop billing with weight scale support
Exec=$BUN_BIN $BIN pos
Icon=accessories-calculator
Type=Application
Categories=Office;Finance;Sales;
Terminal=false
EOF
  log "wrote launcher $DESKTOP"
}

ensure_skill_link() {
  mkdir -p "$(dirname "$SKILL_LINK")"
  if [ -L "$SKILL_LINK" ]; then
    local target
    target="$(readlink -f "$SKILL_LINK" || true)"
    if [ "$target" = "$ROOT" ]; then
      log "skill link already points to $ROOT"
      return 0
    fi
    log "WARNING: $SKILL_LINK points elsewhere ($target); left untouched"
    return 0
  fi
  if [ -e "$SKILL_LINK" ]; then
    log "WARNING: $SKILL_LINK is a real directory; left untouched (remove it manually if it is a stale copy)"
    return 0
  fi
  ln -s "$ROOT" "$SKILL_LINK"
  log "linked skill $SKILL_LINK -> $ROOT"
}

wait_health() {
  command -v curl >/dev/null 2>&1 || die "curl not found — install curl or check http://127.0.0.1:8080/healthz manually"
  local tries=0
  while [ "$tries" -lt 15 ]; do
    if [ "$(systemctl --user is-active "$UNIT" 2>/dev/null)" = "active" ] && \
       curl -fsS http://127.0.0.1:8080/healthz >/dev/null 2>&1; then
      log "service active, health endpoint OK: http://localhost:8080/pos"
      return 0
    fi
    tries=$((tries + 1))
    sleep 1
  done
  journalctl --user -u "$UNIT" -n 20 --no-pager >&2 || true
  die "service did not become healthy — check: systemctl --user status $UNIT"
}

restart_service() {
  ensure_systemd_user
  systemctl --user daemon-reload
  systemctl --user restart "$UNIT"
}

verify() {
  ensure_systemd_user
  systemctl --user daemon-reload
  systemctl --user enable --now "$UNIT" >/dev/null
  systemctl --user enable --now "$BACKUP_TIMER" >/dev/null || true
  wait_health
}

cmd_install() {
  build
  deploy_binary
  ensure_config
  init_db
  write_units
  write_desktop
  ensure_skill_link
  verify
  log "install complete"
}

cmd_update() {
  build
  deploy_binary
  write_units
  write_desktop
  ensure_skill_link
  ensure_systemd_user
  systemctl --user daemon-reload
  systemctl --user enable "$UNIT" >/dev/null
  systemctl --user enable --now "$BACKUP_TIMER" >/dev/null || true
  systemctl --user restart "$UNIT"
  wait_health
  log "update complete"
}

# --- Development helpers: build/deploy without touching config, DB, units or launcher ---

cmd_build() {
  build
  log "bundle: $TOOLS/dist/FastBillApp.js"
  log "sha256: $(sha256sum "$TOOLS/dist/FastBillApp.js" | awk '{print $1}')"
}

cmd_deploy() {
  [ -f "$TOOLS/dist/FastBillApp.js" ] || die "no bundle at $TOOLS/dist/FastBillApp.js — run '$0 build' first"
  deploy_binary
  if has_flag "--no-restart"; then
    log "skipped restart (--no-restart); run '$0 dev' or restart $UNIT manually"
    return 0
  fi
  restart_service
  wait_health
  log "deploy complete"
}

cmd_dev() {
  build
  deploy_binary
  restart_service
  wait_health
  log "dev cycle complete: http://localhost:8080/pos"
}

cmd_remove() {
  confirm "Remove FastBill services, binary and launcher? (database and config are kept)"
  ensure_systemd_user
  systemctl --user stop "$KIOSK_UNIT" "$UNIT" "$BACKUP_TIMER" "$BACKUP_UNIT" 2>/dev/null || true
  systemctl --user disable "$KIOSK_UNIT" "$UNIT" "$BACKUP_TIMER" >/dev/null 2>&1 || true
  local archive="$HOME/.local/share/fastbill-removed-$STAMP"
  mkdir -p "$archive/install"
  for f in "$SYSTEMD_DIR/$UNIT" "$SYSTEMD_DIR/$KIOSK_UNIT" "$SYSTEMD_DIR/$BACKUP_UNIT" "$SYSTEMD_DIR/$BACKUP_TIMER" "$DESKTOP" "$BIN"; do
    if [ -e "$f" ]; then
      mv -- "$f" "$archive/install/$(basename "$f")"
      log "removed $f (saved in archive)"
    fi
  done
  if [ -L "$SKILL_LINK" ] && [ "$(readlink -f "$SKILL_LINK" || true)" = "$ROOT" ]; then
    rm -f -- "$SKILL_LINK"
    log "removed skill link $SKILL_LINK"
  fi
  systemctl --user daemon-reload

  if has_flag "--purge-data"; then
    confirm "Move database and config out of the way too? (they go to the archive, not deleted)"
    [ -f "$CONFIG" ] && mv -- "$CONFIG" "$archive/config.toml"
    [ -d "$DATA_DIR" ] && mv -- "$DATA_DIR" "$archive/data"
    log "data archived at $archive"
  else
    log "kept database $DB and config $CONFIG"
  fi
  log "removed files archived at $archive"
  log "remove complete"
}

cmd_backup() {
  need_bun
  [ -f "$BIN" ] || die "binary not found at $BIN — run '$0 install' first"
  local dest="${ARGS[1]:-}"
  if [ -n "$dest" ]; then
    "$BUN_BIN" "$BIN" backup "$dest"
  else
    "$BUN_BIN" "$BIN" backup
  fi
}

cmd_status() {
  init_systemd_env
  log "project: $ROOT"
  log "binary:  $BIN $([ -x "$BIN" ] && echo present || echo MISSING)"
  log "config:  $CONFIG $([ -f "$CONFIG" ] && echo present || echo MISSING)"
  log "db:      $DB $([ -f "$DB" ] && echo present || echo MISSING)"
  log "service: $(systemctl --user is-active "$UNIT" 2>/dev/null || echo inactive)"
  if command -v curl >/dev/null 2>&1 && curl -fsS http://127.0.0.1:8080/healthz >/dev/null 2>&1; then
    log "health:  OK (http://localhost:8080/pos)"
  else
    log "health:  unreachable"
  fi
}

usage() {
  cat <<'EOF'
Usage: fastbill-manage.sh <command> [options]

Commands:
  install [--yes]              build, install binary/config/db/services/launcher, start service
  update                       rebuild and redeploy binary, refresh units/launcher, restart
  remove  [--yes] [--purge-data]   stop and remove install (data kept unless --purge-data)
  backup  [dest_dir]           create a safe SQLite backup (default: ~/.local/share/fastbill/backups)
  status                       show install state

Development (only touches the bundle and deployed binary):
  build                        compile FastBillApp.ts into Tools/dist/FastBillApp.js
  deploy [--no-restart]        copy the existing bundle to the install path and restart
  dev                          build + deploy + restart in one fast cycle

Environment overrides: FASTBILL_BIN, FASTBILL_CONFIG, FASTBILL_DATA, BUN_BIN
EOF
}

ARGS=("$@")
CMD="${1:-}"
case "$CMD" in
  install) cmd_install ;;
  update)  cmd_update ;;
  remove)  cmd_remove ;;
  backup)  cmd_backup ;;
  status)  cmd_status ;;
  build)   cmd_build ;;
  deploy)  cmd_deploy ;;
  dev)     cmd_dev ;;
  -h|--help|help|"") usage ;;
  *) die "unknown command: $CMD (try --help)" ;;
esac
