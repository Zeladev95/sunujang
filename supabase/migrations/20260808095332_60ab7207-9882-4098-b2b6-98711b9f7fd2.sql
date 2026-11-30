-- 1. Schools
CREATE TABLE public.schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text NOT NULL UNIQUE,
  address text,
  phone text,
  email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.schools TO authenticated;
GRANT ALL ON public.schools TO service_role;
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;

-- 2. profiles.school_id
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.current_school_id()
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$ SELECT school_id FROM public.profiles WHERE id = auth.uid() $$;

-- 3. Seed first school from existing settings, backfill profiles
DO $$
DECLARE sid uuid; sname text;
BEGIN
  SELECT COALESCE(school_name, 'Mon École') INTO sname FROM public.app_settings LIMIT 1;
  IF sname IS NULL THEN sname := 'Mon École'; END IF;
  INSERT INTO public.schools (name, code) VALUES (sname, 'ETAB-' || upper(substr(md5(random()::text), 1, 6)))
  RETURNING id INTO sid;
  UPDATE public.profiles SET school_id = sid WHERE school_id IS NULL;
END $$;

-- 4. Add school_id to every tenant table, backfill, enforce, isolate
DO $$
DECLARE
  t text;
  sid uuid;
  tenant_tables text[] := ARRAY[
    'attendance_records','classes','council_appreciations','council_sessions','grades','holidays',
    'lesson_entries','meal_payments','payment_installments','payslips','pdf_exports','rooms',
    'school_calendar','student_payments','students','subject_level_coefficients','subjects',
    'teacher_attendance','teacher_class_subjects','teacher_classes','teacher_payroll_profile',
    'teacher_salaries','teacher_subjects','teachers','timetable_slots'
  ];
BEGIN
  SELECT id INTO sid FROM public.schools ORDER BY created_at LIMIT 1;

  FOREACH t IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE', t);
    EXECUTE format('UPDATE public.%I SET school_id = %L WHERE school_id IS NULL', t, sid);
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN school_id SET DEFAULT public.current_school_id()', t);
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN school_id SET NOT NULL', t);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (school_id)', 'idx_' || t || '_school_id', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (school_id = public.current_school_id()) WITH CHECK (school_id = public.current_school_id())', t);
  END LOOP;
END $$;

-- 5. Settings singletons become per-school
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE;
ALTER TABLE public.payroll_settings ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE;

DO $$
DECLARE sid uuid;
BEGIN
  SELECT id INTO sid FROM public.schools ORDER BY created_at LIMIT 1;
  UPDATE public.app_settings SET school_id = sid WHERE school_id IS NULL;
  UPDATE public.payroll_settings SET school_id = sid WHERE school_id IS NULL;
END $$;

ALTER TABLE public.app_settings DROP CONSTRAINT IF EXISTS app_settings_pkey;
ALTER TABLE public.app_settings DROP COLUMN IF EXISTS id;
ALTER TABLE public.app_settings ALTER COLUMN school_id SET NOT NULL;
ALTER TABLE public.app_settings ADD PRIMARY KEY (school_id);
ALTER TABLE public.app_settings ALTER COLUMN school_id SET DEFAULT public.current_school_id();

ALTER TABLE public.payroll_settings DROP CONSTRAINT IF EXISTS payroll_settings_pkey;
ALTER TABLE public.payroll_settings DROP COLUMN IF EXISTS id;
ALTER TABLE public.payroll_settings ALTER COLUMN school_id SET NOT NULL;
ALTER TABLE public.payroll_settings ADD PRIMARY KEY (school_id);
ALTER TABLE public.payroll_settings ALTER COLUMN school_id SET DEFAULT public.current_school_id();

DROP POLICY IF EXISTS tenant_isolation ON public.app_settings;
CREATE POLICY tenant_isolation ON public.app_settings AS RESTRICTIVE FOR ALL TO authenticated
  USING (school_id = public.current_school_id()) WITH CHECK (school_id = public.current_school_id());
