import { Client } from 'pg'
import { requireDatabaseUrl } from './env-loader'

async function setupStorage() {
  console.log('--- SETTING UP SUPABASE STORAGE BUCKETS ---')
  const client = new Client(requireDatabaseUrl())
  await client.connect()

  const buckets = [
    { id: 'item-photos', name: 'item-photos', public: true },
    { id: 'nrc-photos', name: 'nrc-photos', public: false },
    { id: 'inspection-photos', name: 'inspection-photos', public: true },
  ]

  for (const b of buckets) {
    await client.query(
      `INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
       VALUES ($1, $2, $3, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
       ON CONFLICT (id) DO UPDATE SET
         public = EXCLUDED.public,
         file_size_limit = EXCLUDED.file_size_limit,
         allowed_mime_types = EXCLUDED.allowed_mime_types`,
      [b.id, b.name, b.public]
    )
    console.log(`Bucket '${b.id}' configured (public: ${b.public}).`)
  }

  // Storage RLS Policies on storage.objects
  console.log('\n--- CONFIGURING STORAGE RLS POLICIES ---')
  const policiesSql = `
    -- Enable RLS on storage.objects if not already
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

    -- 1. Public read for public buckets
    DROP POLICY IF EXISTS "Public bucket objects are viewable by everyone" ON storage.objects;
    CREATE POLICY "Public bucket objects are viewable by everyone"
    ON storage.objects FOR SELECT
    USING (bucket_id IN ('item-photos', 'inspection-photos'));

    -- 2. Anonymous shop counter uploads allowed ONLY to public photo buckets
    --    (nrc-photos stays restricted to authenticated access for PII protection)
    DROP POLICY IF EXISTS "Anon shop devices can upload item and inspection photos" ON storage.objects;
    CREATE POLICY "Anon shop devices can upload item and inspection photos"
    ON storage.objects FOR INSERT
    TO anon
    WITH CHECK (bucket_id IN ('item-photos', 'inspection-photos'));

    -- 3. Authenticated read for nrc-photos
    DROP POLICY IF EXISTS "Authenticated users can view nrc-photos" ON storage.objects;
    CREATE POLICY "Authenticated users can view nrc-photos"
    ON storage.objects FOR SELECT
    TO authenticated
    USING (bucket_id = 'nrc-photos');

    -- 3. Authenticated upload to all buckets
    DROP POLICY IF EXISTS "Authenticated users can upload objects" ON storage.objects;
    CREATE POLICY "Authenticated users can upload objects"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (bucket_id IN ('item-photos', 'nrc-photos', 'inspection-photos'));

    -- 4. Authenticated update to all buckets
    DROP POLICY IF EXISTS "Authenticated users can update their objects" ON storage.objects;
    CREATE POLICY "Authenticated users can update their objects"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (bucket_id IN ('item-photos', 'nrc-photos', 'inspection-photos'));

    -- 5. Authenticated delete for all buckets
    DROP POLICY IF EXISTS "Authenticated users can delete objects" ON storage.objects;
    CREATE POLICY "Authenticated users can delete objects"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (bucket_id IN ('item-photos', 'nrc-photos', 'inspection-photos'));
  `

  await client.query(policiesSql)
  console.log('Storage RLS policies applied successfully.')

  const res = await client.query('SELECT id, name, public FROM storage.buckets')
  console.log('\nActive storage buckets:', res.rows)

  const polRes = await client.query(
    "SELECT policyname, cmd, roles FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'"
  )
  console.log('\nActive storage policies on storage.objects:')
  polRes.rows.forEach((p) => {
    console.log(`- ${p.policyname} (${p.cmd}, roles: ${p.roles})`)
  })

  await client.end()
}

setupStorage().catch(console.error)
