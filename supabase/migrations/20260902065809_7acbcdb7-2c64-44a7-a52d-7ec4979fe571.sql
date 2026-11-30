-- 1. Règles de paie versionnées
CREATE TABLE public.payroll_rules (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  code text NOT NULL,
  label text NOT NULL,
  category text NOT NULL CHECK (category IN ('employee_contribution','income_tax','other_deduction','employer_contribution')),
  calc_type text NOT NULL DEFAULT 'percent' CHECK (calc_type IN ('percent','fixed','bracket')),
  base text NOT NULL DEFAULT 'gross' CHECK (base IN ('gross','taxable','base_salary')),
  rate numeric NOT NULL DEFAULT 0,
  fixed_amount numeric NOT NULL DEFAULT 0,
  brackets jsonb,
  ceiling numeric,
  floor numeric,
  exempt_amount numeric NOT NULL DEFAULT 0,
  cadre_only boolean NOT NULL DEFAULT false,
  cadre_extra_rate numeric NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  effective_from date NOT NULL DEFAULT '2000-01-01',
  effective_to date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.payroll_rules TO authenticated;
GRANT ALL ON public.payroll_rules TO service_role;
ALTER TABLE public.payroll_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "payroll_rules_select" ON public.payroll_rules FOR SELECT TO authenticated
  USING (school_id = public.current_school_id() OR public.is_superadmin());
CREATE POLICY "payroll_rules_write" ON public.payroll_rules FOR ALL TO authenticated
  USING (school_id = public.current_school_id() AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant')))
  WITH CHECK (school_id = public.current_school_id() AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant')));

CREATE INDEX idx_payroll_rules_school ON public.payroll_rules(school_id, active, effective_from);

CREATE TRIGGER trg_payroll_rules_updated BEFORE UPDATE ON public.payroll_rules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Avances et prêts
CREATE TABLE public.payroll_advances (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'advance' CHECK (kind IN ('advance','loan')),
  label text,
  amount numeric NOT NULL DEFAULT 0,
  monthly_installment numeric NOT NULL DEFAULT 0,
  remaining numeric NOT NULL DEFAULT 0,
  start_year integer,
  start_month integer,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','settled','cancelled')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.payroll_advances TO authenticated;
GRANT ALL ON public.payroll_advances TO service_role;
ALTER TABLE public.payroll_advances ENABLE ROW LEVEL SECURITY;

CREATE POLICY "payroll_advances_select" ON public.payroll_advances FOR SELECT TO authenticated
  USING (school_id = public.current_school_id() OR public.is_superadmin());
CREATE POLICY "payroll_advances_write" ON public.payroll_advances FOR ALL TO authenticated
  USING (school_id = public.current_school_id() AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant')))
  WITH CHECK (school_id = public.current_school_id() AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant')));

CREATE INDEX idx_payroll_advances_teacher ON public.payroll_advances(teacher_id, status);

CREATE TRIGGER trg_payroll_advances_updated BEFORE UPDATE ON public.payroll_advances
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Profil de paie enseignant : type de rémunération et éléments contractuels
ALTER TABLE public.teacher_payroll_profile
  ADD COLUMN IF NOT EXISTS remuneration_type text NOT NULL DEFAULT 'base',
  ADD COLUMN IF NOT EXISTS contract_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS allowances_default numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS overtime_default numeric NOT NULL DEFAULT 0;

ALTER TABLE public.teacher_payroll_profile
  ADD CONSTRAINT teacher_payroll_profile_remuneration_type_chk
  CHECK (remuneration_type IN ('gross','net','base'));

-- 4. Bulletins : séparation stricte des notions
ALTER TABLE public.payslips
  ADD COLUMN IF NOT EXISTS allowances numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS taxable_gross numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS employee_contributions numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS income_tax numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS other_deductions numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS advances_deduction numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loan_repayment numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_payable numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS contract_net_salary numeric,
  ADD COLUMN IF NOT EXISTS remuneration_type text NOT NULL DEFAULT 'base';

UPDATE public.payslips SET net_payable = net WHERE net_payable = 0;

-- 5. Conversion des paramètres existants en règles de paie (aucun taux inventé)
INSERT INTO public.payroll_rules (school_id, code, label, category, calc_type, base, rate, cadre_extra_rate, ceiling, sort_order)
SELECT s.school_id, v.code, v.label, v.category, 'percent', 'gross', v.rate, v.extra, v.ceil_amt, v.ord
FROM public.payroll_settings s
CROSS JOIN LATERAL (VALUES
  ('IPRES_SAL','IPRES salariale','employee_contribution', s.ipres_employee_pct, s.ipres_cadre_extra_pct, NULLIF(s.ipres_ceiling,0), 10),
  ('IPM_SAL','IPM salariale','employee_contribution', s.ipm_employee_pct, 0::numeric, NULL::numeric, 20),
  ('IPRES_PAT','IPRES employeur','employer_contribution', s.ipres_employer_pct, s.ipres_cadre_employer_extra_pct, NULLIF(s.ipres_ceiling,0), 100),
  ('CSS_PAT','CSS (prestations familiales)','employer_contribution', s.css_employer_pct, 0::numeric, NULL::numeric, 110),
  ('AT_PAT','Accident du travail','employer_contribution', s.accident_employer_pct, 0::numeric, NULL::numeric, 120),
  ('IPM_PAT','IPM employeur','employer_contribution', s.ipm_employer_pct, 0::numeric, NULL::numeric, 130),
  ('CFCE_PAT','CFCE','employer_contribution', s.cfce_employer_pct, 0::numeric, NULL::numeric, 140),
  ('FPC_PAT','Contribution formation professionnelle','employer_contribution', s.formation_employer_pct, 0::numeric, NULL::numeric, 150)
) AS v(code,label,category,rate,extra,ceil_amt,ord)
WHERE v.rate > 0;