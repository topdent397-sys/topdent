-- Seed default distance-based shipping & Mapbox routing settings.
-- All route, product pickup, and live driver tracking snapshots also persist
-- in existing JSONB columns (products.metadata, orders.price_snapshot,
-- orders.delivery_rate_snapshot, driver_profiles.vehicle_info) for zero-downtime rollout.

INSERT INTO settings (key, value, updated_at)
VALUES
  ('shipping_price_per_km', '1500', NOW()),
  ('shipping_min_cost', '0', NOW()),
  ('default_driver_lat', '33.5138', NOW()),
  ('default_driver_lng', '36.2765', NOW())
ON CONFLICT (key) DO NOTHING;
