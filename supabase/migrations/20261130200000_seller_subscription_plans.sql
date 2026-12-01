-- Seller subscription plans (free / pro / business).
--
--   free      20% commission, max 3 active services, featured_rank 0
--   pro       15% commission, unlimited services,    featured_rank 1
--   business  10% commission, unlimited services,    featured_rank 2
--
-- The commission rate is captured on each order at checkout and never
-- re-derived afterwards, so a plan change mid-order cannot change the
-- seller's share. All accounting functions read the stored rate.
--
-- Function bodies for record_seller_pending_payment and
-- record_refund_accounting are the live definitions audited on 2026-11-30;
-- only the rate lines change.

-- ---------------------------------------------------------------------------
-- a) Subscriptions table (written only by service_role from the Stripe webhook)
-- ---------------------------------------------------------------------------
CREATE TABLE public.seller_subscriptions (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free','pro','business')),
  status text NOT NULL DEFAULT 'inactive',
  stripe_customer_id text,
  stripe_subscription_id text UNIQUE,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.seller_subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.seller_subscriptions TO authenticated;
GRANT ALL ON public.seller_subscriptions TO service_role;
ALTER TABLE public.seller_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY seller_subscriptions_select_own ON public.seller_subscriptions
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE TRIGGER trg_seller_subscriptions_updated BEFORE UPDATE ON public.seller_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- b) Plan helpers (service_role only)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_seller_plan(p_seller_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT plan FROM public.seller_subscriptions
      WHERE user_id = p_seller_id AND status IN ('active','trialing')),
    'free')
$$;

CREATE OR REPLACE FUNCTION public.plan_commission_rate(p_plan text) RETURNS numeric
LANGUAGE sql IMMUTABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (CASE p_plan WHEN 'business' THEN 0.10 WHEN 'pro' THEN 0.15 ELSE 0.20 END)::numeric
$$;

CREATE OR REPLACE FUNCTION public.get_seller_commission_rate(p_seller_id uuid) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.plan_commission_rate(public.get_seller_plan(p_seller_id))
$$;

CREATE OR REPLACE FUNCTION public.plan_featured_rank(p_plan text) RETURNS smallint
LANGUAGE sql IMMUTABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (CASE p_plan WHEN 'business' THEN 2 WHEN 'pro' THEN 1 ELSE 0 END)::smallint
$$;

REVOKE EXECUTE ON FUNCTION
  public.get_seller_plan(uuid),
  public.plan_commission_rate(text),
  public.get_seller_commission_rate(uuid),
  public.plan_featured_rank(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.get_seller_plan(uuid),
  public.plan_commission_rate(text),
  public.get_seller_commission_rate(uuid),
  public.plan_featured_rank(text)
  TO service_role;

-- ---------------------------------------------------------------------------
-- c) Per-order commission rate
-- ---------------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN commission_rate numeric(5,4) NOT NULL DEFAULT 0.2000
  CHECK (commission_rate >= 0 AND commission_rate <= 1);

-- Orders are created only by the create-checkout Edge Function (service_role).
-- No client code inserts orders, so the client INSERT path is closed.
DROP POLICY IF EXISTS orders_insert_buyer ON public.orders;

-- Defence in depth: outside trusted contexts (service_role requests or direct
-- database sessions without a JWT) the rate is computed server-side on INSERT
-- and is read-only on UPDATE. auth.role() reads the request JWT, so it is
-- correct inside SECURITY DEFINER, unlike current_user.
CREATE OR REPLACE FUNCTION public.orders_guard_commission() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF COALESCE(auth.role(), 'service_role') = 'service_role' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.commission_rate := public.get_seller_commission_rate(NEW.seller_id);
  ELSIF NEW.commission_rate IS DISTINCT FROM OLD.commission_rate THEN
    RAISE EXCEPTION 'commission_rate is read-only';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER orders_guard_commission_trg BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.orders_guard_commission();
