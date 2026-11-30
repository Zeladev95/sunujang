CREATE TABLE public.teacher_payroll_rule_exclusions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  rule_code text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, rule_code)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.teacher_payroll_rule_exclusions TO authenticated;
GRANT ALL ON public.teacher_payroll_rule_exclusions TO service_role;

ALTER TABLE public.teacher_payroll_rule_exclusions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "School members can view rule exclusions"
ON public.teacher_payroll_rule_exclusions FOR SELECT TO authenticated
USING (school_id = public.current_school_id() OR public.is_superadmin());

CREATE POLICY "Admins and accountants manage rule exclusions"
ON public.teacher_payroll_rule_exclusions FOR ALL TO authenticated
USING (
  school_id = public.current_school_id()
  AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'accountant'))
)
WITH CHECK (
  school_id = public.current_school_id()
  AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'accountant'))
);

CREATE INDEX idx_tpre_teacher ON public.teacher_payroll_rule_exclusions (teacher_id);

CREATE TRIGGER update_tpre_updated_at
BEFORE UPDATE ON public.teacher_payroll_rule_exclusions
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();