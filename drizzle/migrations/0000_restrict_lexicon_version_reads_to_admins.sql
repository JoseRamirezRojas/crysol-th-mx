ALTER POLICY "Signed-in users can view lexicon versions"
ON public.lexicon_versions
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'admin'::public.app_role
  )
);
ALTER POLICY "Signed-in users can view lexicon versions"
ON public.lexicon_versions
RENAME TO "Admins can view lexicon versions";