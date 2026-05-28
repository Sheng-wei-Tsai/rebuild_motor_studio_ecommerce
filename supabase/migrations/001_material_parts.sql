-- Material parts inventory schema for 好發達車業

CREATE TABLE material_parts (
  id                   TEXT PRIMARY KEY,
  sku                  TEXT UNIQUE NOT NULL,
  brand                TEXT NOT NULL,
  name_cn              TEXT NOT NULL,
  name_en              TEXT NOT NULL,
  category             TEXT NOT NULL,
  oem_part_number      TEXT NOT NULL DEFAULT '',
  source_status        TEXT NOT NULL DEFAULT 'needs-verification',
  source_url           TEXT,
  data_source_name     TEXT,
  image                TEXT NOT NULL DEFAULT '',
  image_url            TEXT,
  image_source_url     TEXT,
  image_license_status TEXT,
  unit                 TEXT NOT NULL DEFAULT 'pcs',
  cost_twd             INTEGER,
  retail_twd           INTEGER,
  stock_on_hand        INTEGER NOT NULL DEFAULT 0,
  reorder_point        INTEGER NOT NULL DEFAULT 0,
  reorder_quantity     INTEGER NOT NULL DEFAULT 0,
  supplier_name        TEXT,
  supplier_lead_days   INTEGER,
  location             TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE material_fitments (
  id          BIGSERIAL PRIMARY KEY,
  material_id TEXT NOT NULL REFERENCES material_parts(id) ON DELETE CASCADE,
  brand       TEXT NOT NULL,
  model       TEXT NOT NULL,
  year_range  TEXT,
  engine_cc   INTEGER,
  note        TEXT
);

CREATE TABLE material_movements (
  id               TEXT PRIMARY KEY,
  material_id      TEXT NOT NULL REFERENCES material_parts(id),
  type             TEXT NOT NULL,
  quantity         INTEGER NOT NULL,
  happened_at      TIMESTAMPTZ NOT NULL,
  unit_price_twd   INTEGER,
  service_order_id TEXT,
  note             TEXT
);

CREATE INDEX ON material_fitments(material_id);
CREATE INDEX ON material_movements(material_id);
CREATE INDEX ON material_movements(happened_at DESC);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER material_parts_updated_at
  BEFORE UPDATE ON material_parts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
