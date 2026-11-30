CREATE TABLE IF NOT EXISTS public.mfa_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS mfa_recovery_codes_user_idx ON public.mfa_recovery_codes(user_id);
GRANT SELECT ON public.mfa_recovery_codes TO authenticated;
GRANT ALL ON public.mfa_recovery_codes TO service_role;
ALTER TABLE public.mfa_recovery_codes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own recovery codes readable" ON public.mfa_recovery_codes;
CREATE POLICY "own recovery codes readable" ON public.mfa_recovery_codes
  FOR SELECT TO authenticated USING (user_id = auth.uid());