-- Lock write access to authenticated admins.
--
-- Before this migration the admin panel never issued a JWT: it called
-- verify_admin_credentials() and set a boolean in localStorage, so every
-- request ran as `anon`. The only way the panel could function was for the
-- artworks table and the artwork_images bucket to grant writes to everyone.
-- Since the anon key ships in the client bundle, that meant any visitor could
-- insert, overwrite or delete every artwork row and every stored image.
--
-- Admin identity now lives in public.admin_users, keyed by auth.users.id and
-- checked via public.is_admin(). Public read access is unchanged, so the
-- website and the public storage URLs keep working exactly as before.

-- ---------------------------------------------------------------- artworks

drop policy if exists "Anyone can create artworks" on public.artworks;
drop policy if exists "Anyone can update artworks" on public.artworks;
drop policy if exists "Anyone can delete artworks" on public.artworks;

-- Duplicate of "Public can view artworks", which is kept below.
drop policy if exists "Anyone can view artworks" on public.artworks;

-- EXISTS (SELECT 1 FROM admin_credentials WHERE true) was not an
-- authorization check in any meaningful sense.
drop policy if exists "Admin can manage artworks" on public.artworks;

create policy "Admins can insert artworks"
  on public.artworks for insert to authenticated
  with check (public.is_admin());

create policy "Admins can update artworks"
  on public.artworks for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins can delete artworks"
  on public.artworks for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------- storage.objects

drop policy if exists "Anyone can upload to artwork_images" on storage.objects;
drop policy if exists "Anyone can update artwork_images" on storage.objects;
drop policy if exists "Anyone can delete artwork_images" on storage.objects;

-- These never granted anything the permissive "Anyone can ..." policies did
-- not already grant, since RLS policies are OR'd together.
drop policy if exists "Authenticated Users can upload" on storage.objects;
drop policy if exists "Authenticated Users can update own files" on storage.objects;
drop policy if exists "Authenticated Users can delete own files" on storage.objects;

create policy "Admins can upload artwork_images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'artwork_images' and public.is_admin());

create policy "Admins can update artwork_images"
  on storage.objects for update to authenticated
  using (bucket_id = 'artwork_images' and public.is_admin())
  with check (bucket_id = 'artwork_images' and public.is_admin());

create policy "Admins can delete artwork_images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'artwork_images' and public.is_admin());

-- ---------------------------------------------------------------- visitors

-- Per-visit rows carry country, city, browser and path. These are only ever
-- rendered in the admin panel, so anon had no reason to read them.
drop policy if exists "Anyone can view all visitor data" on public.visitors;

create policy "Admins can view visitor data"
  on public.visitors for select to authenticated
  using (public.is_admin());

-- "Anyone can insert visitors" is deliberately kept: trackVisit() runs for
-- every anonymous page view.

-- ------------------------------------------------- retire password check

-- SECURITY DEFINER, EXECUTE granted to anon, and comparing the supplied
-- password to the stored value with plain equality: an unauthenticated,
-- unthrottled oracle against a plaintext password.
drop function if exists public.verify_admin_credentials(text, text);
drop table if exists public.admin_credentials;
