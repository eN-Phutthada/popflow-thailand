import { type NextRequest, NextResponse } from 'next/server';
import {
  constantTimeEqual,
  GATE_COOKIE_MAX_AGE_SECONDS,
  GATE_COOKIE_NAME,
  signGateToken,
} from '../../../utils/gateAuth';
import {
  GEO_PROXY_ERROR_CACHE_CONTROL,
  resolveClientIp,
} from '../../../utils/geoProxySecurity';

const GATE_RATE_LIMIT_MAX = 10;
const GATE_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const gateRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkGateRateLimit(ip: string): { allowed: boolean; retryAfter: number } {
  const now = Date.now();
  if (gateRateBuckets.size > 500) {
    for (const [key, bucket] of gateRateBuckets.entries()) {
      if (now >= bucket.resetAt) gateRateBuckets.delete(key);
    }
  }
  const existing = gateRateBuckets.get(ip);
  if (!existing || now >= existing.resetAt) {
    gateRateBuckets.set(ip, { count: 1, resetAt: now + GATE_RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfter: 0 };
  }
  if (existing.count >= GATE_RATE_LIMIT_MAX) {
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { allowed: true, retryAfter: 0 };
}

export async function POST(req: NextRequest) {
  const accessCode = process.env.DEMO_ACCESS_CODE?.trim();
  if (!accessCode) {
    return NextResponse.json(
      { ok: true, gateEnabled: false },
      { status: 200, headers: { 'Cache-Control': GEO_PROXY_ERROR_CACHE_CONTROL } },
    );
  }

  const clientIp = resolveClientIp(req.headers, {
    trustCloudflareTunnel: process.env.TRUST_CLOUDFLARE_TUNNEL === 'true',
  });
  const rate = checkGateRateLimit(clientIp);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many attempts. Please try again later.' },
      {
        status: 429,
        headers: {
          'Cache-Control': GEO_PROXY_ERROR_CACHE_CONTROL,
          'Retry-After': String(rate.retryAfter),
        },
      },
    );
  }

  let passcode = '';
  try {
    const body = (await req.json()) as { passcode?: unknown };
    if (typeof body?.passcode === 'string') {
      passcode = body.passcode.trim();
    }
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body' },
      { status: 400, headers: { 'Cache-Control': GEO_PROXY_ERROR_CACHE_CONTROL } },
    );
  }

  if (!passcode || !constantTimeEqual(passcode, accessCode)) {
    return NextResponse.json(
      { error: 'Invalid passcode' },
      { status: 401, headers: { 'Cache-Control': GEO_PROXY_ERROR_CACHE_CONTROL } },
    );
  }

  const token = await signGateToken(accessCode);
  const res = NextResponse.json(
    { ok: true },
    { status: 200, headers: { 'Cache-Control': GEO_PROXY_ERROR_CACHE_CONTROL } },
  );
  res.cookies.set(GATE_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure:
      process.env.NODE_ENV === 'production' ||
      req.nextUrl.protocol === 'https:',
    maxAge: GATE_COOKIE_MAX_AGE_SECONDS,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json(
    { ok: true },
    { status: 200, headers: { 'Cache-Control': GEO_PROXY_ERROR_CACHE_CONTROL } },
  );
  res.cookies.set(GATE_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
