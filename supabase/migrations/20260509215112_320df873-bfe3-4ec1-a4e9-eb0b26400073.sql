CREATE OR REPLACE FUNCTION public.teacher_can_access_grade(_user_id uuid, _student_id uuid, _subject_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.teachers t
    JOIN public.teacher_classes tc ON tc.teacher_id = t.id
    JOIN public.students s ON s.id = _student_id
    WHERE t.user_id = _user_id
      AND tc.class_id = s.class_id
  )
$function$;