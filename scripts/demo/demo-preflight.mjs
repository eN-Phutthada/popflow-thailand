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
const WFS_PROBE_PATH =
  '/api/geo/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=geonext:thailand_provinces&outputFormat=application/json&propertyName=pro_code&maxFeatures=1';

async function runCheck(name, path, validate, options = {}) {
  const start = Date.now();
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers: options.headers,
      body: options.body,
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

function extractGateCookie(res) {
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter(Boolean);
  for (const header of setCookies) {
    const match = header.match(/(popflow_gate=[^;]+)/);
    if (match) return match[1];
  }
  return null;
}

async function main() {
  const accessCode = process.env.DEMO_ACCESS_CODE?.trim() || null;
  console.log(
    `PopFlow Thailand — Demo Preflight (${baseUrl})${accessCode ? ' [Access Gate: ENABLED]' : ''}`,
  );

  const results = [];

  results.push(
    await runCheck('App Health (/api/health)', '/api/health', async (res) => {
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
  );

  let authHeaders = {};

  if (accessCode) {
    results.push(
      await runCheck(
        'Access Gate Block (/api/geo without cookie)',
        WFS_PROBE_PATH,
        async (res) => {
          if (res.status !== 401) {
            throw new Error(
              `Expected HTTP 401 (blocked by proxy.ts), got ${res.status}`,
            );
          }
          return 'blocked=401';
        },
      ),
    );

    let gateCookie = null;
    results.push(
      await runCheck(
        'Access Gate Login (POST /api/auth/gate)',
        '/api/auth/gate',
        async (res) => {
          if (res.status !== 200) {
            throw new Error(`Expected HTTP 200, got ${res.status}`);
          }
          gateCookie = extractGateCookie(res);
          if (!gateCookie) {
            throw new Error('Missing popflow_gate Set-Cookie header');
          }
          return 'cookie=popflow_gate issued';
        },
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ passcode: accessCode }),
        },
      ),
    );

    if (gateCookie) {
      authHeaders = { cookie: gateCookie };
    }
  }

  const protectedChecks = await Promise.all([
    runCheck(
      'GeoServer Proxy (/api/geo WFS)',
      WFS_PROBE_PATH,
      async (res) => {
        if (res.status !== 200) {
          throw new Error(`Expected HTTP 200, got ${res.status}`);
        }
        const xCache = res.headers.get('x-cache-status') ?? 'N/A';
        const cacheControl = res.headers.get('cache-control') ?? 'N/A';
        return `x-cache=${xCache}, cache-control=${cacheControl}`;
      },
      { headers: authHeaders },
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
      { headers: authHeaders },
    ),
  ]);

  results.push(...protectedChecks);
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
