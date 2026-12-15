-- Lahza (https://lahza.io) as a second payment provider.
--
-- Stripe can't run a platform account from Palestine, so the platform can
-- take card payments through Lahza instead. Lahza has no split payments or
-- connected accounts: the platform collects the whole amount, the seller's
-- share goes to their wallet as today, and staff pay withdrawals by bank
-- transfer to the payout details the seller saved.
--
-- Nothing changes until payment_settings.provider is switched to 'lahza'.

-- 1. Which provider new checkouts use. One row, readable by everyone so the
--    site can show the right payout setup; only SQL / service_role changes it.
CREATE TABLE IF NOT EXISTS public.payment_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  provider text NOT NULL DEFAULT 'stripe' CHECK (provider IN ('stripe', 'lahza')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.payment_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.payment_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payment_settings_read ON public.payment_settings;
CREATE POLICY payment_settings_read ON public.payment_settings
  FOR SELECT TO anon, authenticated USING (true);
REVOKE ALL ON public.payment_settings FROM anon, authenticated;
GRANT SELECT ON public.payment_settings TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.current_payment_provider()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE((SELECT provider FROM public.payment_settings WHERE id), 'stripe')
$$;
REVOKE EXECUTE ON FUNCTION public.current_payment_provider() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_payment_provider() TO anon, authenticated;

-- 2. Orders remember which provider took the payment, so refunds go back
--    through the same one even after the switch, and which proposal a
--    project payment hires (Lahza returns no metadata on verify).
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_provider text NOT NULL DEFAULT 'stripe'
    CHECK (payment_provider IN ('stripe', 'lahza')),
  ADD COLUMN IF NOT EXISTS lahza_reference text UNIQUE,
  ADD COLUMN IF NOT EXISTS proposal_id uuid REFERENCES public.proposals(id) ON DELETE SET NULL;

-- 3. Where staff send a seller's withdrawals when Lahza is the provider.
--    Only the seller reads or writes their row; staff read it through the
--    admin-withdrawals function (service_role).
CREATE TABLE IF NOT EXISTS public.seller_payout_details (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  account_holder text NOT NULL CHECK (char_length(btrim(account_holder)) BETWEEN 2 AND 120),
  bank_name text NOT NULL CHECK (char_length(btrim(bank_name)) BETWEEN 2 AND 120),
  account_number text NOT NULL CHECK (char_length(btrim(account_number)) BETWEEN 4 AND 64),
  phone text CHECK (phone IS NULL OR char_length(btrim(phone)) BETWEEN 6 AND 30),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.seller_payout_details ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS seller_payout_details_own ON public.seller_payout_details;
CREATE POLICY seller_payout_details_own ON public.seller_payout_details
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
REVOKE ALL ON public.seller_payout_details FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.seller_payout_details TO authenticated;

DROP TRIGGER IF EXISTS seller_payout_details_updated ON public.seller_payout_details;
CREATE TRIGGER seller_payout_details_updated
  BEFORE UPDATE ON public.seller_payout_details
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4. Can this seller be paid right now? Stripe: the Connect account is
--    onboarded. Lahza: payout details are saved. Only a yes/no leaves the
--    function, never the details themselves.
CREATE OR REPLACE FUNCTION public.seller_payment_ready(p_seller_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT CASE public.current_payment_provider()
    WHEN 'lahza' THEN EXISTS (
      SELECT 1 FROM public.seller_payout_details d WHERE d.user_id = p_seller_id)
    ELSE COALESCE((SELECT p.stripe_onboarded FROM public.profiles p WHERE p.id = p_seller_id), false)
  END
$$;
REVOKE EXECUTE ON FUNCTION public.seller_payment_ready(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.seller_payment_ready(uuid) TO anon, authenticated;

-- 5. Publishing a service needs a way to get paid, whichever provider is on.
DROP POLICY IF EXISTS services_insert_own ON public.services;
CREATE POLICY services_insert_own ON public.services
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = seller_id
    AND (
      status <> 'active'::service_status
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.email_verified = true
          AND p.verification_status = 'approved'
          AND public.seller_payment_ready(p.id)
      )
    )
  );

DROP POLICY IF EXISTS services_update_own ON public.services;
CREATE POLICY services_update_own ON public.services
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = seller_id)
  WITH CHECK (
    (SELECT auth.uid()) = seller_id
    AND (
      status <> 'active'::service_status
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.email_verified = true
          AND p.verification_status = 'approved'
          AND public.seller_payment_ready(p.id)
      )
    )
  );

-- 6. The payment columns are written by the server only. orders_guard_update
--    lists the columns a buyer may not touch; these new ones get their own
--    guard so that list does not have to be rewritten.
CREATE OR REPLACE FUNCTION public.orders_guard_payment_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF COALESCE(auth.role(), 'service_role') = 'service_role' THEN
    RETURN NEW;
  END IF;
  IF NEW.payment_provider IS DISTINCT FROM OLD.payment_provider
     OR NEW.lahza_reference IS DISTINCT FROM OLD.lahza_reference
     OR NEW.proposal_id IS DISTINCT FROM OLD.proposal_id THEN
    RAISE EXCEPTION 'Payment fields are read-only';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.orders_guard_payment_fields() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_guard_payment_fields_trg ON public.orders;
CREATE TRIGGER orders_guard_payment_fields_trg
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.orders_guard_payment_fields();
