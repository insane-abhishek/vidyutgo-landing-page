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
