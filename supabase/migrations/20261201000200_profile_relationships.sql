-- Point seller/buyer/freelancer foreign keys at public.profiles.
--
-- The app embeds the related profile through PostgREST, for example
--   services?select=*,profiles!services_seller_id_fkey(...)
-- but these constraints referenced auth.users, so PostgREST could not
-- resolve the relationship (PGRST200) and the services list, service page,
-- projects list and project page all failed to load.
--
-- profiles.id itself references auth.users ON DELETE CASCADE, so deleting a
-- user still cascades through the profile to these rows. Constraint names
-- are kept so the existing embed hints keep working.

ALTER TABLE public.services DROP CONSTRAINT IF EXISTS services_seller_id_fkey;
ALTER TABLE public.services
  ADD CONSTRAINT services_seller_id_fkey
  FOREIGN KEY (seller_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_buyer_id_fkey;
ALTER TABLE public.projects
  ADD CONSTRAINT projects_buyer_id_fkey
  FOREIGN KEY (buyer_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE public.proposals DROP CONSTRAINT IF EXISTS proposals_freelancer_id_fkey;
ALTER TABLE public.proposals
  ADD CONSTRAINT proposals_freelancer_id_fkey
  FOREIGN KEY (freelancer_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

NOTIFY pgrst, 'reload schema';
