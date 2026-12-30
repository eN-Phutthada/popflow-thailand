import { describe, expect, it } from 'vitest';
import {
  constantTimeEqual,
  sanitizeRedirectPath,
  signGateToken,
  verifyGateToken,
} from '../../app/utils/gateAuth';

describe('gateAuth Web Crypto HMAC & redirect sanitization', () => {
  it('signs and verifies valid tokens and rejects tampered, expired, or wrong-secret tokens', async () => {
    const secret = 'demo-secret-12345';
    const now = 1_760_000_000_000;
    const token = await signGateToken(secret, now, 3600);

    expect(await verifyGateToken(token, secret, now + 1000)).toBe(true);
    // Expired
    expect(await verifyGateToken(token, secret, now + 3601 * 1000)).toBe(false);
    // Wrong secret
    expect(await verifyGateToken(token, 'other-secret', now + 1000)).toBe(false);
    // Tampered payload
    const [ver, exp, sig] = token.split('.');
    expect(
      await verifyGateToken(`${ver}.${Number(exp) + 10}.${sig}`, secret, now),
    ).toBe(false);
    // Tampered signature
    const badSig = `${sig.slice(0, -1)}${sig.endsWith('0') ? '1' : '0'}`;
    expect(
      await verifyGateToken(`${ver}.${exp}.${badSig}`, secret, now),
    ).toBe(false);
    // Malformed / empty
    expect(await verifyGateToken('', secret, now)).toBe(false);
    expect(await verifyGateToken(null, secret, now)).toBe(false);
    expect(await verifyGateToken('not-a-token', secret, now)).toBe(false);
  });

  it('compares strings in constant time', () => {
    expect(constantTimeEqual('abc123', 'abc123')).toBe(true);
    expect(constantTimeEqual('abc123', 'abc124')).toBe(false);
    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
  });

  it('sanitizes redirect paths to prevent Open Redirect attacks', () => {
    expect(sanitizeRedirectPath('/')).toBe('/');
    expect(sanitizeRedirectPath('/?lang=en')).toBe('/?lang=en');
    expect(sanitizeRedirectPath('/map?tab=travel')).toBe('/map?tab=travel');

    // Rejected -> fallback to '/'
    expect(sanitizeRedirectPath('//evil.com')).toBe('/');
    expect(sanitizeRedirectPath('https://evil.com/phish')).toBe('/');
    expect(sanitizeRedirectPath('http://localhost:3000')).toBe('/');
    expect(sanitizeRedirectPath('/\\evil.com')).toBe('/');
    expect(sanitizeRedirectPath('/gate')).toBe('/');
    expect(sanitizeRedirectPath('/gate?next=/')).toBe('/');
    expect(sanitizeRedirectPath('')).toBe('/');
    expect(sanitizeRedirectPath(null)).toBe('/');
  });
});
