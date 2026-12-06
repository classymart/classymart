import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { redirect } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';

/**
 * Server-side admin authorization. Supabase-only (no CMS dependency).
 *
 * Always validates the session with supabase.auth.getUser() (which verifies
 * the JWT with the Supabase Auth server) and then checks profiles.role.
 * Cookie presence alone is never trusted.
 */

type AdminContext =
  | { status: 'ok'; user: User }
  | { status: 'unauthenticated' }
  | { status: 'forbidden' };

export async function getAdminContext(): Promise<AdminContext> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) return { status: 'unauthenticated' };

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profileError || profile?.role !== 'admin') return { status: 'forbidden' };

  return { status: 'ok', user };
}

/**
 * For server actions. Usage:
 *   const auth = await requireAdminAction();
 *   if (!auth.ok) return { success: false, error: auth.error };
 */
export async function requireAdminAction(): Promise<
  { ok: true; user: User } | { ok: false; error: 'Unauthorized' }
> {
  const ctx = await getAdminContext();
  if (ctx.status !== 'ok') return { ok: false, error: 'Unauthorized' };
  return { ok: true, user: ctx.user };
}

/**
 * For API routes. Usage:
 *   const auth = await requireAdminApi();
 *   if (!auth.ok) return auth.response;
 * 401 when not logged in, 403 when logged in but not admin.
 */
export async function requireAdminApi(): Promise<
  { ok: true; user: User } | { ok: false; response: NextResponse }
> {
  const ctx = await getAdminContext();
  if (ctx.status === 'unauthenticated') {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }),
    };
  }
  if (ctx.status === 'forbidden') {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
    };
  }
  return { ok: true, user: ctx.user };
}

/**
 * For server components / pages. Redirects non-admins.
 */
export async function requireAdminPage(): Promise<User> {
  const ctx = await getAdminContext();
  if (ctx.status === 'unauthenticated') redirect('/admin/login');
  if (ctx.status === 'forbidden') redirect('/');
  return (ctx as { status: 'ok'; user: User }).user;
}
