-- Fix: completing an order always failed, so sellers were never paid.
--
-- complete_order_and_release writes the release ledger row with
--   ON CONFLICT (external_reference) DO NOTHING
-- but the only unique index on wallet_ledger.external_reference is partial
-- (WHERE external_reference IS NOT NULL). Postgres can only use a partial
-- unique index as an ON CONFLICT arbiter when the statement repeats its
-- predicate, so every call failed with 42P10 ("there is no unique or
-- exclusion constraint matching the ON CONFLICT specification") and the
-- buyer's "confirm receipt" returned "Unexpected server error".
--
-- Body is the live definition; only the ON CONFLICT clause changes.

CREATE OR REPLACE FUNCTION public.complete_order_and_release(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_order public.orders%ROWTYPE; v_wallet public.wallet_accounts%ROWTYPE; v_transaction public.transactions%ROWTYPE; v_amount NUMERIC(12,2);
BEGIN
SELECT * INTO v_order FROM public.orders WHERE id=p_order_id FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Order not found: %',p_order_id; END IF;
IF v_order.status='completed' THEN RETURN jsonb_build_object('success',true,'duplicate',true,'order_id',p_order_id); END IF;
IF v_order.status<>'delivered' THEN RAISE EXCEPTION 'Only delivered orders can be completed'; END IF;
SELECT * INTO v_wallet FROM public.wallet_accounts WHERE user_id=v_order.seller_id FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Seller wallet not found: %',v_order.seller_id; END IF;
SELECT * INTO v_transaction FROM public.transactions WHERE reference_id=p_order_id AND user_id=v_order.seller_id AND type='earning' AND status='pending' ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'No pending seller earning found for order: %',p_order_id; END IF;
v_amount:=ROUND(v_transaction.amount,2);
IF v_amount<=0 OR v_wallet.pending_balance<v_amount THEN RAISE EXCEPTION 'Invalid pending seller balance for order: %',p_order_id; END IF;
UPDATE public.wallet_accounts SET pending_balance=pending_balance-v_amount,available_balance=available_balance+v_amount,updated_at=now() WHERE user_id=v_order.seller_id;
UPDATE public.transactions SET status='completed',description='Completed earning from order '||p_order_id||' — released from pending balance' WHERE id=v_transaction.id;
INSERT INTO public.wallet_ledger(user_id,order_id,transaction_id,entry_type,bucket,amount,currency,external_reference,description)
VALUES(v_order.seller_id,p_order_id,v_transaction.id,'seller_release','available',v_amount,'usd','order_release:'||p_order_id,'Seller earning released from pending balance')
ON CONFLICT (external_reference) WHERE external_reference IS NOT NULL DO NOTHING;
UPDATE public.orders SET status='completed',completed_at=COALESCE(completed_at,now()),updated_at=now() WHERE id=p_order_id;
RETURN jsonb_build_object('success',true,'duplicate',false,'order_id',p_order_id,'seller_id',v_order.seller_id,'released_amount',v_amount);
END; $function$;

REVOKE EXECUTE ON FUNCTION public.complete_order_and_release(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_order_and_release(uuid) TO service_role;
