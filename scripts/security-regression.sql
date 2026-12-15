-- Security regression suite (structural).
--
-- Verifies that the RLS policies and guard-trigger machinery protecting
-- profiles, messages, conversations, and reviews from disallowed writes
-- are still in place. Each assertion RAISEs on failure and aborts the
-- script with a non-zero exit code.
--
-- Run: psql -v ON_ERROR_STOP=1 -f scripts/security-regression.sql
--
-- These checks are structural (schema, ACLs, policy expressions, function
-- bodies) because DB-level roles in most environments (including this
-- sandbox) either bypass RLS or cannot SET ROLE to authenticated. The
-- companion Vitest suite exercises the Data API end-to-end for anyone
-- who wants request-level coverage.

\set ON_ERROR_STOP on
SET client_min_messages = WARNING;

-- --------------------------------------------------------------------------
-- 1. Guard triggers exist on each protected table.
-- --------------------------------------------------------------------------
DO $$
DECLARE
  expected text;
BEGIN
  FOREACH expected IN ARRAY ARRAY[
    'public.profiles::profiles_guard_update',
    'public.messages::messages_guard_update_trg',
    'public.conversations::conversations_guard_update',
    'public.orders::orders_guard_update_trg',
    'public.proposals::proposals_guard_update_trg'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE NOT t.tgisinternal
        AND (n.nspname || '.' || c.relname || '::' || t.tgname) = expected
    ) THEN
      RAISE EXCEPTION 'Missing guard trigger: %', expected;
    END IF;
  END LOOP;
  RAISE NOTICE '[OK] guard triggers present';
END $$;

-- --------------------------------------------------------------------------
-- 2. Guard functions must NOT be EXECUTE-able by anon or authenticated.
-- --------------------------------------------------------------------------
DO $$
DECLARE
  leaked text;
BEGIN
  FOR leaked IN
    SELECT p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'conversations_guard_update',
        'messages_guard_update',
        'profiles_guard_update',
        'orders_guard_update',
        'proposals_guard_update'
      )
      AND (
        has_function_privilege('authenticated', p.oid, 'EXECUTE')
        OR has_function_privilege('anon', p.oid, 'EXECUTE')
      )
  LOOP
    RAISE EXCEPTION
      'Guard function public.% must not be EXECUTE-able by anon/authenticated',
      leaked;
  END LOOP;
  RAISE NOTICE '[OK] guard functions locked down';
END $$;

-- --------------------------------------------------------------------------
-- 3. Function bodies still enforce their column allow/deny lists.
--     This catches regressions where someone rewrites a guard function and
--     silently removes a forbidden-column check.
-- --------------------------------------------------------------------------
DO $$
DECLARE
  body text;
  needle text;
  fn text;
BEGIN
  -- profiles_guard_update: must reject any change to each protected column.
  SELECT pg_get_functiondef(p.oid) INTO body
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'profiles_guard_update';
  FOREACH needle IN ARRAY ARRAY[
    'is_verified', 'rating', 'reviews_count',
    'seller_level', 'total_earnings', 'total_orders'
  ] LOOP
    IF body !~* ('NEW\.' || needle || '\s+IS DISTINCT FROM\s+OLD\.' || needle) THEN
      RAISE EXCEPTION
        'profiles_guard_update no longer guards column %', needle;
    END IF;
  END LOOP;

  -- messages_guard_update: must forbid changes to every column except is_read.
  SELECT pg_get_functiondef(p.oid) INTO body
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'messages_guard_update';
  FOREACH needle IN ARRAY ARRAY[
    'conversation_id', 'sender_id', 'receiver_id',
    'content', 'attachments', 'created_at'
  ] LOOP
    IF body !~* ('NEW\.' || needle) THEN
      RAISE EXCEPTION
        'messages_guard_update no longer references immutable column %', needle;
    END IF;
  END LOOP;
  IF body !~* 'auth\.uid\(\)\s*<>\s*OLD\.receiver_id' THEN
    RAISE EXCEPTION
      'messages_guard_update no longer restricts updates to the receiver';
  END IF;

  -- conversations_guard_update: must reject user_a / user_b changes.
  SELECT pg_get_functiondef(p.oid) INTO body
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'conversations_guard_update';
  IF body !~* 'NEW\.user_a\s*<>\s*OLD\.user_a'
     OR body !~* 'NEW\.user_b\s*<>\s*OLD\.user_b' THEN
    RAISE EXCEPTION
      'conversations_guard_update no longer blocks user_a/user_b reassignment';
  END IF;

  RAISE NOTICE '[OK] guard function bodies enforce column protections';
