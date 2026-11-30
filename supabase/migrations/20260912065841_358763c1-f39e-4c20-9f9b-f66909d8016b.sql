CREATE TABLE IF NOT EXISTS public.payroll_earning_items (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  code text NOT NULL,
  label text NOT NULL,
  category text NOT NULL DEFAULT 'bonus',
  amount numeric NOT NULL DEFAULT 0,
  base_amount numeric,
  quantity text,
  taxable boolean NOT NULL DEFAULT true,
  contributable boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT payroll_earning_items_category_check CHECK (category = ANY (ARRAY[
    'base_salary','sursalaire','overtime','transport','meal','performance',
    'exceptional','responsibility','allowance','bonus','other'
  ])),
  CONSTRAINT payroll_earning_items_unique UNIQUE (teacher_id, code)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.payroll_earning_items TO authenticated;
GRANT ALL ON public.payroll_earning_items TO service_role;

ALTER TABLE public.payroll_earning_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "School staff manage earning items"
  ON public.payroll_earning_items FOR ALL TO authenticated
  USING (
    school_id = public.current_school_id()
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'accountant'))
  )
  WITH CHECK (
    school_id = public.current_school_id()
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'accountant'))
  );

CREATE POLICY "Teachers view their own earning items"
  ON public.payroll_earning_items FOR SELECT TO authenticated
  USING (
    teacher_id IN (SELECT t.id FROM public.teachers t WHERE t.user_id = auth.uid())
  );

CREATE POLICY "Superadmin reads earning items"
  ON public.payroll_earning_items FOR SELECT TO authenticated
  USING (public.is_superadmin());

CREATE TRIGGER update_payroll_earning_items_updated_at
  BEFORE UPDATE ON public.payroll_earning_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.payroll_rules
  ADD COLUMN IF NOT EXISTS fixed_base_amount numeric NOT NULL DEFAULT 0;

ALTER TABLE public.payroll_rules DROP CONSTRAINT IF EXISTS payroll_rules_base_check;
ALTER TABLE public.payroll_rules
  ADD CONSTRAINT payroll_rules_base_check CHECK (base = ANY (ARRAY[
    'gross','taxable','base_salary','gains','contribution_base','fixed_base'
  ]));

ALTER TABLE public.payslips
  ADD COLUMN IF NOT EXISTS total_gains numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS non_taxable_gross numeric NOT NULL DEFAULT 0;

-- Recopie des primes / indemnités / heures supplémentaires existantes en rubriques
INSERT INTO public.payroll_earning_items
  (school_id, teacher_id, code, label, category, amount, taxable, contributable, active, sort_order)
SELECT p.school_id, p.teacher_id, 'PRIME', 'Primes', 'bonus', p.bonus_default, false, false, true, 30
FROM public.teacher_payroll_profile p
WHERE COALESCE(p.bonus_default, 0) > 0 AND p.school_id IS NOT NULL
ON CONFLICT (teacher_id, code) DO NOTHING;

INSERT INTO public.payroll_earning_items
  (school_id, teacher_id, code, label, category, amount, taxable, contributable, active, sort_order)
SELECT p.school_id, p.teacher_id, 'INDEM', 'Indemnités', 'allowance', p.allowances_default, false, false, true, 40
FROM public.teacher_payroll_profile p
WHERE COALESCE(p.allowances_default, 0) > 0 AND p.school_id IS NOT NULL
ON CONFLICT (teacher_id, code) DO NOTHING;

INSERT INTO public.payroll_earning_items
  (school_id, teacher_id, code, label, category, amount, taxable, contributable, active, sort_order)
SELECT p.school_id, p.teacher_id, 'HS', 'Heures supplémentaires', 'overtime', p.overtime_default, true, true, true, 20
FROM public.teacher_payroll_profile p
WHERE COALESCE(p.overtime_default, 0) > 0 AND p.school_id IS NOT NULL
ON CONFLICT (teacher_id, code) DO NOTHING;