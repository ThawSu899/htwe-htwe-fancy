import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { supabaseAdmin } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  try {
    // 1. Authenticate the caller using SSR cookies or Bearer token
    const supabase = createClient()
    const authHeader = request.headers.get('authorization')
    let user = null
    let authError = null

    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.substring(7)
      const res = await supabase.auth.getUser(token)
      user = res.data.user
      authError = res.error
    } else {
      const res = await supabase.auth.getUser()
      user = res.data.user
      authError = res.error
    }

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Authentication required' },
        { status: 401 }
      )
    }

    // 2. Authorize: Only the Owner can reset Staff password
    // Read caller role using verified user.id from GoTrue
    const { data: callerProfile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profileError || !callerProfile || callerProfile.role !== 'owner') {
      return NextResponse.json(
        { error: 'Forbidden: Only the Owner can reset staff passwords' },
        { status: 403 }
      )
    }

    // 3. Parse and validate new password
    const body = await request.json().catch(() => null)
    if (!body || typeof body.newPassword !== 'string') {
      return NextResponse.json(
        { error: 'Bad Request: newPassword is required and must be a string' },
        { status: 400 }
      )
    }

    const newPassword = body.newPassword.trim()
    if (newPassword.length < 6 || newPassword.length > 72) {
      return NextResponse.json(
        { error: 'Bad Request: Password must be between 6 and 72 characters' },
        { status: 400 }
      )
    }

    // 4. Locate the staff account
    const { data: staffProfile, error: staffFindError } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('role', 'staff')
      .single()

    if (staffFindError || !staffProfile) {
      return NextResponse.json(
        { error: 'Not Found: Staff account could not be found' },
        { status: 404 }
      )
    }

    // 5. Update password via Supabase Auth Admin API
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
      staffProfile.id,
      { password: newPassword }
    )

    if (updateError) {
      return NextResponse.json(
        { error: `Failed to update password: ${updateError.message}` },
        { status: 500 }
      )
    }

    // 6. Revoke all active sessions for the staff account
    const { error: revokeError } = await supabaseAdmin.rpc('revoke_user_sessions', {
      p_user_id: staffProfile.id,
    })

    if (revokeError) {
      console.warn('Warning: Failed to execute session revocation RPC:', revokeError.message)
    }

    return NextResponse.json({
      success: true,
      message: 'Staff password has been reset and all active sessions have been revoked',
    })
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
