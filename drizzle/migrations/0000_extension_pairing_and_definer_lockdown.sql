-- 1. Lock down SECURITY DEFINER functions: they are trigger-only, no API caller should execute them
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;

-- 2. Short-lived, single-use pairing codes for the browser extension hand-off
CREATE TABLE IF NOT EXISTS public.extension_pairings (
  code text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  access_token text NOT NULL,
  refresh_token text NOT NULL,
  email text,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- no grants to anon/authenticated: only server-side service role may touch this table
GRANT ALL ON public.extension_pairings TO service_role;

ALTER TABLE public.extension_pairings ENABLE ROW LEVEL SECURITY;
