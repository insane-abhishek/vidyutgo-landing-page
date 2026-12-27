CREATE ROLE market_member NOLOGIN NOSUPERUSER NOBYPASSRLS;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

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
