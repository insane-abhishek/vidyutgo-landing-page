BEGIN;
CREATE SCHEMA vidyutgo;
REVOKE ALL ON SCHEMA vidyutgo FROM PUBLIC;
SET LOCAL search_path = vidyutgo;
CREATE ROLE market_member NOLOGIN;


CREATE TABLE accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL CHECK (length(email) BETWEEN 3 AND 254 AND email = lower(email)),
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions (
  digest text PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);

CREATE TABLE profiles (
  id uuid PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 60),
  can_drive boolean NOT NULL DEFAULT true,
  can_host boolean NOT NULL DEFAULT false
);
CREATE TABLE listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles ON DELETE CASCADE,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 2 AND 64),
  city text NOT NULL CHECK (length(trim(city)) BETWEEN 2 AND 50),
  site text NOT NULL CHECK (site IN ('Home','Workplace')),
  connector text NOT NULL CHECK (connector IN ('Type 2','CCS2','CHAdeMO','Bharat AC-001')),
  power numeric(5,2) NOT NULL CHECK (power BETWEEN 0.1 AND 500),
  price numeric(5,2) NOT NULL CHECK (price BETWEEN 0 AND 999),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX listings_by_owner ON listings(owner_id, created_at);

-- The API authenticates separately. Members have no privileges on accounts or sessions.
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE listings ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON profiles TO market_member;
GRANT SELECT, INSERT, DELETE, UPDATE(title, city, site, connector, power, price)
  ON listings TO market_member;
CREATE POLICY own_profile ON profiles FOR SELECT TO market_member
  USING (id = nullif(current_setting('market.uid', true), '')::uuid);
-- For ALL, PostgreSQL also uses USING as WITH CHECK for new rows.
CREATE POLICY own_host_inventory ON listings FOR ALL TO market_member
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = owner_id AND can_host));

-- Existing accounts and inventory remain private. No one is promoted on migration.
ALTER TABLE profiles ADD COLUMN can_review boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT separate_reviewer CHECK (NOT (can_host AND can_review));

ALTER TABLE listings
  ADD COLUMN status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','pending','approved','rejected')),
  ADD COLUMN submission_id uuid,
  ADD COLUMN submitted_at timestamptz,
  ADD COLUMN reason text,
  ADD COLUMN reviewed_at timestamptz,
  ADD COLUMN reviewed_by uuid REFERENCES profiles(id),
  ADD CONSTRAINT review_state CHECK (
    (submission_id IS NOT NULL) = (status <> 'draft')
    AND (submitted_at IS NOT NULL) = (status <> 'draft')
    AND (reviewed_by IS NOT NULL) = (status IN ('approved','rejected'))
    AND (reviewed_at IS NOT NULL) = (reviewed_by IS NOT NULL)
    AND (reason IS NOT NULL) = (reviewed_by IS NOT NULL)
    AND (reason IS NULL OR length(trim(reason)) BETWEEN 1 AND 500)
    AND reviewed_by IS DISTINCT FROM owner_id
  );

-- The old table-wide INSERT would also allow setting new review fields.
REVOKE INSERT ON listings FROM market_member;
GRANT INSERT(owner_id,title,city,site,connector,power,price) ON listings TO market_member;
GRANT UPDATE(status) ON listings TO market_member;

CREATE FUNCTION enforce_listing_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.title, NEW.city, NEW.site, NEW.connector, NEW.power, NEW.price)
     IS DISTINCT FROM (OLD.title, OLD.city, OLD.site, OLD.connector, OLD.power, OLD.price) THEN
    IF OLD.status = 'pending' THEN
      RAISE EXCEPTION 'Pending submission is locked' USING ERRCODE = '23514';
    END IF;
    NEW.status := 'draft';
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'pending' AND OLD.status IN ('draft','rejected') THEN
      NEW.submission_id := gen_random_uuid();
      NEW.submitted_at := now();
    ELSIF OLD.status = 'pending' AND NEW.status IN ('approved','rejected')
          AND current_user <> 'market_member' THEN
      -- Only the privileged decision function can populate reviewer metadata.
      RETURN NEW;
    ELSE
      RAISE EXCEPTION 'Invalid review transition' USING ERRCODE = '42501';
    END IF;
  ELSE
    RETURN NEW;
  END IF;
  IF NEW.status = 'draft' THEN
    NEW.submission_id := NULL;
    NEW.submitted_at := NULL;
  END IF;
  NEW.reason := NULL;
  NEW.reviewed_at := NULL;
  NEW.reviewed_by := NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER check_review BEFORE UPDATE ON listings
  FOR EACH ROW EXECUTE FUNCTION enforce_listing_review();

