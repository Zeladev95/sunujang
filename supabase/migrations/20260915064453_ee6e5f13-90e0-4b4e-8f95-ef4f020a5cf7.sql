CREATE OR REPLACE FUNCTION public.ensure_payroll_earning_item_id()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.id IS NULL THEN
    NEW.id := gen_random_uuid();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS ensure_payroll_earning_item_id_before_insert ON public.payroll_earning_items;
CREATE TRIGGER ensure_payroll_earning_item_id_before_insert
BEFORE INSERT ON public.payroll_earning_items
FOR EACH ROW
EXECUTE FUNCTION public.ensure_payroll_earning_item_id();