CREATE OR REPLACE FUNCTION public.current_school_is_active()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.is_superadmin() OR EXISTS (
    SELECT 1 FROM public.schools s
    WHERE s.id = public.current_school_id()
      AND (s.subscription_status = 'active'
        OR (s.subscription_status = 'trial' AND (s.trial_ends_at IS NULL OR s.trial_ends_at > now())))
  )
$$;
REVOKE ALL ON FUNCTION public.current_school_is_active() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_school_is_active() TO authenticated, service_role;

DROP POLICY IF EXISTS "classes read all auth" ON public.classes;
CREATE POLICY "classes read own school" ON public.classes FOR SELECT TO authenticated
  USING (school_id = public.current_school_id() AND public.current_school_is_active());
DROP POLICY IF EXISTS "timetable read" ON public.timetable_slots;
CREATE POLICY "timetable read own school" ON public.timetable_slots FOR SELECT TO authenticated USING (school_id = public.current_school_id());
DROP POLICY IF EXISTS "school_calendar read auth" ON public.school_calendar;
CREATE POLICY "school_calendar read own school" ON public.school_calendar FOR SELECT TO authenticated USING (school_id = public.current_school_id());
DROP POLICY IF EXISTS "subject_level_coefficients read" ON public.subject_level_coefficients;
CREATE POLICY "subject_level_coefficients read own school" ON public.subject_level_coefficients FOR SELECT TO authenticated USING (school_id = public.current_school_id());
DROP POLICY IF EXISTS "subjects read" ON public.subjects;
CREATE POLICY "subjects read own school" ON public.subjects FOR SELECT TO authenticated USING (school_id = public.current_school_id());
DROP POLICY IF EXISTS "rooms read auth" ON public.rooms;
CREATE POLICY "rooms read own school" ON public.rooms FOR SELECT TO authenticated USING (school_id = public.current_school_id());
DROP POLICY IF EXISTS "holidays read auth" ON public.holidays;
CREATE POLICY "holidays read own school" ON public.holidays FOR SELECT TO authenticated USING (school_id = public.current_school_id());
DROP POLICY IF EXISTS "settings read auth" ON public.app_settings;
CREATE POLICY "settings read own school" ON public.app_settings FOR SELECT TO authenticated USING (school_id = public.current_school_id());

DROP POLICY IF EXISTS "branding public read" ON storage.objects;
CREATE POLICY "branding admin read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'branding' AND public.has_role(auth.uid(), 'admin'::app_role));

