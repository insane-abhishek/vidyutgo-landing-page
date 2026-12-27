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
) LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT l.submission_id,l.submitted_at,h.name,l.title,l.city,l.site,l.connector,
         l.power::float8,l.price::float8
  FROM public.listings l JOIN public.profiles h ON h.id = l.owner_id
  JOIN public.profiles admin ON admin.id = nullif(current_setting('market.uid',true),'')::uuid
  WHERE admin.can_review AND admin.id <> l.owner_id AND l.status = 'pending'
  ORDER BY l.submitted_at
$$;

CREATE FUNCTION decide_review(attempt uuid, decision text, note text) RETURNS uuid
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  UPDATE public.listings l
  SET status = decision, reason = trim(note), reviewed_by = admin.id, reviewed_at = now()
  FROM public.profiles admin
  WHERE admin.id = nullif(current_setting('market.uid',true),'')::uuid
    AND admin.can_review AND admin.id <> l.owner_id
    AND l.status = 'pending' AND l.submission_id = attempt
    AND decision IN ('approved','rejected')
  RETURNING l.submission_id
$$;
REVOKE ALL ON FUNCTION review_queue(), decide_review(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION review_queue(), decide_review(uuid,text,text) TO market_member;
