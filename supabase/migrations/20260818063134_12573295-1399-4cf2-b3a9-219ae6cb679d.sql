CREATE TABLE public.payslip_templates (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id uuid NOT NULL UNIQUE REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Bulletin de Paie',
  primary_color text,
  show_logo boolean NOT NULL DEFAULT true,
  show_school_info boolean NOT NULL DEFAULT true,
  show_ident boolean NOT NULL DEFAULT true,
  show_bases boolean NOT NULL DEFAULT true,
  show_cumuls boolean NOT NULL DEFAULT true,
  show_signatures boolean NOT NULL DEFAULT true,
  signature_left_label text NOT NULL DEFAULT 'Signature employeur',
  signature_right_label text NOT NULL DEFAULT 'Signature employé (Lu et approuvé)',
  header_note text,
  footer_note text,
  net_label text NOT NULL DEFAULT 'Net à payer',
  net_sub_note text NOT NULL DEFAULT 'Arrondi à la centaine inférieure • Règlement: Virement / Caisse',
  legal_note text NOT NULL DEFAULT 'Conforme aux cotisations sociales du Sénégal (IPRES, IPM, IRPP, TRIMF)',
  convention_label text NOT NULL DEFAULT 'C.C. Enseignement',
  round_net boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.payslip_templates TO authenticated;
GRANT ALL ON public.payslip_templates TO service_role;

ALTER TABLE public.payslip_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "School members can view their payslip template"
ON public.payslip_templates FOR SELECT TO authenticated
USING (school_id = public.current_school_id());

CREATE POLICY "School admins can insert their payslip template"
ON public.payslip_templates FOR INSERT TO authenticated
WITH CHECK (school_id = public.current_school_id() AND public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "School admins can update their payslip template"
ON public.payslip_templates FOR UPDATE TO authenticated
USING (school_id = public.current_school_id() AND public.has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (school_id = public.current_school_id() AND public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "School admins can delete their payslip template"
ON public.payslip_templates FOR DELETE TO authenticated
USING (school_id = public.current_school_id() AND public.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_payslip_templates_updated_at
BEFORE UPDATE ON public.payslip_templates
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();