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
    BEGIN sid := COALESCE(sid, public.current_school_id()); EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN rec_id := (OLD).id::text; EXCEPTION WHEN OTHERS THEN rec_id := NULL; END;
    INSERT INTO public.audit_logs (user_id, user_email, action, table_name, record_id, old_data, new_data, school_id)
    VALUES (uid, uemail, 'DELETE', TG_TABLE_NAME, rec_id, to_jsonb(OLD), NULL, sid);
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    BEGIN sid := COALESCE(sid, (to_jsonb(NEW)->>'school_id')::uuid); EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN sid := COALESCE(sid, public.current_school_id()); EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN rec_id := (NEW).id::text; EXCEPTION WHEN OTHERS THEN rec_id := NULL; END;
    INSERT INTO public.audit_logs (user_id, user_email, action, table_name, record_id, old_data, new_data, school_id)
    VALUES (uid, uemail, 'UPDATE', TG_TABLE_NAME, rec_id, to_jsonb(OLD), to_jsonb(NEW), sid);
    RETURN NEW;
  ELSIF TG_OP = 'INSERT' THEN
    BEGIN sid := COALESCE(sid, (to_jsonb(NEW)->>'school_id')::uuid); EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN sid := COALESCE(sid, public.current_school_id()); EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN rec_id := (NEW).id::text; EXCEPTION WHEN OTHERS THEN rec_id := NULL; END;
    INSERT INTO public.audit_logs (user_id, user_email, action, table_name, record_id, old_data, new_data, school_id)
    VALUES (uid, uemail, 'INSERT', TG_TABLE_NAME, rec_id, NULL, to_jsonb(NEW), sid);
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$function$;

DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'classes','subjects','rooms','timetable_slots','teacher_attendance','holidays',
    'school_calendar','lesson_entries','council_appreciations','payroll_settings',
    'bulletin_templates','payslip_templates','subject_level_coefficients',
    'teacher_class_subjects','teacher_classes','teacher_subjects',
    'teacher_payroll_profile','promotion_batches','promotion_moves'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name=t) THEN
      EXECUTE format('DROP TRIGGER IF EXISTS audit_%1$s ON public.%1$I', t);
      EXECUTE format(
        'CREATE TRIGGER audit_%1$s AFTER INSERT OR UPDATE OR DELETE ON public.%1$I FOR EACH ROW EXECUTE FUNCTION public.log_audit()',
        t
      );
    END IF;
  END LOOP;
END $$;