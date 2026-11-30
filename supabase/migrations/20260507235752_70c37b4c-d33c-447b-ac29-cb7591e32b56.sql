-- New many-to-many table teachers <-> subjects
CREATE TABLE IF NOT EXISTS public.teacher_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, subject_id)
);

ALTER TABLE public.teacher_subjects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "teacher_subjects read auth"
ON public.teacher_subjects
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "teacher_subjects admin write"
ON public.teacher_subjects
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Backfill from existing teachers.subject single value
INSERT INTO public.teacher_subjects (teacher_id, subject_id)
SELECT t.id, s.id
FROM public.teachers t
JOIN public.subjects s ON s.name = t.subject
WHERE t.subject IS NOT NULL AND t.subject <> ''
ON CONFLICT DO NOTHING;

-- Update access function to consider teacher_subjects (multi) with fallback to teachers.subject
CREATE OR REPLACE FUNCTION public.teacher_can_access_grade(_user_id uuid, _student_id uuid, _subject_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.teachers t
    JOIN public.teacher_classes tc ON tc.teacher_id = t.id
    WHERE t.user_id = _user_id
      AND tc.class_id = (SELECT class_id FROM public.students WHERE id = _student_id)
      AND (
        -- Has explicit subject mapping
        EXISTS (
          SELECT 1 FROM public.teacher_subjects ts
          WHERE ts.teacher_id = t.id AND ts.subject_id = _subject_id
        )
        -- Or fallback: no mapping rows exist for this teacher and legacy subject matches (or is empty)
        OR (
          NOT EXISTS (SELECT 1 FROM public.teacher_subjects ts2 WHERE ts2.teacher_id = t.id)
          AND (
            t.subject IS NULL
            OR t.subject = ''
            OR t.subject = (SELECT name FROM public.subjects WHERE id = _subject_id)
          )
        )
      )
  )
$$;