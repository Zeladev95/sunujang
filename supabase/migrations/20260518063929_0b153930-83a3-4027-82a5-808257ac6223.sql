-- Tighten attendance-docs bucket: restrict teachers to documents linked to students in their assigned classes
DROP POLICY IF EXISTS "attendance docs teacher rw" ON storage.objects;

-- Teachers can read documents whose first folder segment is a student in their class
CREATE POLICY "attendance docs teacher read"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'attendance-docs'
  AND has_role(auth.uid(), 'teacher'::app_role)
  AND public.teacher_can_access_student(
    auth.uid(),
    NULLIF((storage.foldername(name))[1], '')::uuid
  )
);

-- Teachers can upload only into a folder named after a student they teach
CREATE POLICY "attendance docs teacher insert"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'attendance-docs'
  AND has_role(auth.uid(), 'teacher'::app_role)
  AND public.teacher_can_access_student(
    auth.uid(),
    NULLIF((storage.foldername(name))[1], '')::uuid
  )
);

-- Teachers can update/delete only their own students' docs (admin policy still covers all)
CREATE POLICY "attendance docs teacher update"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'attendance-docs'
  AND has_role(auth.uid(), 'teacher'::app_role)
  AND public.teacher_can_access_student(
    auth.uid(),
    NULLIF((storage.foldername(name))[1], '')::uuid
  )
)
WITH CHECK (
  bucket_id = 'attendance-docs'
  AND has_role(auth.uid(), 'teacher'::app_role)
  AND public.teacher_can_access_student(
    auth.uid(),
    NULLIF((storage.foldername(name))[1], '')::uuid
  )
);

CREATE POLICY "attendance docs teacher delete"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'attendance-docs'
  AND has_role(auth.uid(), 'teacher'::app_role)
  AND public.teacher_can_access_student(
    auth.uid(),
    NULLIF((storage.foldername(name))[1], '')::uuid
  )
);