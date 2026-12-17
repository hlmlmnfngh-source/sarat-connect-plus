-- Let a customer check their own order's status with the order number and the
-- phone number they ordered with. Returns nothing when either doesn't match,
-- and never returns the name, address or items.
CREATE OR REPLACE FUNCTION public.track_store_order(p_order_number BIGINT, p_phone TEXT)
RETURNS TABLE (order_number BIGINT, status TEXT, created_at TIMESTAMPTZ, total NUMERIC, currency TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT o.order_number, o.status, o.created_at, o.total, o.currency
  FROM public.store_orders o
  WHERE o.order_number = p_order_number
    AND length(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')) >= 9
    AND right(regexp_replace(o.phone, '[^0-9]', '', 'g'), 9)
      = right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 9);
$$;
REVOKE ALL ON FUNCTION public.track_store_order(BIGINT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_store_order(BIGINT, TEXT) TO anon, authenticated;
