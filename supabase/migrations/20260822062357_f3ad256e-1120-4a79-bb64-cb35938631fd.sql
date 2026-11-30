CREATE OR REPLACE FUNCTION public.promote_students_individual(_moves jsonb)
RETURNS TABLE(moved_count int, graduated_count int, repeated_count int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  m jsonb;
  sid uuid;
  to_id uuid;
  act text;
  total_moved int := 0;
  total_grad int := 0;
  total_rep int := 0;
  k int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;

  FOR m IN SELECT * FROM jsonb_array_elements(_moves)
  LOOP
    sid := (m->>'student_id')::uuid;
    to_id := NULLIF(m->>'to_class','')::uuid;
    act := COALESCE(m->>'action','move');

    IF act = 'graduate' THEN
      UPDATE public.students SET status = 'graduated'
       WHERE id = sid AND school_id = public.current_school_id();
      GET DIAGNOSTICS k = ROW_COUNT;
      total_grad := total_grad + k;
    ELSIF act = 'repeat' THEN
      UPDATE public.students SET is_repeater = true
       WHERE id = sid AND school_id = public.current_school_id();
      GET DIAGNOSTICS k = ROW_COUNT;
      total_rep := total_rep + k;
    ELSIF to_id IS NOT NULL THEN
      UPDATE public.students SET class_id = to_id, is_repeater = false
       WHERE id = sid AND school_id = public.current_school_id();
      GET DIAGNOSTICS k = ROW_COUNT;
      total_moved := total_moved + k;
    END IF;
  END LOOP;

  RETURN QUERY SELECT total_moved, total_grad, total_rep;
END;
$$;

REVOKE ALL ON FUNCTION public.promote_students_individual(jsonb) FROM public;
GRANT EXECUTE ON FUNCTION public.promote_students_individual(jsonb) TO authenticated;