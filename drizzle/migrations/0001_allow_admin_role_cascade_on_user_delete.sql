CREATE OR REPLACE FUNCTION public.protect_admin_role()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.role = 'admin' THEN
    -- Account itself is being deleted (cascade from auth.users): allow
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = OLD.user_id) THEN
      RETURN OLD;
    END IF;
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
$function$;
REVOKE EXECUTE ON FUNCTION public.protect_admin_role() FROM PUBLIC, anon, authenticated;