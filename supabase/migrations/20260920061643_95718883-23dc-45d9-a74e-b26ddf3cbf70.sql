CREATE OR REPLACE FUNCTION public.delete_promotion_batch(_batch_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _school uuid;
  _deleted integer;
BEGIN
  SELECT school_id INTO _school FROM public.promotion_batches WHERE id = _batch_id;
  IF _school IS NULL THEN
    RAISE EXCEPTION 'Historique introuvable';
  END IF;
  IF NOT (public.is_superadmin() OR public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'Non autorisé';
  END IF;
  IF NOT public.is_superadmin() AND _school <> public.current_school_id() THEN
    RAISE EXCEPTION 'Non autorisé';
  END IF;
  DELETE FROM public.promotion_moves WHERE batch_id = _batch_id;
  DELETE FROM public.promotion_batches WHERE id = _batch_id;
  GET DIAGNOSTICS _deleted = ROW_COUNT;
  RETURN _deleted;
END;
$$;
GRANT EXECUTE ON FUNCTION public.delete_promotion_batch(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_promotion_batch(uuid) TO service_role;