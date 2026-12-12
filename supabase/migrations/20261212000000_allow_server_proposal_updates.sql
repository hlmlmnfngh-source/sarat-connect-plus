-- Fix: proposals were finalised in the browser before the buyer paid.
--
-- Accepting a proposal marked it accepted and rejected every other pending
-- proposal from the client, then opened Stripe Checkout. If the buyer closed
-- or cancelled the checkout, all the other freelancers' offers were already
-- rejected and the project had no way back.
--
-- Proposals are now finalised by the stripe-webhook function once the payment
-- is confirmed. That request uses the service_role key, where auth.uid() is
-- NULL, so proposals_guard_update rejected it ('Not authorized to update this
-- proposal'). Let trusted contexts (service_role requests and direct database
-- sessions with no JWT) through, exactly like orders_guard_update. Client
-- rules are unchanged.

CREATE OR REPLACE FUNCTION public.proposals_guard_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  is_buyer boolean;
BEGIN
  -- Immutable identity columns for everyone
  IF NEW.project_id <> OLD.project_id OR NEW.freelancer_id <> OLD.freelancer_id THEN
    RAISE EXCEPTION 'Cannot change project_id or freelancer_id';
  END IF;

  IF COALESCE(auth.role(), 'service_role') = 'service_role' THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = OLD.project_id AND p.buyer_id = auth.uid())
    INTO is_buyer;

  IF auth.uid() = OLD.freelancer_id THEN
    -- Freelancer may edit cover_letter, price, delivery_days, portfolio_samples while pending; may withdraw
    IF NEW.status NOT IN (OLD.status, 'withdrawn') THEN
      RAISE EXCEPTION 'Freelancer cannot change proposal status to %', NEW.status;
    END IF;
  ELSIF is_buyer THEN
    -- Buyer may only change status (accept/reject); cannot edit price or cover_letter
    IF NEW.price <> OLD.price
       OR NEW.cover_letter <> OLD.cover_letter
       OR NEW.delivery_days <> OLD.delivery_days
       OR NEW.portfolio_samples IS DISTINCT FROM OLD.portfolio_samples THEN
      RAISE EXCEPTION 'Buyer cannot modify proposal content fields';
    END IF;
  ELSE
    RAISE EXCEPTION 'Not authorized to update this proposal';
  END IF;

  RETURN NEW;
END $function$;

REVOKE EXECUTE ON FUNCTION public.proposals_guard_update() FROM PUBLIC, anon, authenticated;
