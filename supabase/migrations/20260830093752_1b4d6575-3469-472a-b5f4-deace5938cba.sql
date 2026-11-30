ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);

UPDATE public.audit_logs al
SET school_id = COALESCE(
  (al.new_data->>'school_id')::uuid,
  (al.old_data->>'school_id')::uuid,
  (SELECT p.school_id FROM public.profiles p WHERE p.id = al.user_id)
);

CREATE INDEX IF NOT EXISTS audit_logs_school_id_idx ON public.audit_logs(school_id);

CREATE OR REPLACE FUNCTION public.log_audit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid;
  uemail text;
  rec_id text;
  sid uuid;
BEGIN
  uid := auth.uid();
  BEGIN
    SELECT email, school_id INTO uemail, sid FROM public.profiles WHERE id = uid;
  EXCEPTION WHEN OTHERS THEN uemail := NULL; sid := NULL;
  END;

  IF TG_OP = 'DELETE' THEN
    BEGIN sid := COALESCE(sid, (to_jsonb(OLD)->>'school_id')::uuid); EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN rec_id := (OLD).id::text; EXCEPTION WHEN OTHERS THEN rec_id := NULL; END;
    INSERT INTO public.audit_logs (user_id, user_email, action, table_name, record_id, old_data, new_data, school_id)
    VALUES (uid, uemail, 'DELETE', TG_TABLE_NAME, rec_id, to_jsonb(OLD), NULL, sid);
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    BEGIN sid := COALESCE(sid, (to_jsonb(NEW)->>'school_id')::uuid); EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN rec_id := (NEW).id::text; EXCEPTION WHEN OTHERS THEN rec_id := NULL; END;
    INSERT INTO public.audit_logs (user_id, user_email, action, table_name, record_id, old_data, new_data, school_id)
    VALUES (uid, uemail, 'UPDATE', TG_TABLE_NAME, rec_id, to_jsonb(OLD), to_jsonb(NEW), sid);
    RETURN NEW;
  ELSIF TG_OP = 'INSERT' THEN
    BEGIN sid := COALESCE(sid, (to_jsonb(NEW)->>'school_id')::uuid); EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN rec_id := (NEW).id::text; EXCEPTION WHEN OTHERS THEN rec_id := NULL; END;
    INSERT INTO public.audit_logs (user_id, user_email, action, table_name, record_id, old_data, new_data, school_id)
    VALUES (uid, uemail, 'INSERT', TG_TABLE_NAME, rec_id, NULL, to_jsonb(NEW), sid);
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$function$;

DROP POLICY IF EXISTS "Admins read audit logs" ON public.audit_logs;
CREATE POLICY "Admins read their school audit logs"
ON public.audit_logs FOR SELECT TO authenticated
USING (
  public.is_superadmin()
  OR (public.has_role(auth.uid(), 'admin'::app_role) AND school_id = public.current_school_id())
);