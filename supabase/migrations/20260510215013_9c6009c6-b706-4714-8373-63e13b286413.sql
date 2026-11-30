
-- Students
ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS matricule text,
  ADD COLUMN IF NOT EXISTS birth_place text,
  ADD COLUMN IF NOT EXISTS nationality text,
  ADD COLUMN IF NOT EXISTS photo_url text,
  ADD COLUMN IF NOT EXISTS father_name text,
  ADD COLUMN IF NOT EXISTS mother_name text,
  ADD COLUMN IF NOT EXISTS father_profession text,
  ADD COLUMN IF NOT EXISTS mother_profession text,
  ADD COLUMN IF NOT EXISTS phone_primary text,
  ADD COLUMN IF NOT EXISTS phone_secondary text,
  ADD COLUMN IF NOT EXISTS parent_email text,
  ADD COLUMN IF NOT EXISTS emergency_contact_name text,
  ADD COLUMN IF NOT EXISTS emergency_contact_phone text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'actif',
  ADD COLUMN IF NOT EXISTS is_repeater boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS regime text,
  ADD COLUMN IF NOT EXISTS scholarship_pct numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS previous_school text;

CREATE UNIQUE INDEX IF NOT EXISTS students_matricule_unique
  ON public.students (matricule) WHERE matricule IS NOT NULL;

-- Teachers
ALTER TABLE public.teachers
  ADD COLUMN IF NOT EXISTS matricule text,
  ADD COLUMN IF NOT EXISTS gender text,
  ADD COLUMN IF NOT EXISTS birth_date date,
  ADD COLUMN IF NOT EXISTS birth_place text,
  ADD COLUMN IF NOT EXISTS photo_url text,
  ADD COLUMN IF NOT EXISTS nationality text,
  ADD COLUMN IF NOT EXISTS id_number text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS emergency_contact_name text,
  ADD COLUMN IF NOT EXISTS emergency_contact_phone text,
  ADD COLUMN IF NOT EXISTS employment_status text,
  ADD COLUMN IF NOT EXISTS highest_degree text,
  ADD COLUMN IF NOT EXISTS specialty text,
  ADD COLUMN IF NOT EXISTS years_experience integer,
  ADD COLUMN IF NOT EXISTS contract_end_date date,
  ADD COLUMN IF NOT EXISTS payment_account text,
  ADD COLUMN IF NOT EXISTS marital_status text,
  ADD COLUMN IF NOT EXISTS dependents integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS teachers_matricule_unique
  ON public.teachers (matricule) WHERE matricule IS NOT NULL;

-- Storage bucket for people photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('people-photos', 'people-photos', true)
ON CONFLICT (id) DO NOTHING;

-- Public read
DROP POLICY IF EXISTS "people-photos public read" ON storage.objects;
CREATE POLICY "people-photos public read"
ON storage.objects FOR SELECT
USING (bucket_id = 'people-photos');

-- Authenticated insert (admins / teachers gérés côté UI)
DROP POLICY IF EXISTS "people-photos auth write" ON storage.objects;
CREATE POLICY "people-photos auth write"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'people-photos'
  AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'teacher'::app_role))
);

DROP POLICY IF EXISTS "people-photos auth update" ON storage.objects;
CREATE POLICY "people-photos auth update"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'people-photos'
  AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'teacher'::app_role))
);

DROP POLICY IF EXISTS "people-photos auth delete" ON storage.objects;
CREATE POLICY "people-photos auth delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'people-photos'
  AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'teacher'::app_role))
);
