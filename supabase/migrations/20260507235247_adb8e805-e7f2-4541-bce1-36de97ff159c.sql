-- Helper: check if a teacher (auth user) can access a given (student, subject) grade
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
    JOIN public.students s ON s.class_id = tc.class_id
    LEFT JOIN public.subjects sub ON sub.id = _subject_id
    WHERE t.user_id = _user_id
      AND s.id = _student_id
      AND (
        t.subject IS NULL
        OR t.subject = ''
        OR sub.name IS NULL
        OR t.subject = sub.name
      )
  )
$$;

-- Replace grades policies
DROP POLICY IF EXISTS "grades read" ON public.grades;
DROP POLICY IF EXISTS "grades teacher write" ON public.grades;

CREATE POLICY "grades read"
ON public.grades
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR (
    has_role(auth.uid(), 'teacher'::app_role)
    AND public.teacher_can_access_grade(auth.uid(), grades.student_id, grades.subject_id)
  )
  OR EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id = grades.student_id AND s.parent_user_id = auth.uid()
  )
);

CREATE POLICY "grades teacher insert"
ON public.grades
FOR INSERT
TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR (
    has_role(auth.uid(), 'teacher'::app_role)
    AND public.teacher_can_access_grade(auth.uid(), student_id, subject_id)
  )
);

CREATE POLICY "grades teacher update"
ON public.grades
FOR UPDATE
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR (
    has_role(auth.uid(), 'teacher'::app_role)
    AND public.teacher_can_access_grade(auth.uid(), grades.student_id, grades.subject_id)
  )
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR (
    has_role(auth.uid(), 'teacher'::app_role)
    AND public.teacher_can_access_grade(auth.uid(), student_id, subject_id)
  )
);

CREATE POLICY "grades teacher delete"
ON public.grades
FOR DELETE
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR (
    has_role(auth.uid(), 'teacher'::app_role)
    AND public.teacher_can_access_grade(auth.uid(), grades.student_id, grades.subject_id)
  )
);