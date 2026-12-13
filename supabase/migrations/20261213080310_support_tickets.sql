-- Support tickets: users open a ticket, follow its status and talk to the
-- support team in a thread. Staff (admin / moderator) see every ticket,
-- reply and change its status. Replies notify the other side.
--
-- Clients only ever INSERT tickets and messages. Author, staff flag and the
-- ticket status are set by triggers, never trusted from the request.

CREATE TYPE public.support_ticket_status AS ENUM ('open', 'answered', 'closed');

CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('admin', 'moderator')
  )
$$;

REVOKE EXECUTE ON FUNCTION public.is_staff(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_staff(uuid) TO authenticated;

CREATE TABLE public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'other'
    CHECK (category IN ('account', 'verification', 'payment', 'order', 'technical', 'other')),
  subject text NOT NULL CHECK (length(btrim(subject)) BETWEEN 3 AND 150),
  status public.support_ticket_status NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_reply_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX support_tickets_user_idx ON public.support_tickets (user_id, last_reply_at DESC);
CREATE INDEX support_tickets_status_idx ON public.support_tickets (status, last_reply_at DESC);

CREATE TABLE public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 5000),
  is_staff boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX support_messages_ticket_idx ON public.support_messages (ticket_id, created_at);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

-- Tickets: owner and staff read; owner creates; only staff change status.
CREATE POLICY support_tickets_read ON public.support_tickets
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_staff((SELECT auth.uid())));

CREATE POLICY support_tickets_insert_own ON public.support_tickets
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND status = 'open');

CREATE POLICY support_tickets_update_staff ON public.support_tickets
  FOR UPDATE TO authenticated
  USING (public.is_staff((SELECT auth.uid())))
  WITH CHECK (public.is_staff((SELECT auth.uid())));

-- Messages: visible with the ticket; the owner writes while the ticket is not
-- closed, staff always. No updates or deletes from clients.
CREATE POLICY support_messages_read ON public.support_messages
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.support_tickets t
    WHERE t.id = support_messages.ticket_id
      AND (t.user_id = (SELECT auth.uid()) OR public.is_staff((SELECT auth.uid())))
  ));

CREATE POLICY support_messages_insert ON public.support_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = support_messages.ticket_id
        AND (
          (t.user_id = (SELECT auth.uid()) AND t.status <> 'closed')
          OR public.is_staff((SELECT auth.uid()))
        )
    )
  );

GRANT SELECT, INSERT, UPDATE ON public.support_tickets TO authenticated;
GRANT SELECT, INSERT ON public.support_messages TO authenticated;
REVOKE ALL ON public.support_tickets FROM anon;
REVOKE ALL ON public.support_messages FROM anon;

-- Staff may only change a ticket's status; every other column is fixed.
CREATE OR REPLACE FUNCTION public.support_tickets_guard_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF COALESCE(auth.role(), 'service_role') = 'service_role' THEN
    NEW.updated_at := now();
    RETURN NEW;
  END IF;
  IF NEW.user_id <> OLD.user_id
     OR NEW.subject <> OLD.subject
     OR NEW.category <> OLD.category
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Only the ticket status can be changed';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE TRIGGER support_tickets_guard_update_trg
  BEFORE UPDATE ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.support_tickets_guard_update();

-- The staff flag comes from the author's role, never from the request.
CREATE OR REPLACE FUNCTION public.support_messages_set_author()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  NEW.is_staff := public.is_staff(NEW.author_id);
  NEW.created_at := now();
  RETURN NEW;
END $$;

CREATE TRIGGER support_messages_set_author_trg
  BEFORE INSERT ON public.support_messages
  FOR EACH ROW EXECUTE FUNCTION public.support_messages_set_author();

-- After a message: move the ticket status and notify the other side.
CREATE OR REPLACE FUNCTION public.support_messages_after_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  t public.support_tickets%ROWTYPE;
BEGIN
  SELECT * INTO t FROM public.support_tickets WHERE id = NEW.ticket_id;

  IF NEW.is_staff AND NEW.author_id <> t.user_id THEN
    UPDATE public.support_tickets
      SET status = CASE WHEN status = 'closed' THEN status ELSE 'answered' END,
          last_reply_at = now()
      WHERE id = t.id;

    INSERT INTO public.notifications (user_id, type, title, message, link, is_read)
    VALUES (t.user_id, 'system', 'رد جديد من الدعم الفني',
            'وصلك رد على تذكرتك: ' || t.subject, '/support/' || t.id, false);
  ELSE
    UPDATE public.support_tickets
      SET status = 'open', last_reply_at = now()
      WHERE id = t.id;

    INSERT INTO public.notifications (user_id, type, title, message, link, is_read)
    SELECT r.user_id, 'system', 'رسالة دعم جديدة', t.subject, '/support/' || t.id, false
    FROM (SELECT DISTINCT user_id FROM public.user_roles WHERE role IN ('admin', 'moderator')) r
    WHERE r.user_id <> NEW.author_id;
  END IF;

  RETURN NEW;
END $$;

CREATE TRIGGER support_messages_after_insert_trg
  AFTER INSERT ON public.support_messages
  FOR EACH ROW EXECUTE FUNCTION public.support_messages_after_insert();

REVOKE EXECUTE ON FUNCTION public.support_tickets_guard_update() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.support_messages_set_author() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.support_messages_after_insert() FROM PUBLIC, anon, authenticated;
