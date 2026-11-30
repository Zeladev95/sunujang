-- 1) Rôle superadmin
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'superadmin';

-- 2) Colonnes abonnement
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS subscription_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS subscription_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS plan text,
  ADD COLUMN IF NOT EXISTS internal_notes text;

ALTER TABLE public.schools
  DROP CONSTRAINT IF EXISTS schools_subscription_status_check;
ALTER TABLE public.schools
  ADD CONSTRAINT schools_subscription_status_check
  CHECK (subscription_status IN ('pending','trial','active','suspended'));

-- Les établissements existants restent actifs
UPDATE public.schools SET subscription_status = 'active' WHERE subscription_status = 'pending';
