
CREATE TABLE public.app_settings (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id = true),
  school_name TEXT NOT NULL DEFAULT 'Mon École',
  currency TEXT NOT NULL DEFAULT 'EUR',
  currency_symbol TEXT NOT NULL DEFAULT '€',
  logo_url TEXT,
  address TEXT,
  phone TEXT,
  email TEXT,
  academic_year TEXT NOT NULL DEFAULT '2025-2026',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (id) VALUES (true);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "settings read auth" ON public.app_settings
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "settings admin write" ON public.app_settings
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

INSERT INTO storage.buckets (id, name, public) VALUES ('branding', 'branding', true);

CREATE POLICY "branding public read" ON storage.objects
  FOR SELECT USING (bucket_id = 'branding');

CREATE POLICY "branding admin write" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'branding' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "branding admin update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'branding' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "branding admin delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'branding' AND has_role(auth.uid(), 'admin'::app_role));
