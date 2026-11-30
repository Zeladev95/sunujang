
-- Helper: insert notifications for many users at once
CREATE OR REPLACE FUNCTION public.notify_users(_user_ids uuid[], _title text, _body text, _link text, _type text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _user_ids IS NULL OR array_length(_user_ids, 1) IS NULL THEN
    RETURN;
  END IF;
  INSERT INTO public.notifications (user_id, title, body, link, type)
  SELECT u, _title, _body, _link, COALESCE(_type, 'info')
  FROM unnest(_user_ids) u
  WHERE u IS NOT NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_user_ids()
RETURNS uuid[]
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(user_id), ARRAY[]::uuid[]) FROM public.user_roles WHERE role = 'admin';
$$;

-- 1) Nouveau paiement élève
CREATE OR REPLACE FUNCTION public.notify_on_student_payment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s_name text; p_uid uuid; admins uuid[];
BEGIN
  SELECT full_name, parent_user_id INTO s_name, p_uid FROM public.students WHERE id = NEW.student_id;
  admins := public.admin_user_ids();
  PERFORM public.notify_users(admins,
    'Nouveau paiement reçu',
    COALESCE(s_name,'Élève') || ' — ' || NEW.amount::text || ' FCFA',
    '/payments', 'success');
  IF p_uid IS NOT NULL THEN
    PERFORM public.notify_users(ARRAY[p_uid],
      'Paiement enregistré',
      'Paiement de ' || NEW.amount::text || ' FCFA enregistré pour ' || COALESCE(s_name,'votre enfant'),
      '/payments', 'success');
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_student_payment ON public.student_payments;
CREATE TRIGGER trg_notify_student_payment AFTER INSERT ON public.student_payments
FOR EACH ROW EXECUTE FUNCTION public.notify_on_student_payment();

-- 2) Absence / retard signalé
CREATE OR REPLACE FUNCTION public.notify_on_attendance()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s_name text; p_uid uuid; lbl text;
BEGIN
  IF NEW.status NOT IN ('absent','late') THEN RETURN NEW; END IF;
  SELECT full_name, parent_user_id INTO s_name, p_uid FROM public.students WHERE id = NEW.student_id;
  IF p_uid IS NULL THEN RETURN NEW; END IF;
  lbl := CASE NEW.status WHEN 'absent' THEN 'Absence signalée' ELSE 'Retard signalé' END;
  PERFORM public.notify_users(ARRAY[p_uid], lbl,
    COALESCE(s_name,'Votre enfant') || ' — ' || to_char(NEW.date, 'DD/MM/YYYY'),
    '/attendance',
    CASE NEW.status WHEN 'absent' THEN 'warning' ELSE 'info' END);
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_attendance ON public.attendance_records;
CREATE TRIGGER trg_notify_attendance AFTER INSERT ON public.attendance_records
FOR EACH ROW EXECUTE FUNCTION public.notify_on_attendance();

-- 3) Nouvelle note
CREATE OR REPLACE FUNCTION public.notify_on_grade()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s_name text; p_uid uuid; subj text;
BEGIN
  SELECT full_name, parent_user_id INTO s_name, p_uid FROM public.students WHERE id = NEW.student_id;
  SELECT name INTO subj FROM public.subjects WHERE id = NEW.subject_id;
  IF p_uid IS NULL THEN RETURN NEW; END IF;
  PERFORM public.notify_users(ARRAY[p_uid],
    'Nouvelle note',
    COALESCE(s_name,'Votre enfant') || ' — ' || COALESCE(subj,'') || ' : ' || NEW.score::text || '/' || NEW.max_score::text,
    '/grades', 'info');
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_grade ON public.grades;
CREATE TRIGGER trg_notify_grade AFTER INSERT ON public.grades
FOR EACH ROW EXECUTE FUNCTION public.notify_on_grade();

