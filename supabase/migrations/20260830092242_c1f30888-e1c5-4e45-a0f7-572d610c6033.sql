CREATE OR REPLACE FUNCTION public.protect_admin_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.role = 'admin' THEN
    IF OLD.user_id = auth.uid() THEN
      RAISE EXCEPTION 'Vous ne pouvez pas retirer votre propre rôle administrateur.';
    END IF;
    IF NOT is_superadmin() AND NOT EXISTS (
      SELECT 1 FROM public.user_roles ur
      JOIN public.profiles p ON p.id = ur.user_id
      WHERE ur.role = 'admin' AND ur.user_id <> OLD.user_id
        AND p.school_id = (SELECT school_id FROM public.profiles WHERE id = OLD.user_id)
    ) THEN
      RAISE EXCEPTION 'Impossible : c''est le dernier administrateur de cet établissement.';
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_admin_role ON public.user_roles;
CREATE TRIGGER trg_protect_admin_role
BEFORE DELETE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.protect_admin_role();