-- Restrict EXECUTE on SECURITY DEFINER functions that should not be callable by clients.
-- Email queue helpers are only meant to be called server-side with service_role.
REVOKE EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.delete_email(text, bigint) FROM anon, authenticated, public;

-- handle_new_user is a trigger function; should never be invoked directly.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated, public;

-- has_role and teacher_can_access_grade ARE used by RLS policies — keep EXECUTE for authenticated,
-- but block anonymous users from probing them.
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.teacher_can_access_grade(uuid, uuid, uuid) FROM anon, public;