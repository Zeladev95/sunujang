-- Pending: apply through lov_database--migration after Lovable Cloud is resumed.
-- This file has NOT been applied; do not consider registration alerts active.
CREATE OR REPLACE FUNCTION public.notify_on_new_school()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, body, link, type)
  SELECT DISTINCT r.user_id,
    'Nouvel établissement inscrit',
    NEW.name || ' (' || NEW.code || ') vient de s’inscrire.',
    '/saas', 'info'
  FROM public.user_roles r
  WHERE r.role = 'superadmin';
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_on_new_school() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER notify_new_school
AFTER INSERT ON public.schools
FOR EACH ROW EXECUTE FUNCTION public.notify_on_new_school();