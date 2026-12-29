#!/usr/bin/env node
/**
 * PopFlow Thailand — Demo Preflight Check
 * Verifies `/api/health`, GeoServer `/api/geo` proxy availability, and proxy
 * allowlist security without printing secrets or database rows.
 *
 * Usage:
 *   yarn demo:check
 *   yarn demo:check --url=http://127.0.0.1:3000
 */

const args = process.argv.slice(2);
const urlArg = args.find((a) => a.startsWith('--url='));
const baseUrl = (
  urlArg ? urlArg.slice('--url='.length) : 'http://127.0.0.1:3000'
).replace(/\/+$/, '');

const TIMEOUT_MS = 8000;

async function runCheck(name, path, validate) {
  const start = Date.now();
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'GET',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const elapsedMs = Date.now() - start;
    const detail = await validate(res);
    // Drain body without printing payload contents
    if (!res.bodyUsed) {
      await res.body?.cancel();
    }
    return { ok: true, name, status: res.status, elapsedMs, detail };
  } catch (err) {
    const elapsedMs = Date.now() - start;
    const reason =
      err instanceof Error ? err.message : 'Unexpected network error';
    return { ok: false, name, status: 0, elapsedMs, detail: reason };
  }
}

async function main() {
  console.log(`PopFlow Thailand — Demo Preflight (${baseUrl})`);

  const checks = [
    runCheck('App Health (/api/health)', '/api/health', async (res) => {
      if (res.status !== 200) {
        throw new Error(`Expected HTTP 200, got ${res.status}`);
      }
      const cacheControl = res.headers.get('cache-control') ?? '';
      if (!cacheControl.includes('no-store')) {
        throw new Error(`Expected Cache-Control: no-store, got "${cacheControl}"`);
      }
      const body = await res.json();
      if (body?.status !== 'ok') {
        throw new Error('Unexpected health payload');
      }
      return `status=ok, cache-control=${cacheControl}`;
    }),
    runCheck(
      'GeoServer Proxy (/api/geo WFS)',
      '/api/geo/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=geonext:thailand_provinces&outputFormat=application/json&propertyName=pro_code&maxFeatures=1',
      async (res) => {
        if (res.status !== 200) {
          throw new Error(`Expected HTTP 200, got ${res.status}`);
        }
        const xCache = res.headers.get('x-cache-status') ?? 'N/A';
        const cacheControl = res.headers.get('cache-control') ?? 'N/A';
        return `x-cache=${xCache}, cache-control=${cacheControl}`;
      },
    ),
    runCheck(
      'Proxy Allowlist Guard (403 check)',
      '/api/geo/rest/workspaces',
      async (res) => {
        if (res.status !== 403) {
          throw new Error(`Expected HTTP 403, got ${res.status}`);
        }
        const cacheControl = res.headers.get('cache-control') ?? '';
        if (!cacheControl.includes('no-store')) {
          throw new Error(`Expected no-store on error, got "${cacheControl}"`);
        }
        return 'blocked=403, cache-control=no-store';
      },
    ),
  ];

  const results = await Promise.all(checks);
  let failed = 0;

  for (const r of results) {
    const tag = r.ok ? '[PASS]' : '[FAIL]';
    console.log(
      `${tag} ${r.name} | HTTP ${r.status || 'ERR'} | ${r.elapsedMs}ms | ${r.detail}`,
    );
    if (!r.ok) failed += 1;
  }

  if (failed > 0) {
    console.error(`\nPreflight failed (${failed}/${results.length} checks).`);
    process.exit(1);
  }
  console.log(`\nAll ${results.length}/${results.length} preflight checks passed.`);
}

void main();
