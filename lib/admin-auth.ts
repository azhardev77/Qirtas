import 'server-only';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export type AdminAuthResult =
  | { ok: true; userId: string; email: string | null }
  | {
      ok: false;
      status: 401 | 403;
      error: 'unauthorized' | 'mfa_required' | 'forbidden';
    };

export async function requireAdminAal2(): Promise<AdminAuthResult> {
  const supabase = await createServerSupabaseClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, status: 401, error: 'unauthorized' };
  }

  const { data: aalData, error: aalError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (aalError || aalData?.currentLevel !== 'aal2') {
    return { ok: false, status: 403, error: 'mfa_required' };
  }

  // Relies on Postgres RLS policy `admin_users_self_read_aal2` for defense in depth.
  const { data: adminRow, error: adminError } = await supabase
    .from('admin_users')
    .select('user_id, role')
    .eq('user_id', user.id)
    .eq('role', 'admin')
    .maybeSingle();

  if (adminError || !adminRow) {
    return { ok: false, status: 403, error: 'forbidden' };
  }

  return { ok: true, userId: user.id, email: user.email ?? null };
}

export async function requireAdminAal2Page(): Promise<{
  userId: string;
  email: string | null;
}> {
  const result = await requireAdminAal2();
  if (!result.ok) {
    redirect('/admin/login');
  }
  return { userId: result.userId, email: result.email };
}
