
-- 1) Columns on student_payments
ALTER TABLE public.student_payments
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS created_by uuid,
  ADD COLUMN IF NOT EXISTS approved_by uuid,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;

ALTER TABLE public.student_payments
  DROP CONSTRAINT IF EXISTS student_payments_approval_status_chk;
ALTER TABLE public.student_payments
  ADD CONSTRAINT student_payments_approval_status_chk
  CHECK (approval_status IN ('approved','pending','rejected'));

-- 2) Columns on payslips
ALTER TABLE public.payslips
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS approval_requested_by uuid,
  ADD COLUMN IF NOT EXISTS approved_by uuid,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;

ALTER TABLE public.payslips
  DROP CONSTRAINT IF EXISTS payslips_approval_status_chk;
ALTER TABLE public.payslips
  ADD CONSTRAINT payslips_approval_status_chk
  CHECK (approval_status IN ('approved','pending','rejected'));

-- 3) Threshold helper
CREATE OR REPLACE FUNCTION public.approval_threshold()
RETURNS numeric LANGUAGE sql IMMUTABLE AS $$ SELECT 500000::numeric $$;

-- 4) Trigger: student_payments insert -> pending if amount >= threshold
CREATE OR REPLACE FUNCTION public.enforce_payment_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE admins uuid[];
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.created_by IS NULL THEN NEW.created_by := auth.uid(); END IF;
    IF NEW.amount >= public.approval_threshold() THEN
      NEW.approval_status := 'pending';
      NEW.approved_by := NULL;
      NEW.approved_at := NULL;
      admins := public.admin_user_ids();
      PERFORM public.notify_users(admins,
        'Paiement à valider',
        'Paiement de ' || NEW.amount::text || ' FCFA en attente de double validation.',
        '/approvals', 'warning');
    ELSE
      NEW.approval_status := COALESCE(NEW.approval_status, 'approved');
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_enforce_payment_approval ON public.student_payments;
CREATE TRIGGER trg_enforce_payment_approval
  BEFORE INSERT ON public.student_payments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_payment_approval();

-- 5) Trigger: payslips approval gate on finalize
CREATE OR REPLACE FUNCTION public.enforce_payslip_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE admins uuid[]; threshold numeric;
BEGIN
  threshold := public.approval_threshold();

  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'finalized' AND NEW.net >= threshold AND NEW.approval_status <> 'approved' THEN
      RAISE EXCEPTION 'Double validation requise pour finaliser une fiche de paie au net >= % FCFA', threshold;
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE: status changing to finalized
  IF NEW.status = 'finalized' AND COALESCE(OLD.status,'') <> 'finalized' AND NEW.net >= threshold THEN
    IF NEW.approval_status <> 'approved' THEN
      -- block and request approval
      NEW.status := OLD.status;
      NEW.approval_status := 'pending';
      NEW.approval_requested_by := auth.uid();
      admins := public.admin_user_ids();
      PERFORM public.notify_users(admins,
        'Fiche de paie à valider',
        'Net : ' || NEW.net::text || ' FCFA — en attente de double validation.',
        '/approvals', 'warning');
    END IF;
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_enforce_payslip_approval ON public.payslips;
CREATE TRIGGER trg_enforce_payslip_approval
  BEFORE INSERT OR UPDATE ON public.payslips
  FOR EACH ROW EXECUTE FUNCTION public.enforce_payslip_approval();

-- 6) Approval RPCs (admin-only, no self-approval)
CREATE OR REPLACE FUNCTION public.approve_student_payment(_id uuid)
RETURNS public.student_payments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.student_payments;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;
  SELECT * INTO r FROM public.student_payments WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Paiement introuvable'; END IF;
  IF r.approval_status <> 'pending' THEN
    RAISE EXCEPTION 'Paiement déjà traité (%).', r.approval_status;
  END IF;
  IF r.created_by IS NOT NULL AND r.created_by = auth.uid() THEN
    RAISE EXCEPTION 'L''auteur ne peut pas valider son propre paiement.';
  END IF;
  UPDATE public.student_payments
     SET approval_status = 'approved',
         approved_by = auth.uid(),
         approved_at = now()
   WHERE id = _id
   RETURNING * INTO r;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.reject_student_payment(_id uuid, _reason text DEFAULT NULL)
RETURNS public.student_payments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.student_payments;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;
  SELECT * INTO r FROM public.student_payments WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Paiement introuvable'; END IF;
  IF r.approval_status <> 'pending' THEN
    RAISE EXCEPTION 'Paiement déjà traité.';
  END IF;
  UPDATE public.student_payments
     SET approval_status = 'rejected',
         approved_by = auth.uid(),
         approved_at = now(),
         notes = COALESCE(notes,'') || CASE WHEN _reason IS NOT NULL THEN E'\n[Rejet] ' || _reason ELSE '' END
   WHERE id = _id
   RETURNING * INTO r;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.approve_payslip(_id uuid)
RETURNS public.payslips LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.payslips;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;
  SELECT * INTO r FROM public.payslips WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Fiche introuvable'; END IF;
  IF r.approval_status <> 'pending' THEN
    RAISE EXCEPTION 'Fiche déjà traitée (%).', r.approval_status;
  END IF;
  IF COALESCE(r.approval_requested_by, r.generated_by) = auth.uid() THEN
    RAISE EXCEPTION 'L''auteur ne peut pas valider sa propre fiche de paie.';
  END IF;
  UPDATE public.payslips
     SET approval_status = 'approved',
         approved_by = auth.uid(),
         approved_at = now(),
         status = 'finalized'
   WHERE id = _id
   RETURNING * INTO r;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.reject_payslip(_id uuid, _reason text DEFAULT NULL)
RETURNS public.payslips LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.payslips;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;
  SELECT * INTO r FROM public.payslips WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Fiche introuvable'; END IF;
  IF r.approval_status <> 'pending' THEN
    RAISE EXCEPTION 'Fiche déjà traitée.';
  END IF;
  UPDATE public.payslips
     SET approval_status = 'rejected',
         approved_by = auth.uid(),
         approved_at = now()
   WHERE id = _id
   RETURNING * INTO r;
  RETURN r;
END $$;

GRANT EXECUTE ON FUNCTION public.approve_student_payment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_student_payment(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_payslip(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_payslip(uuid, text) TO authenticated;
