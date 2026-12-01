-- Restore public.contact_messages.
--
-- Migrations 20260803082048 / 20260803082108 / 20260805082456 created this
-- table and its policies, and their versions are recorded in
-- supabase_migrations.schema_migrations, but the table does not exist in
-- production (the history was reconciled without the objects being created).
-- The /contact page inserts into it, so the contact form always failed.
--
-- Idempotent: safe on databases where the table already exists.

CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

REVOKE ALL ON public.contact_messages FROM PUBLIC, anon, authenticated;
GRANT INSERT ON public.contact_messages TO anon, authenticated;
GRANT SELECT ON public.contact_messages TO authenticated;
GRANT ALL ON public.contact_messages TO service_role;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "contact_messages_insert_any" ON public.contact_messages;
DROP POLICY IF EXISTS "contact_messages_insert_valid" ON public.contact_messages;
CREATE POLICY "contact_messages_insert_valid" ON public.contact_messages
FOR INSERT TO anon, authenticated
WITH CHECK (
  length(btrim(name)) > 0
  AND length(btrim(email)) BETWEEN 3 AND 320
  AND length(btrim(message)) BETWEEN 1 AND 5000
  AND (user_id IS NULL OR user_id = auth.uid())
);

DROP POLICY IF EXISTS "contact_messages_admin_read" ON public.contact_messages;
CREATE POLICY "contact_messages_admin_read" ON public.contact_messages
FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "contact_messages_read_own" ON public.contact_messages;
CREATE POLICY "contact_messages_read_own" ON public.contact_messages
FOR SELECT TO authenticated USING (user_id IS NOT NULL AND user_id = auth.uid());