DROP POLICY IF EXISTS tenant_isolation ON public.payroll_settings;
CREATE POLICY tenant_isolation ON public.payroll_settings AS RESTRICTIVE FOR ALL TO authenticated
  USING (school_id = public.current_school_id()) WITH CHECK (school_id = public.current_school_id());

-- 6. schools policies
CREATE POLICY "Members can view their school" ON public.schools FOR SELECT TO authenticated
  USING (id = public.current_school_id());
CREATE POLICY "Admins can update their school" ON public.schools FOR UPDATE TO authenticated
  USING (id = public.current_school_id() AND public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (id = public.current_school_id() AND public.has_role(auth.uid(), 'admin'::app_role));

-- 7. Signup: join by code, else create a new school and become its admin
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  sid uuid;
  provided_code text;
  members int;
  new_role app_role;
BEGIN
  provided_code := NULLIF(trim(NEW.raw_user_meta_data->>'school_code'), '');

  IF provided_code IS NOT NULL THEN
    SELECT id INTO sid FROM public.schools WHERE upper(code) = upper(provided_code);
  END IF;

  IF sid IS NULL THEN
    INSERT INTO public.schools (name, code)
    VALUES (
      COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'school_name'), ''), 'Mon École'),
      'ETAB-' || upper(substr(md5(random()::text || NEW.id::text), 1, 6))
    )
    RETURNING id INTO sid;

    INSERT INTO public.app_settings (school_id, school_name, currency, currency_symbol, academic_year)
    VALUES (sid, COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'school_name'), ''), 'Mon École'),
            'XOF', 'FCFA', to_char(now(), 'YYYY') || '-' || to_char(now() + interval '1 year', 'YYYY'))
    ON CONFLICT (school_id) DO NOTHING;

    INSERT INTO public.payroll_settings (school_id) VALUES (sid) ON CONFLICT (school_id) DO NOTHING;

    new_role := 'admin';
  ELSE
    SELECT count(*) INTO members FROM public.profiles WHERE school_id = sid;
    new_role := CASE WHEN members = 0 THEN 'admin'::app_role ELSE 'parent'::app_role END;
  END IF;

  INSERT INTO public.profiles (id, full_name, email, school_id)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name',''), NEW.email, sid);

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, new_role);

  RETURN NEW;
END; $$;

-- 8. Teacher <-> profile linking must stay inside the school
CREATE OR REPLACE FUNCTION public.link_teacher_from_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email IS NOT NULL THEN
    UPDATE public.teachers
       SET user_id = NEW.id
     WHERE user_id IS NULL
       AND lower(email) = lower(NEW.email)
       AND school_id = NEW.school_id;
  END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.link_teacher_user_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.user_id IS NULL AND NEW.email IS NOT NULL THEN
    SELECT id INTO NEW.user_id FROM public.profiles
     WHERE lower(email) = lower(NEW.email) AND school_id = NEW.school_id LIMIT 1;
  END IF;
  RETURN NEW;
END; $$;

-- 9. Admin notifications must stay school-scoped
CREATE OR REPLACE FUNCTION public.admin_user_ids()
RETURNS uuid[]
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(ur.user_id), ARRAY[]::uuid[])
  FROM public.user_roles ur
  JOIN public.profiles p ON p.id = ur.user_id
  WHERE ur.role = 'admin'
    AND p.school_id = public.current_school_id()
$$;

CREATE OR REPLACE FUNCTION public.school_admin_ids(_school_id uuid)
RETURNS uuid[]
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(ur.user_id), ARRAY[]::uuid[])
  FROM public.user_roles ur
  JOIN public.profiles p ON p.id = ur.user_id
  WHERE ur.role = 'admin' AND p.school_id = _school_id
$$;

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS update_schools_updated_at ON public.schools;
CREATE TRIGGER update_schools_updated_at BEFORE UPDATE ON public.schools
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();