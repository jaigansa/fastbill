# Weight Scale — Probe & Setup Notes

## Configure your scale port

Most USB/RS-232 scales appear as:
- `/dev/ttyUSB0` (most common)
- `/dev/ttyACM0`
- `/dev/ttyS0` (native serial)

**Find your scale port:**
```bash
ls /dev/ttyUSB* /dev/ttyACM* 2>/dev/null
dmesg | grep -i ttyUSB  # see which port the scale attached to
```

**Set the port in FastBill config:**
```bash
fastbill config-set scale_port /dev/ttyUSB0
fastbill config-set scale_baud 9600        # most common; try 2400, 4800, 9600, 19200 if needed
fastbill config-set scale_unit_multiplier 1   # 1 = kg, 1000 = g
```

**Test the scale:**
```bash
fastbill scale
```
Place a known weight on the scale, wait for a stable reading, and confirm when prompted.

## Serial port permissions (Arch Linux)

If you get "permission denied" opening the port:

```bash
# Add your user to the uucp group (serial port access)
sudo usermod -aG uucp $USER
# Or the lock group
sudo usermod -aG lock $USER

# Log out and back in for group changes to take effect
```

**Or add a udev rule** (create `/etc/udev/rules.d/99-scale.rules`):
```
SUBSYSTEM=="tty", ATTRS{idVendor}=="XXXX", ATTRS{idProduct}=="YYYY", MODE="0666", GROUP="uucp"
```
Replace `XXXX`/`YYYY` with your scale's USB vendor/product ID (from `lsusb`). Then:
```bash
sudo udevadm control --reload-rules
sudo udevadm trigger
```

## Scale weight string formats (examples)

Different scales output different formats. FastBill's `parseWeight()` extracts the first number from each line:

| Scale output | Parsed weight |
|--------------|---------------|
| `ST,GS,  1.25 kg` | 1.25 |
| `1.250` | 1.250 |
| `+001.25kg` | 1.25 |
| `WT 1250 g` | 1250 |
| `Stable 2.5 kg` | 2.5 |

**Unit multiplier:**
- If your scale reports in **kg**: `scale_unit_multiplier = 1`
- If your scale reports in **grams**: `scale_unit_multiplier = 1000` (FastBill converts g → kg internally)

Record your scale's actual output here after testing:

```
Scale model: ____________________
Port: ____________________
Baud: ____________________
Sample output: ____________________
Unit multiplier: ____________________
```
