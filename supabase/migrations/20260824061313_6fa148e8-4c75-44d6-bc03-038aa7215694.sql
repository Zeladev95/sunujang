CREATE TABLE public.promotion_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  from_year text,
  to_year text,
  moved_count integer NOT NULL DEFAULT 0,
  graduated_count integer NOT NULL DEFAULT 0,
  repeated_count integer NOT NULL DEFAULT 0,
  applied_by uuid,
  reverted_at timestamptz,
  reverted_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.promotion_moves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.promotion_batches(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  action text NOT NULL,
  from_class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  to_class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  prev_status text,
  prev_is_repeater boolean,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_promotion_moves_batch ON public.promotion_moves(batch_id);
CREATE INDEX idx_promotion_batches_school ON public.promotion_batches(school_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.promotion_batches TO authenticated;
GRANT ALL ON public.promotion_batches TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.promotion_moves TO authenticated;
GRANT ALL ON public.promotion_moves TO service_role;

ALTER TABLE public.promotion_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotion_moves ENABLE ROW LEVEL SECURITY;

CREATE POLICY "School members can view promotion batches"
ON public.promotion_batches FOR SELECT TO authenticated
USING (school_id = public.current_school_id());

CREATE POLICY "School members can view promotion moves"
ON public.promotion_moves FOR SELECT TO authenticated
USING (school_id = public.current_school_id());

CREATE TRIGGER update_promotion_batches_updated_at
BEFORE UPDATE ON public.promotion_batches
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- record history inside promotion
CREATE OR REPLACE FUNCTION public.promote_students_individual(_moves jsonb, _from_year text DEFAULT NULL, _to_year text DEFAULT NULL)
 RETURNS TABLE(moved_count integer, graduated_count integer, repeated_count integer, batch_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  m jsonb;
  sid uuid;
  to_id uuid;
  act text;
  total_moved int := 0;
  total_grad int := 0;
  total_rep int := 0;
  k int;
  sch uuid;
  b uuid;
  st public.students;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;

  sch := public.current_school_id();

  INSERT INTO public.promotion_batches (school_id, from_year, to_year, applied_by)
  VALUES (sch, _from_year, _to_year, auth.uid())
  RETURNING id INTO b;

  FOR m IN SELECT * FROM jsonb_array_elements(_moves)
  LOOP
    sid := (m->>'student_id')::uuid;
    to_id := NULLIF(m->>'to_class','')::uuid;
    act := COALESCE(m->>'action','move');

    SELECT * INTO st FROM public.students WHERE id = sid AND school_id = sch;
    IF NOT FOUND THEN CONTINUE; END IF;

    IF act = 'graduate' THEN
      UPDATE public.students SET status = 'graduated' WHERE id = sid AND school_id = sch;
      GET DIAGNOSTICS k = ROW_COUNT;
      total_grad := total_grad + k;
    ELSIF act = 'repeat' THEN
      UPDATE public.students SET is_repeater = true WHERE id = sid AND school_id = sch;
      GET DIAGNOSTICS k = ROW_COUNT;
      total_rep := total_rep + k;
    ELSIF to_id IS NOT NULL THEN
      UPDATE public.students SET class_id = to_id, is_repeater = false WHERE id = sid AND school_id = sch;
      GET DIAGNOSTICS k = ROW_COUNT;
      total_moved := total_moved + k;
    ELSE
      CONTINUE;
    END IF;

    INSERT INTO public.promotion_moves
      (batch_id, school_id, student_id, action, from_class_id, to_class_id, prev_status, prev_is_repeater)
    VALUES (b, sch, sid, act, st.class_id, to_id, st.status, st.is_repeater);
  END LOOP;

  UPDATE public.promotion_batches
     SET moved_count = total_moved, graduated_count = total_grad, repeated_count = total_rep
   WHERE id = b;

  RETURN QUERY SELECT total_moved, total_grad, total_rep, b;
END;
$function$;

CREATE OR REPLACE FUNCTION public.revert_promotion_batch(_batch_id uuid)
 RETURNS TABLE(reverted_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  n int := 0;
  r record;
  sch uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;
  sch := public.current_school_id();

  IF NOT EXISTS (SELECT 1 FROM public.promotion_batches WHERE id = _batch_id AND school_id = sch) THEN
    RAISE EXCEPTION 'Passage introuvable';
  END IF;
  IF EXISTS (SELECT 1 FROM public.promotion_batches WHERE id = _batch_id AND reverted_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Ce passage a déjà été annulé.';
  END IF;

  FOR r IN SELECT * FROM public.promotion_moves WHERE batch_id = _batch_id
  LOOP
    UPDATE public.students
       SET class_id = r.from_class_id,
           status = COALESCE(r.prev_status, status),
           is_repeater = COALESCE(r.prev_is_repeater, is_repeater)
     WHERE id = r.student_id AND school_id = sch;
    n := n + 1;
  END LOOP;

  UPDATE public.promotion_batches
     SET reverted_at = now(), reverted_by = auth.uid()
   WHERE id = _batch_id;

  RETURN QUERY SELECT n;
END;
$function$;

CREATE OR REPLACE FUNCTION public.revert_promotion_move(_move_id uuid)
 RETURNS TABLE(reverted_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.promotion_moves; sch uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;
  sch := public.current_school_id();
  SELECT * INTO r FROM public.promotion_moves WHERE id = _move_id AND school_id = sch;
  IF NOT FOUND THEN RAISE EXCEPTION 'Mouvement introuvable'; END IF;

  UPDATE public.students
     SET class_id = r.from_class_id,
         status = COALESCE(r.prev_status, status),
         is_repeater = COALESCE(r.prev_is_repeater, is_repeater)
   WHERE id = r.student_id AND school_id = sch;

  DELETE FROM public.promotion_moves WHERE id = _move_id;
  RETURN QUERY SELECT 1;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_promotion_move(_move_id uuid, _to_class uuid)
 RETURNS TABLE(updated_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.promotion_moves; sch uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;
  sch := public.current_school_id();
  SELECT * INTO r FROM public.promotion_moves WHERE id = _move_id AND school_id = sch;
  IF NOT FOUND THEN RAISE EXCEPTION 'Mouvement introuvable'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.classes WHERE id = _to_class AND school_id = sch) THEN
    RAISE EXCEPTION 'Classe invalide';
  END IF;

  UPDATE public.students
     SET class_id = _to_class, status = 'active', is_repeater = false
   WHERE id = r.student_id AND school_id = sch;

  UPDATE public.promotion_moves
     SET to_class_id = _to_class, action = 'move'
   WHERE id = _move_id;

  RETURN QUERY SELECT 1;
END;
$function$;