-- V014 — org_site.station_id is unique (one station belongs to one organisation site).
-- Closes the cross-tenant analytics scope hole: a second organisation could bind a
-- station already operated by another org and read its product analytics through the
-- site-scoped query. V013 carries the constraint for fresh installs; this migration
-- adds it to databases that applied V013 before the constraint existed (idempotent).

BEGIN
  EXECUTE IMMEDIATE 'ALTER TABLE org_site ADD CONSTRAINT uq_org_site_station UNIQUE (station_id)';
EXCEPTION
  WHEN OTHERS THEN
    -- ORA-02261: such unique/primary key already exists
    -- ORA-01408: such column list already indexed
    -- ORA-00955: name is already used by an existing object
    IF SQLCODE NOT IN (-2261, -1408, -955) THEN
      RAISE;
    END IF;
END;
/
