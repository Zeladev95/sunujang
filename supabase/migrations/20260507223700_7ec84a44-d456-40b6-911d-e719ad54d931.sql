CREATE TABLE public.subject_level_coefficients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  level text NOT NULL,
  coefficient numeric NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject_id, level)
);

ALTER TABLE public.subject_level_coefficients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "subject_level_coefficients read"
ON public.subject_level_coefficients FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "subject_level_coefficients admin write"
ON public.subject_level_coefficients FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_slc_subject ON public.subject_level_coefficients(subject_id);
CREATE INDEX idx_slc_level ON public.subject_level_coefficients(level);