END $$;

-- --------------------------------------------------------------------------
-- 4. Policies: no UPDATE policy on conversations, reviews_update_own still
--     re-validates the buyer/seller ↔ reviewer/reviewee pairing.
-- --------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = 'public.conversations'::regclass AND polcmd = 'w'
  ) THEN
    RAISE EXCEPTION 'public.conversations must not expose an UPDATE policy to clients';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policy
    WHERE polrelid = 'public.reviews'::regclass
      AND polname = 'reviews_update_own'
      AND polcmd = 'w'
      AND pg_get_expr(polwithcheck, polrelid) ILIKE '%o.buyer_id = auth.uid()%'
      AND pg_get_expr(polwithcheck, polrelid) ILIKE '%reviews.reviewee_id%'
  ) THEN
    RAISE EXCEPTION
      'reviews_update_own WITH CHECK is missing the buyer/seller ↔ reviewer/reviewee re-validation';
  END IF;

  RAISE NOTICE '[OK] policies match expected shape';
END $$;

-- --------------------------------------------------------------------------
-- 5. Seller plans: commission, service limit and featured rank are enforced
--    server-side and cannot be set by clients.
--    Skipped until migration 20261130200000_seller_subscription_plans runs.
-- --------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
  body text;
BEGIN
  IF to_regclass('public.seller_subscriptions') IS NULL THEN
    RAISE NOTICE '[SKIP] seller plan checks: migration not applied yet';
    RETURN;
  END IF;

  -- Plan rates.
  IF public.plan_commission_rate('free') <> 0.20
     OR public.plan_commission_rate('pro') <> 0.15
     OR public.plan_commission_rate('business') <> 0.10
     OR public.plan_commission_rate('anything-else') <> 0.20 THEN
    RAISE EXCEPTION 'plan_commission_rate returns unexpected rates';
  END IF;

  -- Clients may only read their own subscription row; writes are webhook-only.
  IF has_table_privilege('authenticated', 'public.seller_subscriptions', 'INSERT')
     OR has_table_privilege('authenticated', 'public.seller_subscriptions', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.seller_subscriptions', 'DELETE')
     OR has_table_privilege('anon', 'public.seller_subscriptions', 'SELECT') THEN
    RAISE EXCEPTION 'seller_subscriptions must be read-only for clients';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.seller_subscriptions'::regclass) THEN
    RAISE EXCEPTION 'RLS must be enabled on seller_subscriptions';
  END IF;

  -- Helpers and triggers must not be callable by clients.
  FOREACH fn IN ARRAY ARRAY[
    'get_seller_plan(uuid)', 'plan_commission_rate(text)',
    'get_seller_commission_rate(uuid)', 'plan_featured_rank(text)',
    'orders_guard_commission()', 'services_enforce_plan_limit()',
    'services_set_featured_rank()', 'seller_subscriptions_sync_rank()',
    'record_seller_pending_payment(uuid,text,text,text,numeric,text)',
    'record_refund_accounting(uuid,text,text,numeric,text)'
  ] LOOP
    IF has_function_privilege('authenticated', 'public.' || fn, 'EXECUTE')
       OR has_function_privilege('anon', 'public.' || fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'public.% must not be EXECUTE-able by anon/authenticated', fn;
    END IF;
  END LOOP;

  -- Triggers present.
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'orders_guard_commission_trg' AND tgrelid = 'public.orders'::regclass)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'services_plan_limit_trg' AND tgrelid = 'public.services'::regclass)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'services_featured_rank_trg' AND tgrelid = 'public.services'::regclass) THEN
    RAISE EXCEPTION 'seller plan triggers are missing';
  END IF;

  -- Orders are created only by create-checkout (service_role).
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = 'public.orders'::regclass AND polcmd = 'a') THEN
    RAISE EXCEPTION 'public.orders must not expose an INSERT policy to clients';
  END IF;

  -- Accounting must use the stored per-order rate, not a hardcoded split.
  FOREACH fn IN ARRAY ARRAY['record_seller_pending_payment', 'record_refund_accounting'] LOOP
    SELECT pg_get_functiondef(p.oid) INTO body
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = fn;
    IF body !~* 'commission_rate' OR body ~ '0\.80' THEN
      RAISE EXCEPTION '% must derive the seller share from orders.commission_rate', fn;
    END IF;
  END LOOP;

  -- Server-side order updates are allowed; clients still go through the checks.
  SELECT pg_get_functiondef('public.orders_guard_update'::regproc) INTO body;
  IF body !~* 'auth\.role\(\)' OR body !~* 'Not a party to this order' THEN
    RAISE EXCEPTION 'orders_guard_update must allow service_role and still reject non-parties';
  END IF;

  RAISE NOTICE '[OK] seller plan enforcement intact';
