import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Auth middleware using the @supabase/ssr pattern.
 *
 * - Validates the session with supabase.auth.getUser() (verified against the
 *   Supabase Auth server; cookie presence alone is never trusted).
 * - /admin/*   (except /admin/login): must be logged in AND profiles.role === 'admin'.
 * - /api/admin/*: same, but answers 401/403 JSON instead of redirecting.
 * - /account/*: must be logged in.
 *
 * Pages, actions and routes still re-check via lib/auth/requireAdmin
 * (defense in depth).
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApiAdmin = pathname.startsWith('/api/admin');

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Carry over any refreshed session cookies onto redirect/JSON responses.
  const withCookies = (target: NextResponse) => {
    response.cookies.getAll().forEach((c) => target.cookies.set(c));
    return target;
  };
  const redirectTo = (path: string) =>
    withCookies(NextResponse.redirect(new URL(path, request.url)));
  const deny = (status: 401 | 403) =>
    withCookies(
      NextResponse.json(
        { success: false, error: status === 401 ? 'Unauthorized' : 'Forbidden' },
        { status }
      )
    );

  try {
    const isAdminArea =
      (pathname.startsWith('/admin') && pathname !== '/admin/login') || isApiAdmin;
    const isAccountArea = pathname.startsWith('/account');

    if (!isAdminArea && !isAccountArea) return response;

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      if (isApiAdmin) return deny(401);
      return redirectTo(isAdminArea ? '/admin/login' : '/');
    }

    if (isAdminArea) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      if (profile?.role !== 'admin') {
        return isApiAdmin ? deny(403) : redirectTo('/');
      }
    }

    return response;
  } catch (e) {
    // Fail closed for protected areas.
    console.error('Error in middleware:', e);
    if (isApiAdmin) return deny(401);
    return redirectTo(pathname.startsWith('/admin') ? '/admin/login' : '/');
  }
}

export const config = {
  matcher: ['/admin/:path*', '/account/:path*', '/api/admin/:path*'],
};