REVOKE EXECUTE ON FUNCTION public.school_admin_ids(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.school_admin_ids(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.sa_set_subscription(_school_id uuid, _status text, _trial_days integer DEFAULT NULL::integer, _ends_at timestamp with time zone DEFAULT NULL::timestamp with time zone, _plan text DEFAULT NULL::text, _notes text DEFAULT NULL::text)
 RETURNS schools LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r public.schools; admins uuid[]; label text;
BEGIN
  IF NOT public.is_superadmin() THEN RAISE EXCEPTION 'Forbidden: superadmin role required'; END IF;
  IF _status NOT IN ('pending','trial','active','suspended') THEN RAISE EXCEPTION 'Statut invalide: %', _status; END IF;
  UPDATE public.schools
     SET subscription_status = _status,
         trial_ends_at = CASE WHEN _status = 'trial' THEN now() + make_interval(days => COALESCE(_trial_days, 14)) ELSE trial_ends_at END,
         subscription_ends_at = CASE WHEN _status = 'active' THEN COALESCE(_ends_at, subscription_ends_at) ELSE subscription_ends_at END,
         plan = COALESCE(_plan, plan),
         internal_notes = COALESCE(_notes, internal_notes),
         updated_at = now()
   WHERE id = _school_id RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'Établissement introuvable'; END IF;
  label := CASE _status WHEN 'trial' THEN 'Période d''essai activée' WHEN 'active' THEN 'Abonnement activé'
    WHEN 'suspended' THEN 'Abonnement suspendu' ELSE 'Abonnement en attente de validation' END;
  SELECT COALESCE(array_agg(ur.user_id), ARRAY[]::uuid[]) INTO admins
    FROM public.user_roles ur JOIN public.profiles p ON p.id = ur.user_id
   WHERE ur.role = 'admin' AND p.school_id = _school_id;
  PERFORM public.notify_users(admins, label, r.name, '/settings',
    CASE _status WHEN 'suspended' THEN 'error' WHEN 'active' THEN 'success' ELSE 'info' END);
  RETURN r;
END $function$;

CREATE OR REPLACE FUNCTION public.protect_school_subscription()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_superadmin() AND (
       NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
    OR NEW.trial_ends_at IS DISTINCT FROM OLD.trial_ends_at
    OR NEW.subscription_ends_at IS DISTINCT FROM OLD.subscription_ends_at
    OR NEW.plan IS DISTINCT FROM OLD.plan
    OR NEW.internal_notes IS DISTINCT FROM OLD.internal_notes
    OR NEW.code IS DISTINCT FROM OLD.code) THEN
    RAISE EXCEPTION 'Seul le propriétaire de la plateforme peut modifier l''abonnement.';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.protect_school_subscription() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_protect_school_subscription ON public.schools;
CREATE TRIGGER trg_protect_school_subscription BEFORE UPDATE ON public.schools
  FOR EACH ROW EXECUTE FUNCTION public.protect_school_subscription();

DROP POLICY IF EXISTS "roles admin manage" ON public.user_roles;
CREATE POLICY "roles admin manage" ON public.user_roles FOR ALL TO authenticated
  USING (public.is_superadmin() OR (public.has_role(auth.uid(), 'admin'::app_role)
    AND role <> 'superadmin'::app_role
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = user_roles.user_id AND p.school_id = public.current_school_id())))
  WITH CHECK (public.is_superadmin() OR (public.has_role(auth.uid(), 'admin'::app_role)
    AND role <> 'superadmin'::app_role
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = user_roles.user_id AND p.school_id = public.current_school_id())));

CREATE OR REPLACE FUNCTION public.reject_payslip(_id uuid, _reason text DEFAULT NULL::text)
 RETURNS payslips LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r public.payslips;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'Forbidden: admin role required'; END IF;
  SELECT * INTO r FROM public.payslips WHERE id = _id AND school_id = public.current_school_id();
  IF NOT FOUND THEN RAISE EXCEPTION 'Fiche introuvable'; END IF;
  IF r.approval_status <> 'pending' THEN RAISE EXCEPTION 'Fiche déjà traitée.'; END IF;
  UPDATE public.payslips SET approval_status = 'rejected', approved_by = auth.uid(), approved_at = now()
   WHERE id = _id AND school_id = public.current_school_id() RETURNING * INTO r;
  RETURN r;
END $function$;

CREATE OR REPLACE FUNCTION public.reject_student_payment(_id uuid, _reason text DEFAULT NULL::text)
 RETURNS student_payments LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r public.student_payments;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'Forbidden: admin role required'; END IF;
  SELECT * INTO r FROM public.student_payments WHERE id = _id AND school_id = public.current_school_id();
  IF NOT FOUND THEN RAISE EXCEPTION 'Paiement introuvable'; END IF;
  IF r.approval_status <> 'pending' THEN RAISE EXCEPTION 'Paiement déjà traité.'; END IF;
  UPDATE public.student_payments
     SET approval_status = 'rejected', approved_by = auth.uid(), approved_at = now(),
         notes = COALESCE(notes,'') || CASE WHEN _reason IS NOT NULL THEN E'\n[Rejet] ' || _reason ELSE '' END
   WHERE id = _id AND school_id = public.current_school_id() RETURNING * INTO r;
  RETURN r;
END $function$;

