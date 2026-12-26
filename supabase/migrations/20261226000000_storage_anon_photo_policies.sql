-- ==============================================================================
-- Phase 2 Anonymous Shop Counter Access: Storage Bucket Policies for Photos
-- ==============================================================================
-- Enables anonymous counter devices (no login screen) to upload & view jewelry
-- catalog photos ('item-photos') and handover/return condition inspection photos
-- ('inspection-photos').
--
-- IMPORTANT SECURITY NOTE:
--   - 'nrc-photos' (customer NRC/ID scans, PII) intentionally stays restricted
--     and is NOT granted anonymous SELECT/INSERT access.
--   - Keep this app on private shop Wi-Fi, Tailscale, or Cloudflare Access.
--   - File size (10 MB) and MIME type (jpeg/png/webp) restrictions are enforced.
-- ==============================================================================

-- Ensure public buckets exist with safe limits
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('item-photos', 'item-photos', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('inspection-photos', 'inspection-photos', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('nrc-photos', 'nrc-photos', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Note: storage.objects is owned by supabase_storage_admin and already has RLS enabled by default in Supabase.
-- ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Public read for catalog & condition inspection photos only
DROP POLICY IF EXISTS "Public bucket objects are viewable by everyone" ON storage.objects;
CREATE POLICY "Public bucket objects are viewable by everyone"
ON storage.objects FOR SELECT
USING (bucket_id IN ('item-photos', 'inspection-photos'));

-- Anonymous shop counter uploads allowed ONLY to item-photos and inspection-photos
DROP POLICY IF EXISTS "Anon shop devices can upload item and inspection photos" ON storage.objects;
CREATE POLICY "Anon shop devices can upload item and inspection photos"
ON storage.objects FOR INSERT
TO anon
WITH CHECK (bucket_id IN ('item-photos', 'inspection-photos'));

-- Keep authenticated policies for future re-enabled auth / admin tools
DROP POLICY IF EXISTS "Authenticated users can view nrc-photos" ON storage.objects;
CREATE POLICY "Authenticated users can view nrc-photos"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'nrc-photos');

DROP POLICY IF EXISTS "Authenticated users can upload objects" ON storage.objects;
CREATE POLICY "Authenticated users can upload objects"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id IN ('item-photos', 'nrc-photos', 'inspection-photos'));

DROP POLICY IF EXISTS "Authenticated users can update their objects" ON storage.objects;
CREATE POLICY "Authenticated users can update their objects"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id IN ('item-photos', 'nrc-photos', 'inspection-photos'));

DROP POLICY IF EXISTS "Authenticated users can delete objects" ON storage.objects;
CREATE POLICY "Authenticated users can delete objects"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id IN ('item-photos', 'nrc-photos', 'inspection-photos'));
