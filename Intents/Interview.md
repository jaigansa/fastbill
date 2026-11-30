# Interview — capture the shop's TELOS and defaults

Runs after Setup. Captures the business identity and defaults that seed the FastBill database and config. Nothing is written without an explicit yes at each field.

## Ideal State

- Shop identity recorded: name, address, phone, GST/tax ID, currency.
- Default tax rate and tax-inclusive/exclusive mode saved to config.toml.
- Default units (piece / kg / gram / liter) and which items sell by weight confirmed.
- Low-stock threshold default set per product category.
- Credit terms default (whether customer credit is allowed, default limit).
- Receipt footer text (shop name, address, "Thank you" message).
- Pulse dashboard shows shop current state vs ideal state (if LifeOS Pulse is installed).

## Steps

### 1. Shop identity
Ask once each, with defaults from config.toml where present:
- Shop name
- Address
- Phone
- GST / tax ID (optional)
- Currency (INR / USD / other, default from config)

Write to `~/.config/fastbill/config.toml` under `[shop]` and seed the database `shop_profile` table.

### 2. Tax configuration
- Tax rate percent (e.g. 5, 12, 18, 28 for GST; or local sales tax)
- Tax-inclusive or tax-exclusive pricing (ask: "Are your sale prices inclusive of tax?")
- Tax name (GST, VAT, Sales Tax, none)

Write to config.toml `[tax]` and seed the database `tax_rates` table.

### 3. Units and weight selling
Confirm which units the shop uses:
- piece (default for most items)
- kg / gram (for items sold by weight — these connect to the scale)
- liter (for liquids by volume)

Ask: "Which items do you sell by weight on the scale?" Record the category/product names so the POS can show a "Weigh" button for them.

### 4. Low-stock defaults
- Default low-stock threshold (e.g. 5 pieces, 1 kg)
- Ask per category if different thresholds are wanted

Seed into `~/.config/fastbill/config.toml` under `[stock]` and the database `stock_settings` table.

### 5. Customer credit
- Is customer credit (buy now, pay later) allowed? yes/no
- Default credit limit per new customer
- Credit terms (due in 7/14/30 days)

Write to config.toml `[credit]` and seed `credit_settings`.

### 6. Receipt footer
- Receipt header line (shop name)
- Receipt footer line (e.g. "Thank you for visiting!", address, phone)
- Ask to confirm each before saving to config.toml `[receipt]`

### 7. Verify
Run `fastbill doctor` again to confirm config.toml parses and the database has the seeded defaults.

### 8. Transition
Print: "FastBill is configured. Your shop profile, tax, units and receipt defaults are saved. Open the POS at http://localhost:8080."
