ALTER TABLE public.grades ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'devoir';
ALTER TABLE public.grades DROP CONSTRAINT IF EXISTS grades_kind_check;
ALTER TABLE public.grades ADD CONSTRAINT grades_kind_check CHECK (kind IN ('devoir','composition'));