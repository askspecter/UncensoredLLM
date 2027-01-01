-- Buyers now pay in OKB on X Layer. pay_units holds the exact amount in wei; the coin's USD price at quote time
-- moves to a column that is not named after one coin. Old HYPE orders keep their rows.
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_payment_method_check;
ALTER TABLE orders ADD CONSTRAINT orders_payment_method_check CHECK (payment_method IN ('crypto', 'card', 'usdg', 'hype', 'okb'));
ALTER TABLE orders RENAME COLUMN pay_usd_per_hype TO pay_usd_per_coin;
