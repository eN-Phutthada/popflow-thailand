export const GATE_COOKIE_NAME = 'popflow_gate';
export const GATE_COOKIE_MAX_AGE_SECONDS = 12 * 60 * 60; // 12 hours

const TOKEN_VERSION = 'v1';

/**
 * Validates a post-login redirect path to prevent Open Redirect attacks.
 * Only allows relative paths starting with a single `/` (rejects `//`, `\`, protocols, or `/gate`).
 */
export function sanitizeRedirectPath(raw: string | null | undefined): string {
  if (!raw) return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return '/';
  if (trimmed.startsWith('//') || trimmed.includes('\\')) return '/';
  if (/[\r\n\t\0]/.test(trimmed)) return '/';
  if (trimmed === '/gate' || trimmed.startsWith('/gate?') || trimmed.startsWith('/gate/')) {
    return '/';
  }
  return trimmed;
}

/**
 * Constant-time string comparison to avoid timing side-channels when verifying
 * passcodes or HMAC signatures.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const bufA = encoder.encode(a);
  const bufB = encoder.encode(b);
  const maxLen = Math.max(bufA.length, bufB.length);
  let diff = bufA.length ^ bufB.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (bufA[i] ?? 0) ^ (bufB[i] ?? 0);
  }
  return diff === 0;
}

async function computeHmacHex(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Signs a short-lived gate session cookie token using Web Crypto HMAC-SHA256.
 * Format: `v1.<expUnixSeconds>.<hmacHex>`
 */
export async function signGateToken(
  secret: string,
  nowMs = Date.now(),
  ttlSeconds = GATE_COOKIE_MAX_AGE_SECONDS,
): Promise<string> {
  const exp = Math.floor(nowMs / 1000) + ttlSeconds;
  const payload = `${TOKEN_VERSION}.${exp}`;
  const sig = await computeHmacHex(secret, payload);
  return `${payload}.${sig}`;
}

/**
 * Verifies a signed gate cookie token against the configured secret and current time.
 */
export async function verifyGateToken(
  token: string | null | undefined,
  secret: string,
  nowMs = Date.now(),
): Promise<boolean> {
  if (!token || !secret) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [version, expStr, providedSig] = parts;
  if (version !== TOKEN_VERSION || !/^\d+$/.test(expStr) || !/^[0-9a-f]{64}$/.test(providedSig)) {
    return false;
  }
  const exp = Number(expStr);
  if (!Number.isSafeInteger(exp) || exp <= Math.floor(nowMs / 1000)) {
    return false;
  }
  const expectedSig = await computeHmacHex(secret, `${version}.${expStr}`);
  return constantTimeEqual(providedSig, expectedSig);
}
