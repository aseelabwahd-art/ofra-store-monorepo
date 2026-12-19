BEGIN;
ALTER TABLE public.banners
  ADD COLUMN IF NOT EXISTS slide_mode text NOT NULL DEFAULT 'auto'
  CHECK (slide_mode IN ('auto', 'swipe'));
COMMIT;
