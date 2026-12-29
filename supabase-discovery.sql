BEGIN;
SET LOCAL search_path = vidyutgo;
-- Review alone never publishes a charger. Reset consent after any material
-- edit, after check_review has moved the listing back to draft.
ALTER TABLE listings ADD COLUMN discoverable boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT publish_only_approved CHECK (NOT discoverable OR status = 'approved');
GRANT UPDATE(discoverable) ON listings TO market_member;
CREATE FUNCTION reset_publication() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status <> 'approved' THEN NEW.discoverable := false; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER reset_publication BEFORE UPDATE ON listings
  FOR EACH ROW EXECUTE FUNCTION reset_publication();

-- Match against a fixed set of city centres. Never project host-entered text,
-- reviewer fields, owner IDs, or individual address/coordinate information.
CREATE FUNCTION discover_chargers() RETURNS TABLE (
  id uuid, city text, lat float8, lng float8, site text, connector text,
  power float8, price float8
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, vidyutgo AS $$
  SELECT l.id, c.name, c.lat::float8, c.lng::float8, l.site, l.connector,
         l.power::float8, l.price::float8
  FROM vidyutgo.listings l
  JOIN vidyutgo.profiles driver ON driver.id = nullif(current_setting('market.uid',true),'')::uuid
  LEFT JOIN (VALUES
    ('Bengaluru', 12.9716, 77.5946), ('Mysuru', 12.2958, 76.6394),
    ('Mumbai', 19.0760, 72.8777), ('Pune', 18.5204, 73.8567),
    ('Hyderabad', 17.3850, 78.4867), ('Chennai', 13.0827, 80.2707),
    ('Delhi', 28.6139, 77.2090), ('New Delhi', 28.6139, 77.2090),
    ('Kolkata', 22.5726, 88.3639), ('Ahmedabad', 23.0225, 72.5714),
    ('Jaipur', 26.9124, 75.7873), ('Kochi', 9.9312, 76.2673),
    ('Gurugram', 28.4595, 77.0266), ('Noida', 28.5355, 77.3910),
    ('Coimbatore', 11.0168, 76.9558), ('Mangaluru', 12.9141, 74.8560)
  ) AS c(name,lat,lng) ON lower(c.name) = CASE lower(trim(l.city))
    WHEN 'bangalore' THEN 'bengaluru' WHEN 'mysore' THEN 'mysuru'
    WHEN 'gurgaon' THEN 'gurugram' WHEN 'mangalore' THEN 'mangaluru'
    ELSE lower(trim(l.city)) END
  WHERE driver.can_drive AND l.status = 'approved' AND l.discoverable
  ORDER BY l.id
$$;
REVOKE ALL ON FUNCTION discover_chargers() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION discover_chargers() TO market_member;

COMMIT;
