CREATE TABLE public.payment_installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL,
  due_date date NOT NULL,
  amount numeric NOT NULL,
  label text,
  status text NOT NULL DEFAULT 'pending',
  paid_payment_id uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_installments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "installments read"
ON public.payment_installments FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'accountant'::app_role)
  OR EXISTS (SELECT 1 FROM students s WHERE s.id = payment_installments.student_id AND s.parent_user_id = auth.uid())
);

CREATE POLICY "installments accountant write"
ON public.payment_installments FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'accountant'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'accountant'::app_role));

CREATE INDEX idx_payment_installments_student ON public.payment_installments(student_id);
CREATE INDEX idx_payment_installments_due ON public.payment_installments(due_date);