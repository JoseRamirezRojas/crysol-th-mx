CREATE TYPE public.app_role AS ENUM ('admin', 'user');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own roles"
ON public.user_roles FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE TABLE public.lexicon_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_path text NOT NULL,
  original_filename text NOT NULL,
  word_count integer NOT NULL DEFAULT 0,
  byte_size integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT false,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.lexicon_versions TO authenticated;
GRANT ALL ON public.lexicon_versions TO service_role;
ALTER TABLE public.lexicon_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Signed-in users can view lexicon versions"
ON public.lexicon_versions FOR SELECT TO authenticated
USING (true);

CREATE POLICY "Admins can insert lexicon versions"
ON public.lexicon_versions FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update lexicon versions"
ON public.lexicon_versions FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete lexicon versions"
ON public.lexicon_versions FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE UNIQUE INDEX lexicon_versions_single_active
ON public.lexicon_versions (is_active) WHERE is_active;