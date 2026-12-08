import { createClient } from '@supabase/supabase-js'
import { requireSupabaseApiConfig } from './env-loader'

const { supabaseUrl, serviceRoleKey } = requireSupabaseApiConfig({ requireServiceRole: true })

const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
})

async function main() {
  console.log('--- VERIFYING PROVISIONED LOCAL AUTH USERS ---')
  const { data: listData, error: listError } = await supabaseAdmin.auth.admin.listUsers()
  if (listError) {
    console.error('Failed to list users:', listError)
    process.exit(1)
  }

  console.log('Registered Users in GoTrue:')
  listData.users.forEach((u) => {
    console.log(`- ID: ${u.id} | Email: ${u.email} | Confirmed: ${u.email_confirmed_at !== null}`)
  })

  console.log('\nProfiles in Database:')
  const { data: profiles, error: profError } = await supabaseAdmin.from('profiles').select('*')
  if (profError) {
    console.error('Failed to get profiles:', profError)
    process.exit(1)
  }
  console.log(JSON.stringify(profiles, null, 2))
}

main().catch((err) => {
  console.error('Fatal error:', err)
  process.exit(1)
})
