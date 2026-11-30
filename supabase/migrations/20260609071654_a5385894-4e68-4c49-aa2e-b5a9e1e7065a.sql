
-- 1) Auto close overdue installments (called by cron monthly)
CREATE OR REPLACE FUNCTION public.auto_close_overdue_payments()
RETURNS TABLE(updated_count int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n int;
  admins uuid[];
BEGIN
  UPDATE public.payment_installments
     SET status = 'overdue'
   WHERE status = 'pending'
     AND due_date < current_date;
  GET DIAGNOSTICS n = ROW_COUNT;

  IF n > 0 THEN
    admins := public.admin_user_ids();
    PERFORM public.notify_users(
      admins,
      'Clôture automatique des paiements',
      n::text || ' échéance(s) passée(s) en retard.',
      '/payments',
      'warning'
    );
  END IF;

  RETURN QUERY SELECT n;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.auto_close_overdue_payments() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_close_overdue_payments() TO service_role;

-- 2) Class promotion: takes mapping [{from_class: uuid, to_class: uuid|null}]
-- to_class NULL means students stay in same class (redoublement); 'graduated' marks status
CREATE OR REPLACE FUNCTION public.promote_students(
  _mappings jsonb,
  _only_active boolean DEFAULT true
)
RETURNS TABLE(moved_count int, graduated_count int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  m jsonb;
  from_id uuid;
  to_id uuid;
  total_moved int := 0;
  total_grad int := 0;
  k int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;

  FOR m IN SELECT * FROM jsonb_array_elements(_mappings)
  LOOP
    from_id := (m->>'from_class')::uuid;
    to_id := NULLIF(m->>'to_class','')::uuid;

    IF to_id IS NULL THEN
      -- graduated
      UPDATE public.students
         SET status = 'graduated'
       WHERE class_id = from_id
         AND (NOT _only_active OR status = 'active');
      GET DIAGNOSTICS k = ROW_COUNT;
      total_grad := total_grad + k;
    ELSE
      UPDATE public.students
         SET class_id = to_id, is_repeater = false
       WHERE class_id = from_id
         AND (NOT _only_active OR status = 'active');
      GET DIAGNOSTICS k = ROW_COUNT;
      total_moved := total_moved + k;
    END IF;
  END LOOP;

  RETURN QUERY SELECT total_moved, total_grad;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.promote_students(jsonb, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promote_students(jsonb, boolean) TO authenticated, service_role;
