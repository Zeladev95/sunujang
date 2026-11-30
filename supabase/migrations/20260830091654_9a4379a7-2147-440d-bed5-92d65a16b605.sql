-- PROFILES
DROP POLICY IF EXISTS "profiles admin all" ON public.profiles;
DROP POLICY IF EXISTS "profiles self read" ON public.profiles;

CREATE POLICY "profiles self read" ON public.profiles
FOR SELECT TO authenticated
USING (
  id = auth.uid()
  OR public.is_superadmin()
  OR (public.has_role(auth.uid(), 'admin'::app_role) AND school_id = public.current_school_id())
);

CREATE POLICY "profiles admin manage" ON public.profiles
FOR ALL TO authenticated
USING (
  public.is_superadmin()
  OR (public.has_role(auth.uid(), 'admin'::app_role) AND school_id = public.current_school_id())
)
WITH CHECK (
  public.is_superadmin()
  OR (public.has_role(auth.uid(), 'admin'::app_role) AND school_id = public.current_school_id())
);

-- USER ROLES
DROP POLICY IF EXISTS "roles admin manage" ON public.user_roles;
DROP POLICY IF EXISTS "roles self read" ON public.user_roles;

CREATE POLICY "roles self read" ON public.user_roles
FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_superadmin()
  OR (
    public.has_role(auth.uid(), 'admin'::app_role)
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_roles.user_id
        AND p.school_id = public.current_school_id()
    )
  )
);

CREATE POLICY "roles admin manage" ON public.user_roles
FOR ALL TO authenticated
USING (
  public.is_superadmin()
  OR (
    public.has_role(auth.uid(), 'admin'::app_role)
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_roles.user_id
        AND p.school_id = public.current_school_id()
    )
  )
)
WITH CHECK (
  public.is_superadmin()
  OR (
    public.has_role(auth.uid(), 'admin'::app_role)
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_roles.user_id
        AND p.school_id = public.current_school_id()
    )
  )
);