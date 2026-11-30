-- Fix: orders_guard_update blocked every server-side order update.
--
-- The guard identified the caller only via auth.uid(). Requests made with the
-- service_role key (Stripe webhook, order-workflow, refund-order,
-- create-checkout) carry no `sub` claim, so auth.uid() is NULL and the guard
-- raised 'Not a party to this order'. That made record_seller_pending_payment,
-- complete_order_and_release and record_refund_accounting fail on their
-- UPDATE of public.orders, so a paid order could never be activated,
-- completed or refunded.
--
-- Trusted contexts are service_role requests and direct database sessions
-- (no JWT, e.g. migrations). auth.role() reads the request JWT, so it is
-- correct inside SECURITY DEFINER. Client rules are unchanged.

CREATE OR REPLACE FUNCTION public.orders_guard_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF COALESCE(auth.role(), 'service_role') = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Identity columns are always immutable via this path
  IF NEW.id <> OLD.id
     OR NEW.buyer_id <> OLD.buyer_id
     OR NEW.seller_id <> OLD.seller_id
     OR NEW.service_id IS DISTINCT FROM OLD.service_id
     OR NEW.project_id IS DISTINCT FROM OLD.project_id
     OR NEW.price <> OLD.price
     OR NEW.package_type IS DISTINCT FROM OLD.package_type
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Cannot modify protected order fields';
  END IF;

  IF auth.uid() = OLD.buyer_id THEN
    -- Buyer may edit requirements and confirm completion
    IF NEW.delivered_at IS DISTINCT FROM OLD.delivered_at THEN
      RAISE EXCEPTION 'Buyer cannot change delivered_at';
    END IF;
    IF NEW.status NOT IN (OLD.status, 'completed', 'cancelled') THEN
      RAISE EXCEPTION 'Buyer cannot set status to %', NEW.status;
    END IF;
  ELSIF auth.uid() = OLD.seller_id THEN
    -- Seller may update status and delivered_at; not requirements
    IF NEW.requirements IS DISTINCT FROM OLD.requirements THEN
      RAISE EXCEPTION 'Seller cannot modify requirements';
    END IF;
  ELSE
    RAISE EXCEPTION 'Not a party to this order';
  END IF;

  RETURN NEW;
END $function$;

REVOKE EXECUTE ON FUNCTION public.orders_guard_update() FROM PUBLIC, anon, authenticated;
