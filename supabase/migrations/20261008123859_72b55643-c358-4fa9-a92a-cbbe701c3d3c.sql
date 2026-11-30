ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone text;

CREATE TABLE public.whatsapp_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE,
  to_phone text NOT NULL,
  purpose text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  provider_sid text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.whatsapp_messages TO authenticated;
GRANT ALL ON public.whatsapp_messages TO service_role;
ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "School admins read whatsapp log"
ON public.whatsapp_messages FOR SELECT TO authenticated
USING (school_id = public.current_school_id() AND public.has_role(auth.uid(), 'admin'));
CREATE INDEX idx_whatsapp_messages_phone_time ON public.whatsapp_messages (to_phone, created_at DESC);