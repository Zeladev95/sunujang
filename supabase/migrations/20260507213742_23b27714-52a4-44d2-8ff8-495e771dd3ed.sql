ALTER TABLE public.app_settings
ADD COLUMN IF NOT EXISTS pdf_primary_color text NOT NULL DEFAULT '#3b5bdb',
ADD COLUMN IF NOT EXISTS pdf_header_text text,
ADD COLUMN IF NOT EXISTS pdf_footer_text text,
ADD COLUMN IF NOT EXISTS pdf_show_logo boolean NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS pdf_show_school_info boolean NOT NULL DEFAULT true;