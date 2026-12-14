-- Lock the Supabase Data API (PostgREST) out of the application tables.
--
-- The app reaches Postgres only through DATABASE_URL as the table owner, which
-- bypasses RLS and does not use the Supabase API roles. Until now every table of
-- the public schema was created without RLS, so a project that exposes `public`
-- through the Data API with the legacy auto-grants let anyone holding the
-- (public by design) anon key read and write users, sessions and reset tokens.
--
-- 1. Enable RLS, with no policies, on every table of the public schema that this
--    role owns: a Data API role that still holds a grant gets zero rows.
-- 2. Revoke every privilege of the `anon` and `authenticated` roles on the
--    schema's tables and sequences, now and for objects this role creates later.
--    The roles exist only on Supabase; plain Postgres skips the step.
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tableowner = current_user
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
--> statement-breakpoint
DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', r);
    END IF;
  END LOOP;
END $$;
