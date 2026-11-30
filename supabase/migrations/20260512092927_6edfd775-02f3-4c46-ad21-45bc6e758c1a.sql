
CREATE TABLE public.teacher_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL,
  date date NOT NULL,
  status text NOT NULL,
  minutes_late integer DEFAULT 0,
  reason text,
  justified boolean NOT NULL DEFAULT false,
  justification_doc_url text,
  recorded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, date)
);

ALTER TABLE public.teacher_attendance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "teacher_attendance admin write" ON public.teacher_attendance
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "teacher_attendance read" ON public.teacher_attendance
  FOR SELECT TO authenticated
  USING (
    has_role(auth.uid(), 'admin'::app_role)
    OR has_role(auth.uid(), 'accountant'::app_role)
    OR EXISTS (
      SELECT 1 FROM public.teachers t
      WHERE t.id = teacher_attendance.teacher_id AND t.user_id = auth.uid()
    )
  );

CREATE INDEX idx_teacher_attendance_teacher_date ON public.teacher_attendance(teacher_id, date);
