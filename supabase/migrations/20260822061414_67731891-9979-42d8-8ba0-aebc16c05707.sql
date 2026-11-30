CREATE OR REPLACE FUNCTION public.promote_students(_mappings jsonb, _only_active boolean DEFAULT true)
 RETURNS TABLE(moved_count integer, graduated_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      UPDATE public.students
         SET status = 'graduated'
       WHERE class_id = from_id
         AND (NOT _only_active OR status IN ('active','actif'));
      GET DIAGNOSTICS k = ROW_COUNT;
      total_grad := total_grad + k;
    ELSE
      UPDATE public.students
         SET class_id = to_id, is_repeater = false
       WHERE class_id = from_id
         AND (NOT _only_active OR status IN ('active','actif'));
      GET DIAGNOSTICS k = ROW_COUNT;
      total_moved := total_moved + k;
    END IF;
  END LOOP;

  RETURN QUERY SELECT total_moved, total_grad;
END;
$function$;