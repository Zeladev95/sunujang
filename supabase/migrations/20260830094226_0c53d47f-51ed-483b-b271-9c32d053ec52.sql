CREATE OR REPLACE FUNCTION public.clear_audit_logs(_older_than timestamptz DEFAULT NULL, _school_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _deleted integer;
  _target_school uuid;
BEGIN
  IF public.is_superadmin() THEN
    _target_school := _school_id;
  ELSIF public.has_role(auth.uid(), 'admin') THEN
    _target_school := public.current_school_id();
    IF _target_school IS NULL THEN
      RAISE EXCEPTION 'Aucun établissement associé à cet administrateur';
    END IF;
  ELSE
    RAISE EXCEPTION 'Seuls les administrateurs peuvent vider le journal d''audit';
  END IF;

  DELETE FROM public.audit_logs
  WHERE (_target_school IS NULL OR school_id = _target_school)
    AND (_older_than IS NULL OR created_at < _older_than);

  GET DIAGNOSTICS _deleted = ROW_COUNT;
  RETURN _deleted;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.clear_audit_logs(timestamptz, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clear_audit_logs(timestamptz, uuid) TO authenticated;