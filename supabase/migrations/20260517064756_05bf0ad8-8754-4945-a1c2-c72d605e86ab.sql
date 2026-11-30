
-- Tighten people-photos read: only admin/teacher/accountant, or parents for their child's photo, or own avatar
DROP POLICY IF EXISTS "people-photos auth read" ON storage.objects;
CREATE POLICY "people-photos restricted read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'people-photos' AND (
    public.has_role(auth.uid(), 'admin') OR
    public.has_role(auth.uid(), 'teacher') OR
    public.has_role(auth.uid(), 'accountant') OR
    -- own avatar: avatars/<uid>/...
    ((storage.foldername(name))[1] = 'avatars' AND (storage.foldername(name))[2] = auth.uid()::text) OR
    -- parent: photo path equals student's photo_url for one of their children
    EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.parent_user_id = auth.uid()
        AND s.photo_url LIKE '%/people-photos/' || name
    )
  )
);

-- Tighten avatar self write/update/delete: require avatars/<uid>/...
DROP POLICY IF EXISTS "people-photos avatar self write" ON storage.objects;
DROP POLICY IF EXISTS "people-photos avatar self update" ON storage.objects;
DROP POLICY IF EXISTS "people-photos avatar self delete" ON storage.objects;

CREATE POLICY "people-photos avatar self write"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'people-photos'
  AND (storage.foldername(name))[1] = 'avatars'
  AND (storage.foldername(name))[2] = auth.uid()::text
);
CREATE POLICY "people-photos avatar self update"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'people-photos'
  AND (storage.foldername(name))[1] = 'avatars'
  AND (storage.foldername(name))[2] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'people-photos'
  AND (storage.foldername(name))[1] = 'avatars'
  AND (storage.foldername(name))[2] = auth.uid()::text
);
CREATE POLICY "people-photos avatar self delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'people-photos'
  AND (storage.foldername(name))[1] = 'avatars'
  AND (storage.foldername(name))[2] = auth.uid()::text
);

-- Tighten attendance-docs read: admin/teacher, or parent for their own child's record
DROP POLICY IF EXISTS "attendance docs parent read" ON storage.objects;
CREATE POLICY "attendance docs restricted read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'attendance-docs' AND (
    public.has_role(auth.uid(), 'admin') OR
    public.has_role(auth.uid(), 'teacher') OR
    EXISTS (
      SELECT 1 FROM public.attendance_records ar
      JOIN public.students s ON s.id = ar.student_id
      WHERE s.parent_user_id = auth.uid()
        AND ar.justification_doc_url LIKE '%/attendance-docs/' || name
    )
  )
);
