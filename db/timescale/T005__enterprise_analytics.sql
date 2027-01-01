-- T005 — Enterprise analytics (REG-04/REG-06).
-- Immutable usage events, product analytics separation (demo/test/production),
-- ROI snapshots and Optimise overrides. Timescale hypertables keyed by ts.
-- Idempotent: safe under repeated migrate runs.

CREATE TABLE IF NOT EXISTS org_usage_event_ts (
  ts          TIMESTAMPTZ NOT NULL,
  org_id      BIGINT NOT NULL,
  site_id     BIGINT NULL,
  metric      TEXT NOT NULL,
  quantity    DOUBLE PRECISION NOT NULL,
  environment TEXT NOT NULL DEFAULT 'production'
    CHECK (environment IN ('demo','test','production'))
);
SELECT create_hypertable('org_usage_event_ts', 'ts', if_not_exists => TRUE);
CREATE INDEX IF NOT EXISTS ix_org_usage_ts ON org_usage_event_ts (org_id, ts DESC);
CREATE INDEX IF NOT EXISTS ix_org_usage_env ON org_usage_event_ts (environment, ts DESC);

CREATE TABLE IF NOT EXISTS roi_assumption_snapshot (
  ts               TIMESTAMPTZ NOT NULL,
  org_id           BIGINT NOT NULL,
  site_id          BIGINT NULL,
  baseline_kwh     DOUBLE PRECISION NOT NULL,
  optimised_kwh    DOUBLE PRECISION NOT NULL,
  tariff_inr_kwh   DOUBLE PRECISION NOT NULL,
  savings_inr      DOUBLE PRECISION NOT NULL,
  assumptions_json JSONB NOT NULL
);
SELECT create_hypertable('roi_assumption_snapshot', 'ts', if_not_exists => TRUE);
CREATE INDEX IF NOT EXISTS ix_roi_snap_org ON roi_assumption_snapshot (org_id, ts DESC);

CREATE TABLE IF NOT EXISTS optimise_override_ts (
  ts          TIMESTAMPTZ NOT NULL,
  org_id      BIGINT NOT NULL,
  site_id     BIGINT NOT NULL,
  requested_kw DOUBLE PRECISION NOT NULL,
  cap_kw      DOUBLE PRECISION NOT NULL,
  applied_kw  DOUBLE PRECISION NOT NULL,
  allowed     BOOLEAN NOT NULL,
  reason      TEXT NULL,
  explanation TEXT NOT NULL
);
SELECT create_hypertable('optimise_override_ts', 'ts', if_not_exists => TRUE);
CREATE INDEX IF NOT EXISTS ix_opt_ovr_site ON optimise_override_ts (org_id, site_id, ts DESC);

-- Continuous aggregate: hourly production-only usage (demo/test explicitly excluded).
CREATE MATERIALIZED VIEW IF NOT EXISTS org_usage_hourly_prod
WITH (timescaledb.continuous) AS
SELECT time_bucket('1 hour', ts) AS bucket,
       org_id,
       site_id,
       metric,
       SUM(quantity) AS total_quantity
  FROM org_usage_event_ts
 WHERE environment = 'production'
 GROUP BY bucket, org_id, site_id, metric
WITH NO DATA;
