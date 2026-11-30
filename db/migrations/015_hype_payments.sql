-- Buyers pay in HYPE on Elysium. pay_units now holds the exact amount in wei, pay_usd_per_hype the price quoted.
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_payment_method_check;
ALTER TABLE orders ADD CONSTRAINT orders_payment_method_check CHECK (payment_method IN ('crypto', 'card', 'usdg', 'hype'));
ALTER TABLE orders ADD COLUMN pay_usd_per_hype numeric;
-- Where the order's own scan for its HYPE transfer has read up to (HYPE transfers have no logs to filter).
ALTER TABLE orders ADD COLUMN scan_block bigint;
