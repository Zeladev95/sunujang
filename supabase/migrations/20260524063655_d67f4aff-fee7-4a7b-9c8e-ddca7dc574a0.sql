
-- 1. school_calendar
CREATE TABLE public.school_calendar (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  start_date date NOT NULL,
  end_date date NOT NULL,
  type text NOT NULL CHECK (type IN ('cours','vacances','examen')),
  label text,
  year text NOT NULL DEFAULT '2025-2026',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.school_calendar ENABLE ROW LEVEL SECURITY;
CREATE POLICY "school_calendar read auth" ON public.school_calendar FOR SELECT TO authenticated USING (true);
CREATE POLICY "school_calendar admin write" ON public.school_calendar FOR ALL TO authenticated USING (has_role(auth.uid(),'admin')) WITH CHECK (has_role(auth.uid(),'admin'));

-- 2. holidays
CREATE TABLE public.holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  date date NOT NULL,
  is_paid boolean NOT NULL DEFAULT true,
  is_recurring boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
CREATE POLICY "holidays read auth" ON public.holidays FOR SELECT TO authenticated USING (true);
CREATE POLICY "holidays admin write" ON public.holidays FOR ALL TO authenticated USING (has_role(auth.uid(),'admin')) WITH CHECK (has_role(auth.uid(),'admin'));

-- 3. payroll_settings (singleton)
CREATE TABLE public.payroll_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  ipres_employee_pct numeric NOT NULL DEFAULT 5.6,
  ipres_cadre_extra_pct numeric NOT NULL DEFAULT 2.4,
  ipres_ceiling numeric NOT NULL DEFAULT 432000,
  ipm_employee_pct numeric NOT NULL DEFAULT 2.5,
  ipres_employer_pct numeric NOT NULL DEFAULT 8.4,
  ipres_cadre_employer_extra_pct numeric NOT NULL DEFAULT 3.6,
  css_employer_pct numeric NOT NULL DEFAULT 7,
  accident_employer_pct numeric NOT NULL DEFAULT 1,
  ipm_employer_pct numeric NOT NULL DEFAULT 5,
  cfce_employer_pct numeric NOT NULL DEFAULT 3,
  formation_employer_pct numeric NOT NULL DEFAULT 1,
  holiday_bonus_pct numeric NOT NULL DEFAULT 50,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payroll_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "payroll_settings read auth" ON public.payroll_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "payroll_settings admin write" ON public.payroll_settings FOR ALL TO authenticated USING (has_role(auth.uid(),'admin')) WITH CHECK (has_role(auth.uid(),'admin'));
INSERT INTO public.payroll_settings (id) VALUES (true);

-- 4. teacher_payroll_profile
CREATE TABLE public.teacher_payroll_profile (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL UNIQUE,
  is_cadre boolean NOT NULL DEFAULT false,
  bonus_default numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.teacher_payroll_profile ENABLE ROW LEVEL SECURITY;
CREATE POLICY "payroll_profile read" ON public.teacher_payroll_profile FOR SELECT TO authenticated USING (
  has_role(auth.uid(),'admin') OR has_role(auth.uid(),'accountant')
  OR EXISTS (SELECT 1 FROM teachers t WHERE t.id = teacher_payroll_profile.teacher_id AND t.user_id = auth.uid())
);
CREATE POLICY "payroll_profile write" ON public.teacher_payroll_profile FOR ALL TO authenticated USING (
  has_role(auth.uid(),'admin') OR has_role(auth.uid(),'accountant')
) WITH CHECK (
  has_role(auth.uid(),'admin') OR has_role(auth.uid(),'accountant')
);

-- 5. payslips
CREATE TABLE public.payslips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL,
  period_year integer NOT NULL,
  period_month integer NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  working_days integer NOT NULL DEFAULT 0,
  worked_days integer NOT NULL DEFAULT 0,
  absence_days integer NOT NULL DEFAULT 0,
  holiday_worked_days integer NOT NULL DEFAULT 0,
  base_salary numeric NOT NULL DEFAULT 0,
  bonuses numeric NOT NULL DEFAULT 0,
  overtime numeric NOT NULL DEFAULT 0,
  holiday_bonus numeric NOT NULL DEFAULT 0,
  gross numeric NOT NULL DEFAULT 0,
  ipres_employee numeric NOT NULL DEFAULT 0,
  ipm_employee numeric NOT NULL DEFAULT 0,
  absence_deduction numeric NOT NULL DEFAULT 0,
  total_deductions numeric NOT NULL DEFAULT 0,
  net numeric NOT NULL DEFAULT 0,
  employer_charges numeric NOT NULL DEFAULT 0,
  total_cost numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','finalized')),
  details jsonb,
  generated_at timestamptz NOT NULL DEFAULT now(),
  generated_by uuid,
  UNIQUE (teacher_id, period_year, period_month)
);
ALTER TABLE public.payslips ENABLE ROW LEVEL SECURITY;
CREATE POLICY "payslips read" ON public.payslips FOR SELECT TO authenticated USING (
  has_role(auth.uid(),'admin') OR has_role(auth.uid(),'accountant')
  OR EXISTS (SELECT 1 FROM teachers t WHERE t.id = payslips.teacher_id AND t.user_id = auth.uid())
);
CREATE POLICY "payslips write" ON public.payslips FOR ALL TO authenticated USING (
  has_role(auth.uid(),'admin') OR has_role(auth.uid(),'accountant')
) WITH CHECK (
  has_role(auth.uid(),'admin') OR has_role(auth.uid(),'accountant')
);

CREATE INDEX idx_payslips_teacher_period ON public.payslips(teacher_id, period_year, period_month);
CREATE INDEX idx_school_calendar_dates ON public.school_calendar(start_date, end_date);
CREATE INDEX idx_holidays_date ON public.holidays(date);
