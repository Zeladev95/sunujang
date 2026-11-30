CREATE TABLE public.bulletin_templates (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id uuid NOT NULL UNIQUE REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Bulletin de notes',
  paper_format text NOT NULL DEFAULT 'A4',
  orientation text NOT NULL DEFAULT 'portrait',
  header_note text,
  footer_note text,
  signature_left_label text NOT NULL DEFAULT 'Signature',
  signature_right_label text NOT NULL DEFAULT 'Cachet',
  show_signatures boolean NOT NULL DEFAULT true,
  show_rank boolean NOT NULL DEFAULT true,
  show_class_stats boolean NOT NULL DEFAULT true,
  show_general_appreciation boolean NOT NULL DEFAULT true,
  show_dev_compo boolean NOT NULL DEFAULT true,
  show_mention boolean NOT NULL DEFAULT true,
  show_teacher_comments boolean NOT NULL DEFAULT true,
  mentions jsonb NOT NULL DEFAULT '[{"min":16,"label":"Très bien"},{"min":14,"label":"Bien"},{"min":12,"label":"Assez bien"},{"min":10,"label":"Passable"},{"min":8,"label":"Insuffisant"},{"min":0,"label":"Très insuffisant"}]'::jsonb,
  appreciations jsonb NOT NULL DEFAULT '[{"min":16,"text":"Excellent trimestre. Élève brillant(e), continuez ainsi !"},{"min":14,"text":"Très bon trimestre. Travail sérieux et régulier, persévérez."},{"min":12,"text":"Bon trimestre dans l''ensemble. Des efforts à poursuivre."},{"min":10,"text":"Trimestre satisfaisant. Plus de régularité et de rigueur sont attendues."},{"min":8,"text":"Résultats insuffisants. Un travail plus soutenu est indispensable."},{"min":0,"text":"Résultats très insuffisants. Une remise en question s''impose dès maintenant."}]'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT bulletin_templates_format_chk CHECK (paper_format IN ('A4','A5')),
  CONSTRAINT bulletin_templates_orientation_chk CHECK (orientation IN ('portrait','landscape'))
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.bulletin_templates TO authenticated;
GRANT ALL ON public.bulletin_templates TO service_role;

ALTER TABLE public.bulletin_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "School members can view their bulletin template"
ON public.bulletin_templates FOR SELECT TO authenticated
USING (school_id = public.current_school_id());

CREATE POLICY "School admins can insert their bulletin template"
ON public.bulletin_templates FOR INSERT TO authenticated
WITH CHECK (school_id = public.current_school_id() AND public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "School admins can update their bulletin template"
ON public.bulletin_templates FOR UPDATE TO authenticated
USING (school_id = public.current_school_id() AND public.has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (school_id = public.current_school_id() AND public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "School admins can delete their bulletin template"
ON public.bulletin_templates FOR DELETE TO authenticated
USING (school_id = public.current_school_id() AND public.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_bulletin_templates_updated_at
BEFORE UPDATE ON public.bulletin_templates
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();