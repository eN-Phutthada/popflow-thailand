import { describe, expect, it, vi } from 'vitest';
import {
  isDnsJsonResolved,
  isLocalDnsNotFoundError,
  queryDohOnce,
  verifyTunnelHealth,
} from '../../scripts/demo/dns-readiness.mjs';

describe('demo-tunnel DNS readiness helpers', () => {
  it('parses dns-json for A (type 1), CNAME (type 5), and NXDOMAIN (Status 3)', () => {
    expect(
      isDnsJsonResolved({
        Status: 0,
        Answer: [{ name: 'demo.trycloudflare.com', type: 1, data: '104.16.1.1' }],
      }),
    ).toBe(true);

    expect(
      isDnsJsonResolved({
        Status: 0,
        Answer: [{ name: 'demo.trycloudflare.com', type: 5, data: 'edge.cfargotunnel.com.' }],
      }),
    ).toBe(true);

    expect(
      isDnsJsonResolved({
        Status: 3,
        Answer: [],
      }),
    ).toBe(false);

    expect(
      isDnsJsonResolved({
        Status: 0,
        Answer: [{ name: 'demo.trycloudflare.com', type: 16, data: 'v=spf1' }],
      }),
    ).toBe(false);
  });

  it('falls back to dns.google when 1.1.1.1 times out or fails', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('The operation was aborted due to timeout'))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          Status: 0,
          Answer: [{ name: 'demo.trycloudflare.com', type: 1, data: '104.16.1.2' }],
        }),
      });

    const result = await queryDohOnce('demo.trycloudflare.com', {
      fetchImpl: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toContain('1.1.1.1/dns-query');
    expect(fetchMock.mock.calls[1][0]).toContain('dns.google/resolve');
    expect(result.resolved).toBe(true);
    expect(result.provider).toBe('dns.google');
  });

  it('surfaces NXDOMAIN status and provider errors without swallowing them', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ Status: 3 }),
      })
      .mockRejectedValueOnce(new Error('ECONNREFUSED'));

    const result = await queryDohOnce('missing.trycloudflare.com', {
      fetchImpl: fetchMock,
    });

    expect(result.resolved).toBe(false);
    expect(result.lastStatus).toBe(3);
    expect(result.lastError).toContain('dns.google');
  });

  it('does not touch secondary DoH provider on NXDOMAIN when fallbackOnNxdomain is false', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ Status: 3 }),
    });

    const result = await queryDohOnce('early.trycloudflare.com', {
      fetchImpl: fetchMock,
      fallbackOnNxdomain: false,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('1.1.1.1/dns-query');
    expect(result.resolved).toBe(false);
    expect(result.lastStatus).toBe(3);
  });

  it('detects local Windows OS DNS stale cache (ENOTFOUND) during /api/health verification', async () => {
    const err = new TypeError('fetch failed');
    (err as TypeError & { cause?: { code?: string; message?: string } }).cause = {
      code: 'ENOTFOUND',
      message: 'getaddrinfo ENOTFOUND demo.trycloudflare.com',
    };
    expect(isLocalDnsNotFoundError(err)).toBe(true);

    const fetchMock = vi.fn().mockRejectedValue(err);
    const health = await verifyTunnelHealth('https://demo.trycloudflare.com', {
      maxAttempts: 2,
      retryDelayMs: 0,
      fetchImpl: fetchMock,
      sleep: async () => {},
    });

    expect(health.ok).toBe(false);
    expect(health.localDnsStale).toBe(true);
    expect(health.error).toContain('ENOTFOUND');
  });

  it('returns ok=true when /api/health responds with 200', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      body: { cancel: vi.fn() },
    });
    const health = await verifyTunnelHealth('https://demo.trycloudflare.com', {
      maxAttempts: 2,
      fetchImpl: fetchMock,
    });
    expect(health.ok).toBe(true);
    expect(health.status).toBe(200);
  });
});
