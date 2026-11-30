-- Fix 1: Restrict payroll_settings SELECT to admin and accountant only
DROP POLICY IF EXISTS "payroll_settings read auth" ON public.payroll_settings;
CREATE POLICY "payroll_settings read"
ON public.payroll_settings
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'accountant'::app_role));

-- Fix 2: people-photos — remove broad teacher write/update/delete (admin handles photo management;
-- teachers retain their own avatar self-write policies)
DROP POLICY IF EXISTS "people-photos auth write" ON storage.objects;
DROP POLICY IF EXISTS "people-photos auth update" ON storage.objects;
DROP POLICY IF EXISTS "people-photos auth delete" ON storage.objects;

CREATE POLICY "people-photos admin write"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'people-photos' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "people-photos admin update"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'people-photos' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "people-photos admin delete"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'people-photos' AND has_role(auth.uid(), 'admin'::app_role));

-- Fix 3: attendance-docs teacher read — scope to students the teacher can access
DROP POLICY IF EXISTS "attendance docs restricted read" ON storage.objects;
CREATE POLICY "attendance docs restricted read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'attendance-docs'
  AND (
    has_role(auth.uid(), 'admin'::app_role)
    OR (
      has_role(auth.uid(), 'teacher'::app_role)
      AND teacher_can_access_student(
        auth.uid(),
        (NULLIF((storage.foldername(name))[1], ''::text))::uuid
      )
    )
    OR EXISTS (
      SELECT 1 FROM attendance_records ar
      JOIN students s ON s.id = ar.student_id
      WHERE s.parent_user_id = auth.uid()
        AND ar.justification_doc_url LIKE ('%/attendance-docs/' || objects.name)
    )
  )
);