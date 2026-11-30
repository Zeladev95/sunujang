
-- Auto-link teachers.user_id to profiles.id by matching email
CREATE OR REPLACE FUNCTION public.link_teacher_user_id()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.user_id IS NULL AND NEW.email IS NOT NULL THEN
    SELECT id INTO NEW.user_id FROM public.profiles WHERE lower(email) = lower(NEW.email) LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_link_teacher_user_id ON public.teachers;
CREATE TRIGGER trg_link_teacher_user_id
BEFORE INSERT OR UPDATE OF email, user_id ON public.teachers
FOR EACH ROW EXECUTE FUNCTION public.link_teacher_user_id();

-- When a profile is created (new signup), backfill any teacher row with that email
CREATE OR REPLACE FUNCTION public.link_teacher_from_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email IS NOT NULL THEN
    UPDATE public.teachers
       SET user_id = NEW.id
     WHERE user_id IS NULL
       AND lower(email) = lower(NEW.email);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_link_teacher_from_profile ON public.profiles;
CREATE TRIGGER trg_link_teacher_from_profile
AFTER INSERT OR UPDATE OF email ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.link_teacher_from_profile();

-- Backfill existing teachers
UPDATE public.teachers t
   SET user_id = p.id
  FROM public.profiles p
 WHERE t.user_id IS NULL
   AND lower(p.email) = lower(t.email);
