# Receipt Printer — Setup Guide (Arch Linux)

FastBill supports ESC/POS thermal printers. PDF fallback is always available if no printer is configured.

## Common ESC/POS thermal printers
- EPSON TM-T20II / TM-T88V
- Star TSP100 / TSP650
- Generic 58mm / 80mm USB thermal printers

## How the printer appears on Arch

**USB printer device:** `/dev/usb/lp0` (or lp1, lp2...)
**CUPS queue:** If set up via CUPS, the printer is reachable by its queue name

## Find your printer

```bash
# USB printer devices
ls /dev/usb/lp* 2>/dev/null

# CUPS queues
lpstat -p 2>/dev/null || lpinfo -v 2>/dev/null

# USB devices
lsusb | grep -i -E "epson|star|printer|thermal"
```

## Configure the printer path

```bash
fastbill config-set printer_path /dev/usb/lp0
```

If using a CUPS queue, set `printer_path` to the queue name (FastBill will attempt to print via `lp`).

## Test the printer

```bash
# Quick test — send ESC/POS init + cut
printf '\x1b\x40\nHello FastBill\n\n\n\n\x1d\x56\x00' > /dev/usb/lp0
```

You should get a test receipt with "Hello FastBill" and a paper cut.

## PDF fallback

If no printer is configured (`printer_path = null`), receipts are printed as plain text to stdout. You can redirect to a file:

```bash
# Receipts appear in terminal output during checkout
# Or manually generate a test receipt:
printf "TEST RECEIPT\nItem: Bolt M6x20\nTotal: ₹12.00\n" > receipt.txt
```

## Permissions on Arch

If you can't write to `/dev/usb/lp0`:

```bash
# Add user to lp group
sudo usermod -aG lp $USER

# Log out and back in
```

Record your printer details here:

```
Printer model: ____________________
Device path: ____________________ (/dev/usb/lp0 or CUPS queue name)
Test receipt: OK / FAILED
```

## ESC/POS commands FastBill sends

The receipt generator outputs plain text with basic ESC/POS:
- `\x1b\x40` — Initialize printer
- `\x1d\x56\x00` — Full cut

For printers needing specific initialization (logo, bold, code page), you can customize `generateReceipt()` in `Tools/FastBillApp.ts`.