-- The two privileged operations expose only pending submissions. Identity comes
-- from the authenticated transaction, never a request parameter.
CREATE FUNCTION review_queue() RETURNS TABLE (
  submission_id uuid, submitted_at timestamptz, host_name text, title text, city text,
  site text, connector text, power float8, price float8
) LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, vidyutgo AS $$
  SELECT l.submission_id,l.submitted_at,h.name,l.title,l.city,l.site,l.connector,
         l.power::float8,l.price::float8
  FROM vidyutgo.listings l JOIN vidyutgo.profiles h ON h.id = l.owner_id
  JOIN vidyutgo.profiles admin ON admin.id = nullif(current_setting('market.uid',true),'')::uuid
  WHERE admin.can_review AND admin.id <> l.owner_id AND l.status = 'pending'
  ORDER BY l.submitted_at
$$;

CREATE FUNCTION decide_review(attempt uuid, decision text, note text) RETURNS uuid
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, vidyutgo AS $$
  UPDATE vidyutgo.listings l
  SET status = decision, reason = trim(note), reviewed_by = admin.id, reviewed_at = now()
  FROM vidyutgo.profiles admin
  WHERE admin.id = nullif(current_setting('market.uid',true),'')::uuid
    AND admin.can_review AND admin.id <> l.owner_id
    AND l.status = 'pending' AND l.submission_id = attempt
    AND decision IN ('approved','rejected')
  RETURNING l.submission_id
$$;
REVOKE ALL ON FUNCTION review_queue(), decide_review(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION review_queue(), decide_review(uuid,text,text) TO market_member;

GRANT UPDATE(name) ON profiles TO market_member;
CREATE POLICY edit_display_name ON profiles FOR UPDATE TO market_member
  USING (id = nullif(current_setting('market.uid', true), '')::uuid AND can_drive);

CREATE TABLE vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles ON DELETE CASCADE,
  model text NOT NULL CHECK (length(trim(model)) BETWEEN 2 AND 64),
  battery numeric(5,2) NOT NULL CHECK (battery BETWEEN 0.1 AND 999),
  connector text NOT NULL CHECK (connector IN ('Type 2','CCS2','CHAdeMO','Bharat AC-001')),
  preferred_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vehicles_by_owner ON vehicles(owner_id);
ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
GRANT SELECT, DELETE, INSERT(owner_id, model, battery, connector),
  UPDATE(model, battery, connector, preferred_at) ON vehicles TO market_member;
CREATE POLICY own_vehicles ON vehicles FOR ALL TO market_member
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = owner_id AND can_drive));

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


CREATE ROLE vidyut_api LOGIN NOINHERIT;
GRANT market_member TO vidyut_api;
GRANT USAGE ON SCHEMA vidyutgo TO vidyut_api, market_member;

-- The runtime authenticates accounts and provisions profiles. It must switch
-- to market_member inside a transaction for all member-owned rows.
GRANT SELECT, INSERT ON accounts TO vidyut_api;
GRANT SELECT, INSERT, DELETE ON sessions TO vidyut_api;
GRANT INSERT(id, name, can_host) ON profiles TO vidyut_api;
CREATE POLICY authenticate ON accounts FOR SELECT TO vidyut_api USING (true);
CREATE POLICY register ON accounts FOR INSERT TO vidyut_api WITH CHECK (true);
CREATE POLICY manage_sessions ON sessions TO vidyut_api USING (true) WITH CHECK (true);
CREATE POLICY register_profile ON profiles FOR INSERT TO vidyut_api WITH CHECK (NOT can_review);

-- Generate a password inside PostgreSQL; no credentials are embedded in this file.
CREATE TEMP TABLE setup_result(password text) ON COMMIT DROP;
INSERT INTO setup_result VALUES (replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));
DO $setup$
BEGIN
  EXECUTE format('ALTER ROLE vidyut_api PASSWORD %L', (SELECT password FROM setup_result));
END $setup$;
SELECT password AS render_database_password FROM pg_temp.setup_result;
COMMIT;
