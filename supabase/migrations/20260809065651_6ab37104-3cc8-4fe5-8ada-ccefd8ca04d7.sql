-- Détection du super administrateur
CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'superadmin')
$$;
REVOKE ALL ON FUNCTION public.is_superadmin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_superadmin() TO authenticated, service_role;

-- Accès complet aux établissements pour le super administrateur
DROP POLICY IF EXISTS "Members can view their school" ON public.schools;
CREATE POLICY "Members can view their school" ON public.schools
  FOR SELECT TO authenticated
  USING (id = public.current_school_id() OR public.is_superadmin());

DROP POLICY IF EXISTS "Superadmin can update any school" ON public.schools;
CREATE POLICY "Superadmin can update any school" ON public.schools
  FOR UPDATE TO authenticated
  USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- Statut d'abonnement de mon établissement
CREATE OR REPLACE FUNCTION public.my_subscription()
RETURNS TABLE(school_id uuid, school_name text, status text, trial_ends_at timestamptz, subscription_ends_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.id, s.name, s.subscription_status, s.trial_ends_at, s.subscription_ends_at
  FROM public.schools s
  WHERE s.id = public.current_school_id()
$$;
REVOKE ALL ON FUNCTION public.my_subscription() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_subscription() TO authenticated, service_role;

-- Vue d'ensemble (super administrateur uniquement)
CREATE OR REPLACE FUNCTION public.sa_schools_overview()
RETURNS TABLE(
  id uuid, name text, code text, email text, phone text,
  subscription_status text, plan text, trial_ends_at timestamptz,
  subscription_ends_at timestamptz, internal_notes text, created_at timestamptz,
  students_count integer, teachers_count integer, users_count integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'Forbidden: superadmin role required';
  END IF;
  RETURN QUERY
  SELECT s.id, s.name, s.code, s.email, s.phone,
         s.subscription_status, s.plan, s.trial_ends_at, s.subscription_ends_at,
         s.internal_notes, s.created_at,
         (SELECT count(*)::int FROM public.students st WHERE st.school_id = s.id),
         (SELECT count(*)::int FROM public.teachers t WHERE t.school_id = s.id),
         (SELECT count(*)::int FROM public.profiles p WHERE p.school_id = s.id)
  FROM public.schools s
  ORDER BY s.created_at DESC;
END $$;
REVOKE ALL ON FUNCTION public.sa_schools_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sa_schools_overview() TO authenticated, service_role;

-- Changement de statut d'abonnement (super administrateur uniquement)
CREATE OR REPLACE FUNCTION public.sa_set_subscription(
  _school_id uuid, _status text, _trial_days integer DEFAULT NULL,
  _ends_at timestamptz DEFAULT NULL, _plan text DEFAULT NULL, _notes text DEFAULT NULL
)
RETURNS schools LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.schools; admins uuid[]; label text;
BEGIN
  IF NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'Forbidden: superadmin role required';
  END IF;
  IF _status NOT IN ('pending','trial','active','suspended') THEN
    RAISE EXCEPTION 'Statut invalide: %', _status;
  END IF;

  UPDATE public.schools
     SET subscription_status = _status,
         trial_ends_at = CASE
           WHEN _status = 'trial' THEN now() + make_interval(days => COALESCE(_trial_days, 14))
           ELSE trial_ends_at END,
         subscription_ends_at = CASE
           WHEN _status = 'active' THEN COALESCE(_ends_at, subscription_ends_at)
           ELSE subscription_ends_at END,
         plan = COALESCE(_plan, plan),
         internal_notes = COALESCE(_notes, internal_notes),
         updated_at = now()
   WHERE id = _school_id
   RETURNING * INTO r;

  IF NOT FOUND THEN RAISE EXCEPTION 'Établissement introuvable'; END IF;

  label := CASE _status
    WHEN 'trial' THEN 'Période d''essai activée'
    WHEN 'active' THEN 'Abonnement activé'
    WHEN 'suspended' THEN 'Abonnement suspendu'
    ELSE 'Abonnement en attente de validation' END;

  admins := public.school_admin_ids(_school_id);
  PERFORM public.notify_users(admins, label, r.name,
    '/settings', CASE _status WHEN 'suspended' THEN 'error' WHEN 'active' THEN 'success' ELSE 'info' END);

  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.sa_set_subscription(uuid, text, integer, timestamptz, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sa_set_subscription(uuid, text, integer, timestamptz, text, text) TO authenticated, service_role;
