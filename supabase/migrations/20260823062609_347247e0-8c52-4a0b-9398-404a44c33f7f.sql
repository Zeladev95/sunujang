ALTER TABLE public.grades
  ADD COLUMN IF NOT EXISTS class_id uuid REFERENCES public.classes(id),
  ADD COLUMN IF NOT EXISTS year text;

UPDATE public.grades g
SET class_id = COALESCE(g.class_id, s.class_id),
    year = COALESCE(g.year, c.year)
FROM public.students s
LEFT JOIN public.classes c ON c.id = s.class_id
WHERE s.id = g.student_id AND (g.class_id IS NULL OR g.year IS NULL);

CREATE OR REPLACE FUNCTION public.set_grade_context()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.class_id IS NULL OR NEW.year IS NULL THEN
    SELECT COALESCE(NEW.class_id, s.class_id), COALESCE(NEW.year, c.year)
      INTO NEW.class_id, NEW.year
    FROM public.students s
    LEFT JOIN public.classes c ON c.id = s.class_id
    WHERE s.id = NEW.student_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_grade_context ON public.grades;
CREATE TRIGGER trg_set_grade_context
BEFORE INSERT OR UPDATE ON public.grades
FOR EACH ROW EXECUTE FUNCTION public.set_grade_context();

CREATE INDEX IF NOT EXISTS grades_year_class_idx ON public.grades (year, class_id);