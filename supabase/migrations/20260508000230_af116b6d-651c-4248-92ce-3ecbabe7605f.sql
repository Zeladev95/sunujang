CREATE TABLE IF NOT EXISTS public.teacher_class_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, class_id, subject_id)
);

ALTER TABLE public.teacher_class_subjects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tcs read auth"
ON public.teacher_class_subjects
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "tcs admin write"
ON public.teacher_class_subjects
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Backfill from teacher_subjects x teacher_classes
INSERT INTO public.teacher_class_subjects (teacher_id, class_id, subject_id)
SELECT tc.teacher_id, tc.class_id, ts.subject_id
FROM public.teacher_classes tc
JOIN public.teacher_subjects ts ON ts.teacher_id = tc.teacher_id
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.teacher_can_access_grade(_user_id uuid, _student_id uuid, _subject_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH s AS (SELECT class_id FROM public.students WHERE id = _student_id)
  SELECT EXISTS (
    SELECT 1
    FROM public.teachers t
    JOIN public.teacher_classes tc ON tc.teacher_id = t.id
    JOIN s ON s.class_id = tc.class_id
    WHERE t.user_id = _user_id
      AND (
        -- Per-class subject mapping (preferred)
        EXISTS (
          SELECT 1 FROM public.teacher_class_subjects tcs
          WHERE tcs.teacher_id = t.id
            AND tcs.class_id = tc.class_id
            AND tcs.subject_id = _subject_id
        )
        -- Fallback: no per-class mapping for this teacher in this class
        OR (
          NOT EXISTS (
            SELECT 1 FROM public.teacher_class_subjects tcs2
            WHERE tcs2.teacher_id = t.id AND tcs2.class_id = tc.class_id
          )
          AND (
            EXISTS (
              SELECT 1 FROM public.teacher_subjects ts
              WHERE ts.teacher_id = t.id AND ts.subject_id = _subject_id
            )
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
      )
  )
$$;