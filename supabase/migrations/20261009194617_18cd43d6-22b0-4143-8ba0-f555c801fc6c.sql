CREATE OR REPLACE FUNCTION public.sa_delete_school(_school_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _status text;
BEGIN
  IF NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;
  SELECT subscription_status INTO _status FROM public.schools WHERE id = _school_id;
  IF _status IS NULL THEN
    RAISE EXCEPTION 'Établissement introuvable';
  END IF;
  IF _status <> 'suspended' THEN
    RAISE EXCEPTION 'Seul un établissement suspendu peut être supprimé';
  END IF;
  DELETE FROM public.audit_logs WHERE school_id = _school_id;
  DELETE FROM public.schools WHERE id = _school_id;
END;
$$;
REVOKE ALL ON FUNCTION public.sa_delete_school(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sa_delete_school(uuid) TO authenticated, service_role;