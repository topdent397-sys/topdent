CREATE TABLE IF NOT EXISTS driver_provinces (
  driver_id UUID NOT NULL REFERENCES driver_profiles(id) ON DELETE CASCADE,
  province_id UUID NOT NULL REFERENCES provinces(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (driver_id, province_id)
);
CREATE INDEX IF NOT EXISTS idx_driver_provinces_province ON driver_provinces(province_id);
