-- Accept new store orders from the UAE only: supplier SKUs are UAE stock.
-- A trigger keeps place_store_order as it is; existing orders are untouched.
CREATE OR REPLACE FUNCTION public.store_orders_uae_only()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.country IS DISTINCT FROM 'AE' THEN
    RAISE EXCEPTION 'invalid_country';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS store_orders_uae_only ON public.store_orders;
CREATE TRIGGER store_orders_uae_only
  BEFORE INSERT ON public.store_orders
  FOR EACH ROW EXECUTE FUNCTION public.store_orders_uae_only();