END $$;

-- --------------------------------------------------------------------------
-- 6. Launch fixes: order status is server-only, contact form table exists,
--    profile relationships resolve for PostgREST embeds.
--    Skipped until migrations 20261201000000..20261201000200 run.
-- --------------------------------------------------------------------------
DO $$
DECLARE
  body text;
  fk text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'order_status' AND e.enumlabel = 'revision'
  ) THEN
    RAISE NOTICE '[SKIP] launch fix checks: migrations not applied yet';
    RETURN;
  END IF;

  SELECT pg_get_functiondef('public.orders_guard_update'::regproc) INTO body;
  IF body !~* 'NEW\.status IS DISTINCT FROM OLD\.status'
     OR body !~* 'NEW\.commission_rate IS DISTINCT FROM OLD\.commission_rate'
     OR body !~* 'Sellers update orders through the order workflow' THEN
    RAISE EXCEPTION 'orders_guard_update must block client status/payment changes';
  END IF;

  IF to_regclass('public.contact_messages') IS NULL THEN
    RAISE EXCEPTION 'public.contact_messages is missing (contact form)';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.contact_messages'::regclass) THEN
    RAISE EXCEPTION 'RLS must be enabled on contact_messages';
  END IF;
  IF has_table_privilege('anon', 'public.contact_messages', 'SELECT') THEN
    RAISE EXCEPTION 'anon must not read contact_messages';
  END IF;

  FOREACH fk IN ARRAY ARRAY['services_seller_id_fkey', 'projects_buyer_id_fkey', 'proposals_freelancer_id_fkey'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = fk AND confrelid = 'public.profiles'::regclass
    ) THEN
      RAISE EXCEPTION '% must reference public.profiles (PostgREST embeds)', fk;
    END IF;
  END LOOP;

  RAISE NOTICE '[OK] launch fixes intact';
END $$;

-- --------------------------------------------------------------------------
-- 7. Project hires: the proposal guard lets the server finalise a paid hire
--    but still keeps buyers away from proposal content.
-- --------------------------------------------------------------------------
DO $$
DECLARE
  body text := pg_get_functiondef('public.proposals_guard_update'::regproc);
BEGIN
  IF body NOT ILIKE '%service_role%' THEN
    RAISE NOTICE '[SKIP] proposal guard: migration 20261212123313 not applied yet';
    RETURN;
  END IF;
  IF body NOT ILIKE '%Buyer cannot modify proposal content fields%'
     OR body NOT ILIKE '%Cannot change project_id or freelancer_id%' THEN
    RAISE EXCEPTION 'proposals_guard_update lost its client checks';
  END IF;
  RAISE NOTICE '[OK] proposal guard intact';
END $$;

-- --------------------------------------------------------------------------
-- 9. Lahza payments: payout details are private to the seller, the provider
--    switch and order payment fields are server-only. Skipped until the
--    migration runs.
-- --------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.seller_payout_details') IS NULL THEN
    RAISE NOTICE '[SKIP] lahza payments: migration 20261215100000 not applied yet';
    RETURN;
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.seller_payout_details'::regclass)
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.payment_settings'::regclass) THEN
    RAISE EXCEPTION 'RLS must be enabled on payment tables';
  END IF;
  IF has_table_privilege('anon', 'public.seller_payout_details', 'SELECT')
     OR has_table_privilege('authenticated', 'public.seller_payout_details', 'TRUNCATE')
     OR has_table_privilege('anon', 'public.payment_settings', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.payment_settings', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.payment_settings', 'INSERT') THEN
    RAISE EXCEPTION 'payment tables grant too much to clients';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'orders_guard_payment_fields_trg') THEN
    RAISE EXCEPTION 'orders payment fields guard missing';
  END IF;
  RAISE NOTICE '[OK] lahza payments locked down';
END $$;

\echo 'SECURITY REGRESSION SUITE: OK'