-- TopDent currency policy: all new and existing catalog prices are Syrian new lira.
-- price_syp already contains the captured converted value for legacy USD listings.
UPDATE products
SET price = COALESCE(price_syp, price),
    original_price = COALESCE(price_syp, original_price, price),
    currency = 'SYP',
    dollar_rate_snapshot = NULL
WHERE currency IS DISTINCT FROM 'SYP' OR price IS DISTINCT FROM COALESCE(price_syp, price);

UPDATE order_items SET currency = 'SYP' WHERE currency IS DISTINCT FROM 'SYP';
UPDATE orders SET currency = 'SYP' WHERE currency IS DISTINCT FROM 'SYP';
UPDATE invoices SET currency = 'SYP' WHERE currency IS DISTINCT FROM 'SYP';
UPDATE invoice_items SET currency = 'SYP' WHERE currency IS DISTINCT FROM 'SYP';
UPDATE external_payments SET currency = 'SYP' WHERE currency IS DISTINCT FROM 'SYP';
UPDATE money_receipts SET currency = 'SYP' WHERE currency IS DISTINCT FROM 'SYP';
