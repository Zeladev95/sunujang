CREATE OR REPLACE FUNCTION public.teacher_can_access_grade(_user_id uuid, _student_id uuid, _subject_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH s AS (SELECT class_id FROM public.students WHERE id = _student_id)
  SELECT EXISTS (
    SELECT 1
    FROM public.teachers t
    JOIN public.teacher_classes tc ON tc.teacher_id = t.id
    JOIN s ON s.class_id = tc.class_id
    WHERE t.user_id = _user_id
      AND (
        EXISTS (
          SELECT 1 FROM public.teacher_class_subjects tcs
          WHERE tcs.teacher_id = t.id
            AND tcs.class_id = tc.class_id
            AND tcs.subject_id = _subject_id
        )
        OR (
          NOT EXISTS (
            SELECT 1 FROM public.teacher_class_subjects tcs2
            WHERE tcs2.teacher_id = t.id AND tcs2.class_id = tc.class_id
          )
          AND EXISTS (
            SELECT 1 FROM public.teacher_subjects ts
            WHERE ts.teacher_id = t.id AND ts.subject_id = _subject_id
          )
        )
      )
  )
$function$;