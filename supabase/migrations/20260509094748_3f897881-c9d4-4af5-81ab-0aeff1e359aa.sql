-- Add monthly meal fee to global settings
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS meal_fee_monthly numeric NOT NULL DEFAULT 0;

-- Opt-in flag per student
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS meal_plan_enabled boolean NOT NULL DEFAULT false;

-- Meal payments per student per month
CREATE TABLE IF NOT EXISTS public.meal_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL,
  period_year integer NOT NULL,
  period_month integer NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  amount numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  payment_date date,
  method text NOT NULL DEFAULT 'cash',
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(student_id, period_year, period_month)
);

ALTER TABLE public.meal_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "meal_payments accountant write"
ON public.meal_payments FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'accountant'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'accountant'::app_role));

CREATE POLICY "meal_payments read"
ON public.meal_payments FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'accountant'::app_role)
  OR EXISTS (SELECT 1 FROM students s WHERE s.id = meal_payments.student_id AND s.parent_user_id = auth.uid())
);

CREATE INDEX IF NOT EXISTS idx_meal_payments_student ON public.meal_payments(student_id);
CREATE INDEX IF NOT EXISTS idx_meal_payments_period ON public.meal_payments(period_year, period_month);