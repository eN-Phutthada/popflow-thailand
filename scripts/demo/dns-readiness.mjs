/**
 * DoH-first DNS readiness and end-to-end health verification helpers
 * for PopFlow Thailand Cloudflare Quick Tunnels.
 *
 * Uses DNS-over-HTTPS (1.1.1.1 + dns.google fallback) before touching OS DNS
 * so Windows does not cache an early NXDOMAIN response.
 */

export const DNS_RECORD_TYPE_A = 1;
export const DNS_RECORD_TYPE_CNAME = 5;

export const DEFAULT_DOH_PROVIDERS = [
  {
    name: '1.1.1.1',
    buildUrl: (hostname) =>
      `https://1.1.1.1/dns-query?name=${encodeURIComponent(hostname)}&type=A`,
  },
  {
    name: 'dns.google',
    buildUrl: (hostname) =>
      `https://dns.google/resolve?name=${encodeURIComponent(hostname)}&type=A`,
  },
];

/**
 * Returns true if a DoH `application/dns-json` payload indicates NOERROR (Status 0)
 * with at least one A (type 1) or CNAME (type 5) answer record.
 */
export function isDnsJsonResolved(data) {
  if (!data || data.Status !== 0 || !Array.isArray(data.Answer)) {
    return false;
  }
  return data.Answer.some(
    (ans) =>
      ans &&
      (ans.type === DNS_RECORD_TYPE_A || ans.type === DNS_RECORD_TYPE_CNAME) &&
      typeof ans.data === 'string' &&
      ans.data.trim().length > 0,
  );
}

/**
 * Formats an error (including Node fetch `cause`) into a concise diagnostic string.
 */
export function formatErrorDetail(err) {
  if (!err) return 'Unknown error';
  const cause = err.cause;
  const code = cause?.code || err.code;
  const message = cause?.message || err.message || String(err);
  return code && !message.includes(code) ? `${code}: ${message}` : message;
}

/**
 * Detects whether a fetch error was caused by local OS DNS resolution failure
 * (e.g. Windows still holding a negative NXDOMAIN cache).
 */
export function isLocalDnsNotFoundError(err) {
  if (!err) return false;
  const code = String(err.cause?.code || err.code || '');
  const message = String(err.cause?.message || err.message || '');
  return (
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    /\bENOTFOUND\b|\bEAI_AGAIN\b|getaddrinfo/i.test(message)
  );
}

/**
 * Queries DoH providers in order (1.1.1.1 -> dns.google) until one resolves
 * the hostname or all providers have been tried.
 */
export async function queryDohOnce(
  hostname,
  {
    fetchImpl = fetch,
    providers = DEFAULT_DOH_PROVIDERS,
    perRequestTimeoutMs = 4000,
    fallbackOnNxdomain = true,
  } = {},
) {
  let lastStatus = null;
  let lastError = null;
  const providerErrors = [];

  for (const provider of providers) {
    try {
      const res = await fetchImpl(provider.buildUrl(hostname), {
        headers: { accept: 'application/dns-json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(perRequestTimeoutMs),
      });
      if (!res.ok) {
        const errMsg = `${provider.name}: HTTP ${res.status}`;
        providerErrors.push(errMsg);
        lastError = errMsg;
        continue;
      }
      const data = await res.json();
      if (isDnsJsonResolved(data)) {
        return {
          resolved: true,
          provider: provider.name,
          answers: data.Answer,
          lastStatus: 0,
          lastError: null,
          providerErrors,
        };
      }
      if (typeof data?.Status === 'number') {
        lastStatus = data.Status;
        // Avoid poisoning secondary DoH resolvers with early NXDOMAIN negative cache
        // while still falling back immediately on network/timeout/HTTP errors.
        if (data.Status === 3 && !fallbackOnNxdomain) {
          break;
        }
      }
    } catch (err) {
      const errMsg = `${provider.name}: ${formatErrorDetail(err)}`;
      providerErrors.push(errMsg);
      lastError = errMsg;
    }
  }

  return {
    resolved: false,
    provider: null,
    answers: [],
    lastStatus,
    lastError,
    providerErrors,
  };
}

/**
 * Polls DoH providers until the Quick Tunnel hostname resolves or timeout expires.
 * Uses a 15s initial grace period and staggers secondary DoH fallback on NXDOMAIN
 * until 25s elapsed so both public recursive resolvers are not poisoned simultaneously.
 */
export async function waitForQuickTunnelDnsReady(
  hostname,
  {
    initialGraceMs = 15_000,
    secondaryFallbackDelayMs = 25_000,
    timeoutMs = 60_000,
    pollIntervalMs = 3000,
    perRequestTimeoutMs = 4000,
    isAborted = () => false,
    onProgress = () => {},
    fetchImpl = fetch,
    providers = DEFAULT_DOH_PROVIDERS,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  } = {},
) {
  const startedAt = Date.now();
  if (initialGraceMs > 0) {
    await sleep(initialGraceMs);
  }
  const deadline = Date.now() + timeoutMs;
  let attempt = 0;
  let lastStatus = null;
  let lastError = null;

  while (Date.now() < deadline && !isAborted()) {
    attempt += 1;
    const elapsedBeforeQuery = Date.now() - startedAt;
    const result = await queryDohOnce(hostname, {
      fetchImpl,
      providers,
      perRequestTimeoutMs,
      fallbackOnNxdomain: elapsedBeforeQuery >= secondaryFallbackDelayMs,
    });
    if (result.resolved) {
      return {
        ready: true,
        provider: result.provider,
        attempts: attempt,
        elapsedMs: Date.now() - startedAt,
        lastStatus: 0,
        lastError: null,
      };
    }
    lastStatus = result.lastStatus;
    lastError = result.lastError;
    onProgress({
      attempt,
      elapsedMs: Date.now() - startedAt,
      lastStatus,
      lastError,
    });
    if (Date.now() < deadline && !isAborted()) {
      await sleep(pollIntervalMs);
    }
  }

  return {
    ready: false,
    provider: null,
    attempts: attempt,
    elapsedMs: Date.now() - startedAt,
    lastStatus,
    lastError,
  };
}

/**
 * Verifies end-to-end reachability of `<tunnelUrl>/api/health` after DoH succeeds.
 */
export async function verifyTunnelHealth(
  tunnelUrl,
  {
    maxAttempts = 3,
    perRequestTimeoutMs = 5000,
    retryDelayMs = 1500,
    isAborted = () => false,
    fetchImpl = fetch,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  } = {},
) {
  const healthUrl = `${tunnelUrl.replace(/\/+$/, '')}/api/health`;
  let lastStatus = null;
  let lastError = null;
  let localDnsStale = false;

  for (let attempt = 1; attempt <= maxAttempts && !isAborted(); attempt += 1) {
    try {
      const res = await fetchImpl(healthUrl, {
        cache: 'no-store',
        signal: AbortSignal.timeout(perRequestTimeoutMs),
      });
      await res.body?.cancel?.();
      if (res.status === 200) {
        return {
          ok: true,
          status: 200,
          localDnsStale: false,
          error: null,
        };
      }
      lastStatus = res.status;
      lastError = `HTTP ${res.status}`;
      localDnsStale = false;
    } catch (err) {
      lastError = formatErrorDetail(err);
      localDnsStale = isLocalDnsNotFoundError(err);
    }
    if (attempt < maxAttempts && !isAborted()) {
      await sleep(retryDelayMs);
    }
  }

  return {
    ok: false,
    status: lastStatus,
    localDnsStale,
    error: lastError,
  };
}