REVOKE EXECUTE ON FUNCTION public.orders_guard_commission() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- d) Accounting: use the rate stored on the order
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_seller_pending_payment(
  p_order_id uuid,
  p_stripe_event_id text,
  p_stripe_session_id text,
  p_stripe_payment_intent_id text,
  p_gross_amount numeric,
  p_currency text DEFAULT 'usd'::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_seller_transaction_id UUID;
  v_seller_net NUMERIC(12,2);
  v_platform_fee NUMERIC(12,2);
  v_existing_event TEXT;
  v_inserted_event TEXT;
BEGIN
  IF lower(p_currency) <> 'usd' THEN
    RAISE EXCEPTION 'Unsupported currency: %', p_currency;
  END IF;

  IF p_gross_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found: %', p_order_id;
  END IF;

  -- The order in our database is the source of truth, not Stripe metadata.
  SELECT id INTO v_existing_event FROM public.stripe_events WHERE id = p_stripe_event_id;
  IF v_existing_event IS NOT NULL THEN
    RETURN jsonb_build_object('success', true, 'duplicate', true, 'order_id', p_order_id);
  END IF;

  IF ROUND(v_order.price, 2) <> ROUND(p_gross_amount, 2) THEN
    RAISE EXCEPTION 'Payment amount mismatch. Order price: %, received: %',
      v_order.price, p_gross_amount;
  END IF;

  v_seller_net := ROUND(p_gross_amount * (1 - v_order.commission_rate), 2);
  v_platform_fee := ROUND(p_gross_amount - v_seller_net, 2);

  INSERT INTO public.wallet_accounts (user_id) VALUES (v_order.seller_id)
  ON CONFLICT (user_id) DO NOTHING;

  -- The unique primary key prevents duplicate processing.
  INSERT INTO public.stripe_events (id, type)
  VALUES (p_stripe_event_id, 'checkout.session.completed')
  ON CONFLICT (id) DO NOTHING
  RETURNING id INTO v_inserted_event;

  IF v_inserted_event IS NULL THEN
    RETURN jsonb_build_object('success', true, 'duplicate', true, 'order_id', p_order_id);
  END IF;

  UPDATE public.orders
  SET status = 'active',
      stripe_session_id = p_stripe_session_id,
      stripe_payment_intent_id = p_stripe_payment_intent_id,
      paid_at = COALESCE(paid_at, now())
  WHERE id = p_order_id;

  INSERT INTO public.transactions (
    user_id, type, amount, status, reference_id, description,
    stripe_session_id, stripe_payment_intent_id, currency)
  VALUES (
    v_order.buyer_id, 'purchase', p_gross_amount, 'completed', p_order_id,
    'Payment for order ' || p_order_id,
    p_stripe_session_id, p_stripe_payment_intent_id, 'usd');

  INSERT INTO public.transactions (
    user_id, type, amount, status, reference_id, description,
    stripe_payment_intent_id, currency)
  VALUES (
    v_order.seller_id, 'earning', v_seller_net, 'pending', p_order_id,
    'Pending earning from order ' || p_order_id || ' — ' ||
      trim(to_char(v_order.commission_rate * 100, 'FM990.##')) || '% platform fee',
    p_stripe_payment_intent_id, 'usd')
  RETURNING id INTO v_seller_transaction_id;

  UPDATE public.wallet_accounts
  SET pending_balance = pending_balance + v_seller_net, updated_at = now()
  WHERE user_id = v_order.seller_id;

  INSERT INTO public.wallet_ledger (
    user_id, order_id, transaction_id, entry_type, bucket, amount, currency,
    external_reference, description)
  VALUES (
    v_order.seller_id, p_order_id, v_seller_transaction_id, 'seller_pending',
    'pending', v_seller_net, 'usd',
    'stripe_event:' || p_stripe_event_id,
    'Seller pending balance for order ' || p_order_id);

  RETURN jsonb_build_object(
    'success', true,
    'duplicate', false,
    'order_id', p_order_id,
    'gross_amount', p_gross_amount,
    'commission_rate', v_order.commission_rate,
    'seller_pending', v_seller_net,
    'platform_fee', v_platform_fee);
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_refund_accounting(
  p_order_id uuid,
  p_refund_id text,
  p_payment_intent_id text,
  p_refund_amount numeric,
  p_currency text DEFAULT 'usd'::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_wallet public.wallet_accounts%ROWTYPE;
  v_seller_transaction public.transactions%ROWTYPE;
  v_seller_refund NUMERIC(12,2);
  v_existing UUID;
  v_bucket TEXT;
BEGIN
  IF lower(p_currency) <> 'usd' THEN RAISE EXCEPTION 'Unsupported currency: %', p_currency; END IF;
  IF p_refund_amount <= 0 THEN RAISE EXCEPTION 'Refund amount must be greater than zero'; END IF;

  SELECT id INTO v_existing FROM public.wallet_ledger WHERE external_reference = 'refund:' || p_refund_id;
  IF v_existing IS NOT NULL THEN
    RETURN jsonb_build_object('success', true, 'duplicate', true, 'order_id', p_order_id);
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found: %', p_order_id; END IF;
  IF ROUND(v_order.price, 2) <> ROUND(p_refund_amount, 2) THEN
    RAISE EXCEPTION 'Only full refunds are supported. Order price: %, refund: %', v_order.price, p_refund_amount;
  END IF;

  SELECT * INTO v_wallet FROM public.wallet_accounts WHERE user_id = v_order.seller_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Seller wallet not found: %', v_order.seller_id; END IF;

  SELECT * INTO v_seller_transaction FROM public.transactions
  WHERE reference_id = p_order_id AND user_id = v_order.seller_id AND type = 'earning'
  ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Seller earning not found for order: %', p_order_id; END IF;

  -- Reverse exactly what was credited; the stored rate must agree with it.
  v_seller_refund := ROUND(v_order.price * (1 - v_order.commission_rate), 2);
  IF ROUND(v_seller_transaction.amount, 2) <> v_seller_refund THEN
    RAISE EXCEPTION 'Seller earning % does not match order commission (expected %)',
      v_seller_transaction.amount, v_seller_refund;
  END IF;

  IF v_seller_transaction.status = 'pending' THEN
    IF v_wallet.pending_balance < v_seller_refund THEN RAISE EXCEPTION 'Insufficient seller pending balance for refund'; END IF;
    v_bucket := 'pending';
    UPDATE public.wallet_accounts SET pending_balance = pending_balance - v_seller_refund, updated_at = now()
    WHERE user_id = v_order.seller_id;
  ELSIF v_seller_transaction.status = 'completed' THEN
    IF v_wallet.available_balance < v_seller_refund THEN RAISE EXCEPTION 'Insufficient seller available balance for refund'; END IF;
    v_bucket := 'available';
    UPDATE public.wallet_accounts SET available_balance = available_balance - v_seller_refund, updated_at = now()
    WHERE user_id = v_order.seller_id;
  ELSE
    RAISE EXCEPTION 'Seller earning is not refundable';
  END IF;

  INSERT INTO public.transactions (user_id, type, amount, status, reference_id, description, stripe_refund_id, stripe_payment_intent_id, currency) VALUES
    (v_order.buyer_id, 'refund', p_refund_amount, 'completed', p_order_id, 'Refund for order ' || p_order_id, p_refund_id, p_payment_intent_id, 'usd'),
    (v_order.seller_id, 'refund', -v_seller_refund, 'completed', p_order_id, 'Earning reversed for refunded order ' || p_order_id, p_refund_id, p_payment_intent_id, 'usd');

  INSERT INTO public.wallet_ledger (user_id, order_id, entry_type, bucket, amount, currency, external_reference, description)
  VALUES (v_order.seller_id, p_order_id, 'refund', v_bucket, -v_seller_refund, 'usd', 'refund:' || p_refund_id, 'Seller earning reversed for refund ' || p_refund_id);

  UPDATE public.orders
  SET status = 'cancelled', refunded_at = COALESCE(refunded_at, now()), stripe_refund_id = p_refund_id, updated_at = now()
  WHERE id = p_order_id;

  RETURN jsonb_build_object('success', true, 'duplicate', false, 'order_id', p_order_id,
    'refund_amount', p_refund_amount, 'seller_reversed', v_seller_refund);
END;
$function$;

-- CREATE OR REPLACE keeps existing ACLs, but restate them so this file is
-- self-describing.
REVOKE EXECUTE ON FUNCTION
  public.record_seller_pending_payment(uuid, text, text, text, numeric, text),
  public.record_refund_accounting(uuid, text, text, numeric, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.record_seller_pending_payment(uuid, text, text, text, numeric, text),
  public.record_refund_accounting(uuid, text, text, numeric, text)
  TO service_role;

-- ---------------------------------------------------------------------------
-- e) Free plan: at most 3 active services
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.services_enforce_plan_limit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count int;
BEGIN
  IF NEW.status = 'active' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'active') THEN
    -- Serialise activations per seller so two concurrent requests cannot both pass.
    PERFORM pg_advisory_xact_lock(hashtext(NEW.seller_id::text));
    IF public.get_seller_plan(NEW.seller_id) = 'free' THEN
      SELECT count(*) INTO v_count FROM public.services
      WHERE seller_id = NEW.seller_id AND status = 'active' AND id <> NEW.id;
      IF v_count >= 3 THEN
        RAISE EXCEPTION 'SERVICE_LIMIT_REACHED: free plan allows 3 active services';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER services_plan_limit_trg BEFORE INSERT OR UPDATE OF status ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.services_enforce_plan_limit();
REVOKE EXECUTE ON FUNCTION public.services_enforce_plan_limit() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- f) featured_rank: always derived from the seller's plan
-- ---------------------------------------------------------------------------
ALTER TABLE public.services ADD COLUMN featured_rank smallint NOT NULL DEFAULT 0;
CREATE INDEX idx_services_featured_rank ON public.services (featured_rank DESC, created_at DESC);

-- Recomputed on every write, so any value a client sends is overwritten.
CREATE OR REPLACE FUNCTION public.services_set_featured_rank() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.featured_rank := public.plan_featured_rank(public.get_seller_plan(NEW.seller_id));
  RETURN NEW;
END $$;

CREATE TRIGGER services_featured_rank_trg BEFORE INSERT OR UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.services_set_featured_rank();

-- When a subscription changes, touch the seller's services; the BEFORE
-- trigger above writes the new rank. status is not touched, so the plan
-- limit trigger (UPDATE OF status) does not fire here.
CREATE OR REPLACE FUNCTION public.seller_subscriptions_sync_rank() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.services SET featured_rank = 0
  WHERE seller_id = COALESCE(NEW.user_id, OLD.user_id);
  RETURN NULL;
END $$;

CREATE TRIGGER seller_subscriptions_sync_rank_trg
  AFTER INSERT OR UPDATE OR DELETE ON public.seller_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.seller_subscriptions_sync_rank();

REVOKE EXECUTE ON FUNCTION
  public.services_set_featured_rank(),
  public.seller_subscriptions_sync_rank()
  FROM PUBLIC, anon, authenticated;