-- 4) Fiche de paie finalisée
CREATE OR REPLACE FUNCTION public.notify_on_payslip()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t_uid uuid;
BEGIN
  IF NEW.status <> 'finalized' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'finalized' THEN RETURN NEW; END IF;
  SELECT user_id INTO t_uid FROM public.teachers WHERE id = NEW.teacher_id;
  IF t_uid IS NULL THEN RETURN NEW; END IF;
  PERFORM public.notify_users(ARRAY[t_uid],
    'Fiche de paie disponible',
    'Période ' || lpad(NEW.period_month::text,2,'0') || '/' || NEW.period_year || ' — Net : ' || NEW.net::text || ' FCFA',
    '/payroll', 'success');
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_payslip ON public.payslips;
CREATE TRIGGER trg_notify_payslip AFTER INSERT OR UPDATE OF status ON public.payslips
FOR EACH ROW EXECUTE FUNCTION public.notify_on_payslip();

-- 5) Conseil de classe finalisé → enseignants de la classe + admins
CREATE OR REPLACE FUNCTION public.notify_on_council()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c_name text; targets uuid[];
BEGIN
  IF NEW.status <> 'finalized' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'finalized' THEN RETURN NEW; END IF;
  SELECT name INTO c_name FROM public.classes WHERE id = NEW.class_id;
  SELECT COALESCE(array_agg(DISTINCT t.user_id), ARRAY[]::uuid[]) INTO targets
  FROM public.teachers t
  JOIN public.teacher_classes tc ON tc.teacher_id = t.id
  WHERE tc.class_id = NEW.class_id AND t.user_id IS NOT NULL;
  targets := targets || public.admin_user_ids();
  PERFORM public.notify_users(targets,
    'Conseil de classe validé',
    COALESCE(c_name,'Classe') || ' — ' || NEW.term || ' ' || NEW.year,
    '/council', 'success');
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_council ON public.council_sessions;
CREATE TRIGGER trg_notify_council AFTER INSERT OR UPDATE OF status ON public.council_sessions
FOR EACH ROW EXECUTE FUNCTION public.notify_on_council();

-- 6) Emploi du temps modifié → enseignant
CREATE OR REPLACE FUNCTION public.notify_on_timetable()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t_uid uuid; c_name text; subj text; day_lbl text; days text[] := ARRAY['Dim','Lun','Mar','Mer','Jeu','Ven','Sam']; rec record;
BEGIN
  rec := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  SELECT user_id INTO t_uid FROM public.teachers WHERE id = rec.teacher_id;
  IF t_uid IS NULL THEN RETURN rec; END IF;
  SELECT name INTO c_name FROM public.classes WHERE id = rec.class_id;
  SELECT name INTO subj FROM public.subjects WHERE id = rec.subject_id;
  day_lbl := days[rec.day_of_week + 1];
  PERFORM public.notify_users(ARRAY[t_uid],
    CASE TG_OP WHEN 'INSERT' THEN 'Nouveau créneau' WHEN 'UPDATE' THEN 'Créneau modifié' ELSE 'Créneau supprimé' END,
    COALESCE(c_name,'') || ' — ' || COALESCE(subj,'') || ' · ' || day_lbl || ' ' || to_char(rec.start_time,'HH24:MI'),
    '/timetable', 'info');
  RETURN rec;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_timetable ON public.timetable_slots;
CREATE TRIGGER trg_notify_timetable AFTER INSERT OR UPDATE OR DELETE ON public.timetable_slots
FOR EACH ROW EXECUTE FUNCTION public.notify_on_timetable();

-- 7) Nouvel utilisateur inscrit → admins
CREATE OR REPLACE FUNCTION public.notify_on_new_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.notify_users(public.admin_user_ids(),
    'Nouvel utilisateur',
    COALESCE(NULLIF(NEW.full_name,''), NEW.email, 'Nouveau compte'),
    '/admin/users', 'info');
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_new_profile ON public.profiles;
CREATE TRIGGER trg_notify_new_profile AFTER INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.notify_on_new_profile();

-- 8) Email en échec / bounce / complained / dlq → admins
CREATE OR REPLACE FUNCTION public.notify_on_email_failure()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status NOT IN ('failed','bounced','complained','dlq') THEN RETURN NEW; END IF;
  PERFORM public.notify_users(public.admin_user_ids(),
    'Échec d''envoi email (' || NEW.status || ')',
    NEW.template_name || ' → ' || NEW.recipient_email,
    '/admin/communications', 'error');
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_email_failure ON public.email_send_log;
CREATE TRIGGER trg_notify_email_failure AFTER INSERT ON public.email_send_log
FOR EACH ROW EXECUTE FUNCTION public.notify_on_email_failure();
