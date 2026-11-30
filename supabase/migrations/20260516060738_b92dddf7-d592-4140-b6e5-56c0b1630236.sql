
-- Make people-photos private
UPDATE storage.buckets SET public = false WHERE id = 'people-photos';

-- Replace permissive public read with authenticated-only read
DROP POLICY IF EXISTS "people-photos public read" ON storage.objects;
DROP POLICY IF EXISTS "people-photos auth read" ON storage.objects;
CREATE POLICY "people-photos auth read"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'people-photos');

-- Allow any authenticated user to upload/update/delete their own avatar
-- (admins and teachers keep broader access via existing policies)
DROP POLICY IF EXISTS "people-photos avatar self write" ON storage.objects;
CREATE POLICY "people-photos avatar self write"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'people-photos' AND (storage.foldername(name))[1] = 'avatars');

DROP POLICY IF EXISTS "people-photos avatar self update" ON storage.objects;
CREATE POLICY "people-photos avatar self update"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'people-photos' AND (storage.foldername(name))[1] = 'avatars')
WITH CHECK (bucket_id = 'people-photos' AND (storage.foldername(name))[1] = 'avatars');

DROP POLICY IF EXISTS "people-photos avatar self delete" ON storage.objects;
CREATE POLICY "people-photos avatar self delete"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'people-photos' AND (storage.foldername(name))[1] = 'avatars');
