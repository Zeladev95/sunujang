
-- 1) Tighten teachers SELECT policy
DROP POLICY IF EXISTS "teachers read auth" ON public.teachers;

CREATE POLICY "teachers read restricted"
ON public.teachers
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'accountant'::app_role)
  OR user_id = auth.uid()
);

-- Public directory view (non-sensitive fields only) for everyone signed in
CREATE OR REPLACE VIEW public.teachers_directory
WITH (security_invoker = on) AS
SELECT id, full_name, subject
FROM public.teachers;

GRANT SELECT ON public.teachers_directory TO authenticated;

-- 2) Restrict teacher_classes / teacher_subjects / teacher_class_subjects reads
DROP POLICY IF EXISTS "teacher_classes read auth" ON public.teacher_classes;
CREATE POLICY "teacher_classes read restricted"
ON public.teacher_classes
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.teachers t
    WHERE t.id = teacher_classes.teacher_id AND t.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "teacher_subjects read auth" ON public.teacher_subjects;
CREATE POLICY "teacher_subjects read restricted"
ON public.teacher_subjects
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.teachers t
    WHERE t.id = teacher_subjects.teacher_id AND t.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "tcs read auth" ON public.teacher_class_subjects;
CREATE POLICY "tcs read restricted"
ON public.teacher_class_subjects
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.teachers t
    WHERE t.id = teacher_class_subjects.teacher_id AND t.user_id = auth.uid()
  )
);

-- 3) Lock down email queue helper functions: service_role only + fixed search_path
ALTER FUNCTION public.enqueue_email(text, jsonb) SET search_path = public, pgmq;
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = public, pgmq;
ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb) SET search_path = public, pgmq;
ALTER FUNCTION public.delete_email(text, bigint) SET search_path = public, pgmq;

REVOKE ALL ON FUNCTION public.enqueue_email(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.read_email_batch(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.delete_email(text, bigint) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.delete_email(text, bigint) TO service_role;
