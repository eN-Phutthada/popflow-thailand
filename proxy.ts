import { type NextRequest, NextResponse } from 'next/server';
import {
  GATE_COOKIE_NAME,
  sanitizeRedirectPath,
  verifyGateToken,
} from './app/utils/gateAuth';

const BYPASS_EXACT = new Set([
  '/gate',
  '/api/auth/gate',
  '/api/health',
  '/favicon.ico',
  '/robots.txt',
  '/icon.svg',
]);

function isBypassPath(pathname: string): boolean {
  if (BYPASS_EXACT.has(pathname)) return true;
  if (pathname.startsWith('/_next/')) return true;
  return false;
}

export async function proxy(request: NextRequest) {
  const accessCode = process.env.DEMO_ACCESS_CODE?.trim();
  if (!accessCode) {
    return NextResponse.next();
  }

  const { pathname, search } = request.nextUrl;
  if (isBypassPath(pathname)) {
    return NextResponse.next();
  }

  const token = request.cookies.get(GATE_COOKIE_NAME)?.value;
  if (await verifyGateToken(token, accessCode)) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/api/')) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      {
        status: 401,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }

  const nextPath = sanitizeRedirectPath(`${pathname}${search}`);
  const gateUrl = request.nextUrl.clone();
  gateUrl.pathname = '/gate';
  gateUrl.search = nextPath === '/' ? '' : `?next=${encodeURIComponent(nextPath)}`;
  return NextResponse.redirect(gateUrl);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|robots\\.txt|icon\\.svg).*)',
  ],
};
