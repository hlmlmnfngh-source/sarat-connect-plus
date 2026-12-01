-- Order lifecycle fixes found while preparing for launch.
--
-- 1. order-workflow moves orders to 'revision' when the buyer asks for
--    changes, but order_status had no such value, so every revision request
--    failed. Add it.
--
-- 2. Clients could change order status directly through the Data API (the
--    guard only blocked identity columns). A seller could mark an order
--    delivered or cancelled without delivering, and a buyer could cancel a
--    paid order without the refund flow. All transitions now go through the
--    order-workflow / refund-order / Stripe webhook functions (service_role).
--    The only client edit left is the buyer updating requirements before the
--    work is delivered.

ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'revision' AFTER 'delivered';

CREATE OR REPLACE FUNCTION public.orders_guard_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Server-side workflows (service_role) and direct DB sessions are trusted.
  IF COALESCE(auth.role(), 'service_role') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS DISTINCT FROM OLD.buyer_id THEN
    IF auth.uid() = OLD.seller_id THEN
      RAISE EXCEPTION 'Sellers update orders through the order workflow';
    END IF;
    RAISE EXCEPTION 'Not a party to this order';
  END IF;

  -- Buyer: requirements only, and only before the work is delivered.
  IF NEW.id <> OLD.id
     OR NEW.buyer_id <> OLD.buyer_id
     OR NEW.seller_id <> OLD.seller_id
     OR NEW.service_id IS DISTINCT FROM OLD.service_id
     OR NEW.project_id IS DISTINCT FROM OLD.project_id
     OR NEW.price <> OLD.price
     OR NEW.package_type IS DISTINCT FROM OLD.package_type
     OR NEW.created_at <> OLD.created_at
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.deadline IS DISTINCT FROM OLD.deadline
     OR NEW.delivered_at IS DISTINCT FROM OLD.delivered_at
     OR NEW.completed_at IS DISTINCT FROM OLD.completed_at
     OR NEW.paid_at IS DISTINCT FROM OLD.paid_at
     OR NEW.refunded_at IS DISTINCT FROM OLD.refunded_at
     OR NEW.stripe_session_id IS DISTINCT FROM OLD.stripe_session_id
     OR NEW.stripe_payment_intent_id IS DISTINCT FROM OLD.stripe_payment_intent_id
     OR NEW.stripe_refund_id IS DISTINCT FROM OLD.stripe_refund_id
     OR NEW.commission_rate IS DISTINCT FROM OLD.commission_rate THEN
    RAISE EXCEPTION 'Order status and payment fields change only through the order workflow';
  END IF;

  IF OLD.status NOT IN ('pending', 'active') THEN
    RAISE EXCEPTION 'Requirements can no longer be changed for this order';
  END IF;

  RETURN NEW;
END $function$;

REVOKE EXECUTE ON FUNCTION public.orders_guard_update() FROM PUBLIC, anon, authenticated;