CREATE OR REPLACE FUNCTION public.promote_students(_mappings jsonb, _only_active boolean DEFAULT true)
 RETURNS TABLE(moved_count integer, graduated_count integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE m jsonb; from_id uuid; to_id uuid; total_moved int := 0; total_grad int := 0; k int; sch uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'Forbidden: admin role required'; END IF;
  sch := public.current_school_id();
  IF sch IS NULL THEN RAISE EXCEPTION 'Aucun établissement'; END IF;
  FOR m IN SELECT * FROM jsonb_array_elements(_mappings) LOOP
    from_id := (m->>'from_class')::uuid;
    to_id := NULLIF(m->>'to_class','')::uuid;
    IF NOT EXISTS (SELECT 1 FROM public.classes WHERE id = from_id AND school_id = sch) THEN
      RAISE EXCEPTION 'Classe invalide';
    END IF;
    IF to_id IS NULL THEN
      UPDATE public.students SET status = 'graduated'
       WHERE class_id = from_id AND school_id = sch AND (NOT _only_active OR status IN ('active','actif'));
      GET DIAGNOSTICS k = ROW_COUNT; total_grad := total_grad + k;
    ELSE
      IF NOT EXISTS (SELECT 1 FROM public.classes WHERE id = to_id AND school_id = sch) THEN
        RAISE EXCEPTION 'Classe invalide';
      END IF;
      UPDATE public.students SET class_id = to_id, is_repeater = false
       WHERE class_id = from_id AND school_id = sch AND (NOT _only_active OR status IN ('active','actif'));
      GET DIAGNOSTICS k = ROW_COUNT; total_moved := total_moved + k;
    END IF;
  END LOOP;
  RETURN QUERY SELECT total_moved, total_grad;
END;
$function$;

CREATE OR REPLACE FUNCTION public.promote_students_individual(_moves jsonb, _from_year text DEFAULT NULL::text, _to_year text DEFAULT NULL::text)
 RETURNS TABLE(moved_count integer, graduated_count integer, repeated_count integer, batch_id uuid)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE m jsonb; sid uuid; to_id uuid; act text; total_moved int := 0; total_grad int := 0; total_rep int := 0; k int; sch uuid; b uuid; st public.students;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'Forbidden: admin role required'; END IF;
  sch := public.current_school_id();
  INSERT INTO public.promotion_batches (school_id, from_year, to_year, applied_by)
  VALUES (sch, _from_year, _to_year, auth.uid()) RETURNING id INTO b;
  FOR m IN SELECT * FROM jsonb_array_elements(_moves) LOOP
    sid := (m->>'student_id')::uuid;
    to_id := NULLIF(m->>'to_class','')::uuid;
    act := COALESCE(m->>'action','move');
    SELECT * INTO st FROM public.students WHERE id = sid AND school_id = sch;
    IF NOT FOUND THEN CONTINUE; END IF;
    IF to_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.classes WHERE id = to_id AND school_id = sch) THEN
      RAISE EXCEPTION 'Classe invalide';
    END IF;
    IF act = 'graduate' THEN
      UPDATE public.students SET status = 'graduated' WHERE id = sid AND school_id = sch;
      GET DIAGNOSTICS k = ROW_COUNT; total_grad := total_grad + k;
    ELSIF act = 'repeat' THEN
      UPDATE public.students SET is_repeater = true WHERE id = sid AND school_id = sch;
      GET DIAGNOSTICS k = ROW_COUNT; total_rep := total_rep + k;
    ELSIF to_id IS NOT NULL THEN
      UPDATE public.students SET class_id = to_id, is_repeater = false WHERE id = sid AND school_id = sch;
      GET DIAGNOSTICS k = ROW_COUNT; total_moved := total_moved + k;
    ELSE
      CONTINUE;
    END IF;
    INSERT INTO public.promotion_moves (batch_id, school_id, student_id, action, from_class_id, to_class_id, prev_status, prev_is_repeater)
    VALUES (b, sch, sid, act, st.class_id, to_id, st.status, st.is_repeater);
  END LOOP;
  UPDATE public.promotion_batches SET moved_count = total_moved, graduated_count = total_grad, repeated_count = total_rep WHERE id = b;
  RETURN QUERY SELECT total_moved, total_grad, total_rep, b;
END;
$function$;