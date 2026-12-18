-- Follow-up for the support tables:
-- 1. Supabase's default privileges gave authenticated every right on the new
--    tables (DELETE, TRUNCATE, ...). Keep only what the app uses.
-- 2. is_staff(uuid) was callable by any signed-in user through
--    /rest/v1/rpc/is_staff, so anyone could check whether a given account is
--    staff. Policies now call is_current_user_staff(), which only answers for
--    the caller; is_staff(uuid) stays for SECURITY DEFINER triggers only.

REVOKE ALL ON public.support_tickets FROM anon, authenticated;
REVOKE ALL ON public.support_messages FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.support_tickets TO authenticated;
GRANT SELECT, INSERT ON public.support_messages TO authenticated;

CREATE OR REPLACE FUNCTION public.is_current_user_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.is_staff(auth.uid())
$$;

REVOKE EXECUTE ON FUNCTION public.is_current_user_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_staff() TO authenticated;

DROP POLICY support_tickets_read ON public.support_tickets;
CREATE POLICY support_tickets_read ON public.support_tickets
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_current_user_staff()));

DROP POLICY support_tickets_update_staff ON public.support_tickets;
CREATE POLICY support_tickets_update_staff ON public.support_tickets
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_current_user_staff()))
  WITH CHECK ((SELECT public.is_current_user_staff()));

DROP POLICY support_messages_read ON public.support_messages;
CREATE POLICY support_messages_read ON public.support_messages
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.support_tickets t
    WHERE t.id = support_messages.ticket_id
      AND (t.user_id = (SELECT auth.uid()) OR (SELECT public.is_current_user_staff()))
  ));

DROP POLICY support_messages_insert ON public.support_messages;
CREATE POLICY support_messages_insert ON public.support_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = support_messages.ticket_id
        AND (
          (t.user_id = (SELECT auth.uid()) AND t.status <> 'closed')
          OR (SELECT public.is_current_user_staff())
        )
    )
  );

REVOKE EXECUTE ON FUNCTION public.is_staff(uuid) FROM PUBLIC, anon, authenticated;
