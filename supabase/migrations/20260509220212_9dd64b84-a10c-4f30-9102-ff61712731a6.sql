-- Restrict student visibility for teachers to only their assigned classes
CREATE OR REPLACE FUNCTION public.teacher_can_access_student(_user_id uuid, _student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.teachers t
    JOIN public.teacher_classes tc ON tc.teacher_id = t.id
    JOIN public.students s ON s.class_id = tc.class_id
    WHERE t.user_id = _user_id AND s.id = _student_id
  )
$$;

DROP POLICY IF EXISTS "students read" ON public.students;
CREATE POLICY "students read" ON public.students
FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'accountant'::app_role)
  OR (has_role(auth.uid(), 'teacher'::app_role) AND public.teacher_can_access_student(auth.uid(), id))
  OR (parent_user_id = auth.uid())
);