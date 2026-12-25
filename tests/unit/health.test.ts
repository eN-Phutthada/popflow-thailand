import { describe, expect, it } from 'vitest';
import { GET } from '../../app/api/health/route';

describe('GET /api/health', () => {
  it('returns HTTP 200 with minimal status payload and no sensitive fields', async () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');

    const body = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['status', 'timestamp']);
    expect(body.status).toBe('ok');
    expect(typeof body.timestamp).toBe('string');
    expect(Number.isNaN(Date.parse(String(body.timestamp)))).toBe(false);
  });
});
