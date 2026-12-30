#!/usr/bin/env node
/**
 * PopFlow Thailand — Cloudflare Tunnel Runner
 * Starts a Cloudflare Quick Tunnel (or Named Tunnel) pointing to the local
 * Next.js server, runs preflight health/security checks first, and cleanly
 * terminates child processes on Ctrl+C.
 *
 * Usage:
 *   yarn demo:tunnel                          # Preflight + Quick Tunnel -> http://127.0.0.1:3000
 *   yarn demo:tunnel --with-app               # Start Next.js (127.0.0.1:3000, TRUST_CLOUDFLARE_TUNNEL=true) + Tunnel
 *   yarn demo:tunnel --with-app --build       # Build production bundle, start Next.js, preflight, and open Tunnel
 *   yarn demo:tunnel --port=3001 --with-app   # Use a custom local port
 *   yarn demo:tunnel --protocol=http2         # Force HTTP/2 if UDP/QUIC 7844 is blocked
 *   yarn demo:tunnel --name=popflow-demo      # Run a configured Named Tunnel
 *   yarn demo:tunnel --with-app --build --gate --watermark  # Private demo with passcode + watermark
 *   yarn demo:tunnel --app-only --build --gate --watermark  # Start local private app only (use Pinggy/ngrok/Tailscale)
 *   yarn demo:tunnel --with-app --passcode=MY-CODE          # Explicit Access Gate passcode
 *   yarn demo:tunnel --skip-check             # Skip preflight check before opening tunnel
 */

import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  verifyTunnelHealth,
  waitForQuickTunnelDnsReady,
} from './dns-readiness.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const PREFLIGHT_SCRIPT = path.join(__dirname, 'demo-preflight.mjs');

const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`PopFlow Thailand — Cloudflare Tunnel Runner

Usage:
  yarn demo:tunnel [options]

Options:
  --port, -p <port>       Local Next.js port (default: $PORT or 3000)
  --url <url>             Target origin URL (default: http://127.0.0.1:<port>)
  --name <tunnel>         Run a Named Tunnel instead of a Quick Tunnel
  --protocol <quic|http2> Override cloudflared transport protocol (use http2 if UDP 7844 is blocked)
  --with-app              Start local Next.js server (127.0.0.1, TRUST_CLOUDFLARE_TUNNEL=true)
  --app-only              Start local Next.js server + preflight only, skip cloudflared (for Pinggy/ngrok/Tailscale)
  --build                 Run production build before starting Next.js (implies --with-app)
  --gate                  Enable Access Gate (uses $DEMO_ACCESS_CODE or generates a temporary passcode)
  --passcode <value>      Enable Access Gate with an explicit passcode (overrides --gate)
  --watermark [text]      Enable internal watermark (sets NEXT_PUBLIC_WATERMARK_TEXT; requires --build)
  --skip-check            Skip demo preflight check before starting cloudflared
  --verbose, -v           Show full cloudflared INFO logs (default: errors & critical warnings only)
  -h, --help              Show this help message

Shortcuts:
  yarn demo:tunnel:private  Equivalent to --with-app --build --gate --watermark
  yarn demo:private:local   Equivalent to --app-only --build --gate --watermark
`);
  process.exit(0);
}

const getArgValue = (names) => {
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    for (const name of names) {
      if (token.startsWith(`${name}=`)) {
        return token.slice(name.length + 1).trim();
      }
      if (token === name && i + 1 < args.length && !args[i + 1].startsWith('-')) {
        return args[i + 1].trim();
      }
    }
  }
  return null;
};

const explicitUrl = getArgValue(['--url']);
const explicitPort = getArgValue(['--port', '-p']);
const envPort = process.env.PORT?.trim() || null;

let derivedPortFromUrl = null;
if (explicitUrl) {
  try {
    const parsed = new URL(explicitUrl);
    if (parsed.port) derivedPortFromUrl = parsed.port;
  } catch {
    console.error(`Invalid --url value: "${explicitUrl}"`);
    process.exit(1);
  }
}

const portRaw = explicitPort ?? derivedPortFromUrl ?? envPort ?? '3000';
let port = Number(portRaw);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid --port value: "${portRaw}"`);
  process.exit(1);
}
const hasExplicitPort = Boolean(explicitPort || derivedPortFromUrl || envPort);

let targetUrl = (explicitUrl ?? `http://127.0.0.1:${port}`).replace(/\/+$/, '');
const tunnelName = getArgValue(['--name']);
const protocol = getArgValue(['--protocol']);
if (protocol && !['quic', 'http2', 'auto'].includes(protocol)) {
  console.error(
    `Invalid --protocol value: "${protocol}". Expected one of: auto, quic, http2.`,
  );
  process.exit(1);
}
const shouldBuild = args.includes('--build');
const appOnly = args.includes('--app-only');
const withApp = appOnly || args.includes('--with-app') || shouldBuild;
const skipCheck = args.includes('--skip-check');
const verbose = args.includes('--verbose') || args.includes('-v');

const useColor =
  Boolean(process.stdout.isTTY) && !('NO_COLOR' in process.env);
const ansi = (code, text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);
const c = {
  bold: (t) => ansi('1', t),
  dim: (t) => ansi('2', t),
  red: (t) => ansi('31', t),
  green: (t) => ansi('32', t),
  yellow: (t) => ansi('33', t),
  cyan: (t) => ansi('36', t),
  magenta: (t) => ansi('35', t),
  boldCyan: (t) => ansi('1;36', t),
  boldGreen: (t) => ansi('1;32', t),
  boldYellow: (t) => ansi('1;33', t),
  boldRed: (t) => ansi('1;31', t),
};

const PASSCODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DEFAULT_WATERMARK_TEXT = 'CONFIDENTIAL — INTERNAL DEMO';

function generateTempPasscode() {
  const bytes = crypto.randomBytes(8);
  let chars = '';
  for (let i = 0; i < 8; i += 1) {
    chars += PASSCODE_ALPHABET[bytes[i] & 31];
  }
  return `POP-${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}

const explicitPasscode = getArgValue(['--passcode']);
const hasGateFlag = args.includes('--gate');
const envPasscode = process.env.DEMO_ACCESS_CODE?.trim() || null;
const effectivePasscode =
  explicitPasscode ||
  (hasGateFlag ? envPasscode || generateTempPasscode() : envPasscode);

const hasWatermarkFlag = args.some(
  (token) => token === '--watermark' || token.startsWith('--watermark='),
);
const explicitWatermark = getArgValue(['--watermark']);
const envWatermark = process.env.NEXT_PUBLIC_WATERMARK_TEXT?.trim() || null;
const effectiveWatermark =
  explicitWatermark ||
  (hasWatermarkFlag ? envWatermark || DEFAULT_WATERMARK_TEXT : envWatermark);

const demoExtraEnv = {
  ...(effectivePasscode ? { DEMO_ACCESS_CODE: effectivePasscode } : {}),
  ...(effectiveWatermark
    ? { NEXT_PUBLIC_WATERMARK_TEXT: effectiveWatermark }
    : {}),
};

const children = new Set();
let shuttingDown = false;

function killAllChildren() {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (child.exitCode === null && !child.killed) {
      try {
        if (process.platform === 'win32' && child.pid) {
          spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
            stdio: 'ignore',
          });
        } else {
          child.kill('SIGTERM');
        }
      } catch {
        // Ignore already-exited child
      }
    }
  }
}

process.on('SIGINT', () => {
  console.log('\nStopping Cloudflare Tunnel and local demo processes...');
  killAllChildren();
  process.exit(0);
});

process.on('SIGTERM', () => {
  killAllChildren();
  process.exit(0);
});

function resolveCloudflaredBin() {
  const candidates = [];
  if (process.env.CLOUDFLARED_BIN?.trim()) {
    candidates.push(process.env.CLOUDFLARED_BIN.trim());
  }
  candidates.push('cloudflared');

  if (process.platform === 'win32') {
    const winPaths = [
      process.env['ProgramFiles(x86)'] &&
        path.join(process.env['ProgramFiles(x86)'], 'cloudflared', 'cloudflared.exe'),
      process.env.ProgramFiles &&
        path.join(process.env.ProgramFiles, 'cloudflared', 'cloudflared.exe'),
      process.env.LOCALAPPDATA &&
        path.join(
          process.env.LOCALAPPDATA,
          'Microsoft',
          'WinGet',
          'Links',
          'cloudflared.exe',
        ),
      process.env.USERPROFILE &&
        path.join(process.env.USERPROFILE, 'scoop', 'shims', 'cloudflared.exe'),
      'C:\\ProgramData\\chocolatey\\bin\\cloudflared.exe',
    ].filter((p) => Boolean(p) && fs.existsSync(p));
    candidates.push(...winPaths);
  }

  for (const bin of candidates) {
    const res = spawnSync(bin, ['--version'], {
      stdio: 'pipe',
      encoding: 'utf8',
    });
    if (!res.error && res.status === 0) {
      const versionLine = (res.stdout || res.stderr || '')
        .trim()
        .split(/\r?\n/)[0];
      console.log(`[OK] ${versionLine} (${bin})`);
      return bin;
    }
  }

  console.error(
    '[ERROR] `cloudflared` was not found in PATH or standard Windows install paths.\n' +
      'Install on Windows via:\n' +
      '  winget install --id Cloudflare.cloudflared\n' +
      'Or set CLOUDFLARED_BIN to the full path of cloudflared.exe.',
  );
  process.exit(1);
}

function runSyncOrExit(command, cmdArgs, label, extraEnv = {}, useShell = false) {
  console.log(`\n==> ${label}`);
  const res = spawnSync(command, cmdArgs, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    shell: useShell,
    env: { ...process.env, ...extraEnv },
  });
  if (res.error || res.status !== 0) {
    console.error(`\n[FAIL] ${label} exited with code ${res.status ?? 1}`);
    killAllChildren();
    process.exit(res.status ?? 1);
  }
}

async function checkPortAvailable(portToCheck, host = '127.0.0.1') {
  const bindFree = await new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => resolve(false));
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen(portToCheck, host);
  });
  if (!bindFree) return false;

  // Also probe TCP connect on 127.0.0.1 / ::1 in case a dual-stack process
  // is listening on another interface on Windows.
  for (const probeHost of ['127.0.0.1', '::1']) {
    const inUse = await new Promise((resolve) => {
      const sock = net.createConnection({ port: portToCheck, host: probeHost });
      sock.setTimeout(400);
      sock.once('connect', () => {
        sock.destroy();
        resolve(true);
      });
      sock.once('timeout', () => {
        sock.destroy();
        resolve(false);
      });
      sock.once('error', () => {
        sock.destroy();
        resolve(false);
      });
    });
    if (inUse) return false;
  }
  return true;
}

async function waitForHealth(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/api/health`, {
        signal: AbortSignal.timeout(2000),
      });
      if (res.status === 200) {
        await res.body?.cancel();
        return;
      }
    } catch {
      // Retry until ready
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${url}/api/health`);
}

function syncStandaloneAssets() {
  const standaloneDir = path.join(ROOT_DIR, '.next', 'standalone');
  const staticSrc = path.join(ROOT_DIR, '.next', 'static');
  const staticDst = path.join(standaloneDir, '.next', 'static');
  const publicSrc = path.join(ROOT_DIR, 'public');
  const publicDst = path.join(standaloneDir, 'public');

  if (fs.existsSync(staticSrc)) {
    fs.mkdirSync(path.dirname(staticDst), { recursive: true });
    fs.cpSync(staticSrc, staticDst, { recursive: true, force: true });
  }
  if (fs.existsSync(publicSrc)) {
    fs.cpSync(publicSrc, publicDst, { recursive: true, force: true });
  }
}

function startLocalApp() {
  const standaloneServer = path.join(
    ROOT_DIR,
    '.next',
    'standalone',
    'server.js',
  );
  const useStandalone = fs.existsSync(standaloneServer);
  const nextBin = path.join(
    ROOT_DIR,
    'node_modules',
    'next',
    'dist',
    'bin',
    'next',
  );

  if (useStandalone) {
    syncStandaloneAssets();
  }

  const trustCfEnv = appOnly ? {} : { TRUST_CLOUDFLARE_TUNNEL: 'true' };
  console.log(
    `\n${c.boldCyan('==>')} Starting Next.js ${useStandalone ? 'standalone' : 'production'} server at http://127.0.0.1:${port}${appOnly ? ' (app-only mode)' : ' (TRUST_CLOUDFLARE_TUNNEL=true)'}`,
  );

  const spawnArgs = useStandalone
    ? [standaloneServer]
    : [nextBin, 'start', '-H', '127.0.0.1', '-p', String(port)];

  const appProc = spawn(process.execPath, spawnArgs, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      HOSTNAME: '127.0.0.1',
      PORT: String(port),
      ...trustCfEnv,
      ...demoExtraEnv,
    },
  });
  children.add(appProc);
  appProc.on('exit', (code) => {
    children.delete(appProc);
    if (!shuttingDown) {
      console.error(`\n[ERROR] Next.js server exited unexpectedly (code ${code ?? 1}).`);
      killAllChildren();
      process.exit(code ?? 1);
    }
  });
  return appProc;
}

function formatDohFailureReason(dnsResult) {
  if (dnsResult.lastStatus === 3) {
    return 'DoH still returned NXDOMAIN (Status 3) — Cloudflare DNS propagation timed out.';
  }
  if (typeof dnsResult.lastStatus === 'number' && dnsResult.lastStatus !== 0) {
    return `DoH returned DNS status ${dnsResult.lastStatus}.`;
  }
  if (dnsResult.lastError) {
    return `DoH request failed (${dnsResult.lastError}). Check firewall/network access to 1.1.1.1 and dns.google.`;
  }
  return 'DNS record did not appear within the timeout window.';
}

const MAX_QUICK_TUNNEL_ATTEMPTS = 2;
const QUICK_TUNNEL_DNS_TIMEOUT_MS = 45_000;

function stopChildProcess(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  try {
    if (process.platform === 'win32' && child.pid) {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
      });
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    // Ignore already-exited child
  }
}

function startCloudflared(cloudflaredBin, attempt = 1) {
  const protocolArgs = protocol ? ['--protocol', protocol] : [];
  const cfArgs = tunnelName
    ? ['tunnel', ...protocolArgs, 'run', '--url', targetUrl, tunnelName]
    : ['tunnel', ...protocolArgs, '--url', targetUrl];

  const modeLabel = tunnelName
    ? `Named Tunnel "${tunnelName}"`
    : `Quick Tunnel (trycloudflare.com, attempt ${attempt}/${MAX_QUICK_TUNNEL_ATTEMPTS})`;
  console.log(`\n${c.boldCyan('==>')} Opening Cloudflare ${c.bold(modeLabel)} -> ${c.dim(targetUrl)}`);
  if (attempt === 1) {
    console.log(c.dim('    Press Ctrl+C to stop the tunnel immediately.\n'));
  }

  const cfProc = spawn(cloudflaredBin, cfArgs, {
    cwd: ROOT_DIR,
    stdio: ['inherit', 'pipe', 'pipe'],
  });
  children.add(cfProc);

  let allocatedUrl = null;
  let allocatedHost = null;
  let tunnelRegistered = false;
  let dnsCheckStarted = false;
  let restartingForFreshDomain = false;

  const printReadyBanner = (url, dnsResult, healthResult) => {
    let statusLine;
    if (dnsResult.ready && healthResult?.ok) {
      statusLine = `  Status:      ${c.boldGreen('[READY]')} DoH resolved (${dnsResult.provider}) & /api/health returned 200 OK`;
    } else if (dnsResult.ready && healthResult?.localDnsStale) {
      statusLine =
        `  Status:      ${c.boldYellow('[READY via DoH]')} DoH resolved (${dnsResult.provider}), but local Windows DNS cache is stale (ENOTFOUND).\n` +
        c.dim('               Mobile (4G/5G) should open immediately; on this PC run `ipconfig /flushdns`.');
    } else if (dnsResult.ready) {
      statusLine =
        `  Status:      ${c.boldYellow('[WARN]')} DoH resolved (${dnsResult.provider}), but /api/health check failed (${healthResult?.error ?? 'unknown'}).\n` +
        c.dim('               Wait a few seconds and retry opening the URL.');
    } else {
      statusLine =
        `  Status:      ${c.boldYellow('[WARN]')} Tunnel registered, but DNS is not ready yet.\n` +
        `               ${c.yellow('Reason:')} ${formatDohFailureReason(dnsResult)}\n` +
        c.dim('               Try re-running with `--protocol http2` or use a Named Tunnel (`--name <tunnel>`).\n') +
        c.dim('               On Windows, you can also run `ipconfig /flushdns` or test on mobile (4G/5G).');
    }
    const gateLine = effectivePasscode
      ? `  Access Gate: ${c.boldGreen('ENABLED')} ${c.dim('(Passcode:')} ${c.boldYellow(effectivePasscode)}${c.dim(')')}\n`
      : '';
    const watermarkLine = effectiveWatermark
      ? `  Watermark:   ${c.magenta(effectiveWatermark)}\n`
      : '';
    const border = c.cyan('============================================================');
    console.log(
      `\n${border}\n` +
        `  ${c.bold('PopFlow Thailand Public Demo URL:')}\n` +
        `  ${c.boldCyan(url)}\n` +
        `  Target:      ${c.dim(targetUrl)}\n` +
        `${gateLine}` +
        `${watermarkLine}` +
        `${statusLine}\n` +
        `  ${c.dim('Press Ctrl+C to close the public tunnel immediately.')}\n` +
        `${border}\n`,
    );
  };

  const triggerDnsReadinessCheck = () => {
    if (dnsCheckStarted || !allocatedUrl || !allocatedHost) return;
    dnsCheckStarted = true;
    const url = allocatedUrl;
    const host = allocatedHost;
    console.log(
      `\n${c.yellow('[WAIT]')} Tunnel registered. Waiting 15s before DoH checks for ${c.cyan(host)} ${c.dim('(1.1.1.1 -> dns.google, up to 45s)')}...`,
    );
    void (async () => {
      try {
        const dnsResult = await waitForQuickTunnelDnsReady(host, {
          timeoutMs: QUICK_TUNNEL_DNS_TIMEOUT_MS,
          isAborted: () => shuttingDown || restartingForFreshDomain,
          onProgress: ({ attempt: pollAttempt, elapsedMs, lastStatus, lastError }) => {
            if (pollAttempt === 1 || pollAttempt % 3 === 0) {
              const secs = Math.round(elapsedMs / 1000);
              const detail =
                lastStatus === 3
                  ? 'NXDOMAIN'
                  : lastError
                    ? lastError
                    : `status=${lastStatus ?? 'pending'}`;
              console.log(`${c.yellow('[WAIT]')} Still waiting for DNS ${c.dim(`(${secs}s elapsed, ${detail})`)}...`);
            }
          },
        });
        if (shuttingDown || restartingForFreshDomain) return;

        if (
          !dnsResult.ready &&
          !tunnelName &&
          dnsResult.lastStatus === 3 &&
          attempt < MAX_QUICK_TUNNEL_ATTEMPTS
        ) {
          restartingForFreshDomain = true;
          console.log(
            `\n${c.boldYellow('[RETRY]')} ${c.cyan(host)} still returned NXDOMAIN after 45s.\n` +
              `        Restarting cloudflared to allocate a fresh Quick Tunnel domain (attempt ${attempt + 1}/${MAX_QUICK_TUNNEL_ATTEMPTS})...`,
          );
          children.delete(cfProc);
          stopChildProcess(cfProc);
          startCloudflared(cloudflaredBin, attempt + 1);
          return;
        }

        let healthResult = null;
        if (dnsResult.ready) {
          console.log(
            `${c.boldGreen('[OK]')} DoH resolved ${c.cyan(host)} via ${dnsResult.provider}. Verifying ${c.dim(`${url}/api/health`)}...`,
          );
          healthResult = await verifyTunnelHealth(url, {
            isAborted: () => shuttingDown,
          });
        }
        if (!shuttingDown) {
          printReadyBanner(url, dnsResult, healthResult);
        }
      } catch (err) {
        if (!shuttingDown && !restartingForFreshDomain) {
          console.error(
            `${c.boldRed('[WARN]')} Unexpected error during DNS readiness check: ${err instanceof Error ? err.message : String(err)}`,
          );
          printReadyBanner(
            url,
            { ready: false, lastStatus: null, lastError: err instanceof Error ? err.message : String(err) },
            null,
          );
        }
      }
    })();
  };

  const handleStream = (chunk, targetStream) => {
    const text = chunk.toString('utf8');
    if (verbose) {
      targetStream.write(text);
    } else {
      for (const line of text.split(/\r?\n/)) {
        if (/\bERR\b/i.test(line)) {
          targetStream.write(`${c.red(line)}\n`);
        } else if (
          /\bWRN\b/i.test(line) &&
          /429|rate limit|failed|timeout|error|unable to/i.test(line)
        ) {
          targetStream.write(`${c.yellow(line)}\n`);
        }
      }
    }
    if (!allocatedUrl) {
      const match = text.match(/https:\/\/([a-z0-9-]+\.trycloudflare\.com)/i);
      if (match) {
        allocatedUrl = match[0];
        allocatedHost = match[1];
        console.log(
          `\n${c.cyan('[INFO]')} Quick Tunnel URL allocated: ${c.boldCyan(allocatedUrl)}\n` +
            c.dim('       Do NOT open yet — waiting for tunnel registration & DNS propagation...'),
        );
      }
    }
    if (/Registered tunnel connection/i.test(text)) {
      tunnelRegistered = true;
    }
    if (allocatedUrl && tunnelRegistered && !dnsCheckStarted) {
      triggerDnsReadinessCheck();
    }
  };

  cfProc.stdout.on('data', (chunk) => handleStream(chunk, process.stdout));
  cfProc.stderr.on('data', (chunk) => handleStream(chunk, process.stderr));

  cfProc.on('exit', (code) => {
    children.delete(cfProc);
    if (!shuttingDown && !restartingForFreshDomain) {
      killAllChildren();
      process.exit(code ?? 0);
    }
  });
}

function printAppOnlyBanner() {
  const gateLine = effectivePasscode
    ? `  Access Gate: ${c.boldGreen('ENABLED')} ${c.dim('(Passcode:')} ${c.boldYellow(effectivePasscode)}${c.dim(')')}\n`
    : `  Access Gate: ${c.dim('DISABLED')}\n`;
  const watermarkLine = effectiveWatermark
    ? `  Watermark:   ${c.magenta(effectiveWatermark)}\n`
    : '';
  const border = c.cyan('============================================================');
  console.log(
    `\n${border}\n` +
      `  ${c.bold('PopFlow Thailand Local Demo Server Ready (--app-only)')}\n` +
      `  Local URL:   ${c.boldCyan(`http://127.0.0.1:${port}`)}\n` +
      `${gateLine}` +
      `${watermarkLine}` +
      `\n  ${c.bold('Alternative HTTPS Tunnels (run in another terminal):')}\n` +
      `  ${c.dim('Pinggy:')}        ${c.cyan(`ssh -p 443 -R0:127.0.0.1:${port} a.pinggy.io`)}\n` +
      `  ${c.dim('localhost.run:')} ${c.cyan(`ssh -R 80:127.0.0.1:${port} nokey@localhost.run`)}\n` +
      `  ${c.dim('ngrok:')}         ${c.cyan(`ngrok http ${port}`)}\n` +
      `  ${c.dim('Tailscale:')}     ${c.cyan(`tailscale funnel ${port}`)}\n` +
      `\n  ${c.dim('Press Ctrl+C to stop the local demo server.')}\n` +
      `${border}\n`,
  );
}

async function main() {
  const cloudflaredBin = appOnly ? null : resolveCloudflaredBin();

  if (withApp) {
    const portFree = await checkPortAvailable(port);
    if (!portFree) {
      if (hasExplicitPort) {
        console.error(
          `${c.boldRed('[ERROR]')} Port ${port} on 127.0.0.1 is already in use (e.g. an existing \`next dev\` or \`next start\` server).\n` +
            `Stop the process on port ${port}, or pass a free port such as \`yarn demo:tunnel --with-app --port=${port === 3000 ? 3001 : port + 1}\`,\n` +
            `or omit \`--with-app\` to attach the tunnel to the already-running server.`,
        );
        process.exit(1);
      }

      let foundPort = null;
      for (let candidate = port + 1; candidate <= port + 20; candidate += 1) {
        if (await checkPortAvailable(candidate)) {
          foundPort = candidate;
          break;
        }
      }
      if (!foundPort) {
        console.error(
          `${c.boldRed('[ERROR]')} Ports ${port}–${port + 20} are all in use. Free a port or specify \`--port=<port>\`.`,
        );
        process.exit(1);
      }
      console.log(
        `${c.yellow('[INFO]')} Port ${port} is already in use — automatically switching to free port ${c.boldCyan(String(foundPort))}.`,
      );
      port = foundPort;
      targetUrl = `http://127.0.0.1:${port}`;
    }

    if (!shouldBuild && !fs.existsSync(path.join(ROOT_DIR, '.next', 'BUILD_ID'))) {
      console.error(
        '[ERROR] Production build not found (.next/BUILD_ID is missing).\n' +
          'Re-run with `--build` (e.g. `yarn demo:tunnel --with-app --build`) to build before starting Next.js.',
      );
      process.exit(1);
    }
  } else {
    console.log(
      '[NOTE] Running without `--with-app`: ensure your already-running server has TRUST_CLOUDFLARE_TUNNEL=true\n' +
        '       so /api/geo rate limiting tracks real visitor IPs via `cf-connecting-ip`.',
    );
  }

  if (hasWatermarkFlag && !shouldBuild) {
    console.warn(
      '[WARN] `--watermark` sets NEXT_PUBLIC_WATERMARK_TEXT, which is baked into the client bundle at build time.\n' +
        '       Re-run with `--build` (e.g. `yarn demo:tunnel:private` or `--with-app --build --watermark`) to apply it.',
    );
  }

  if (shouldBuild) {
    runSyncOrExit(
      'yarn',
      ['build'],
      'Building Next.js production bundle',
      { NODE_ENV: 'production', ...demoExtraEnv },
      process.platform === 'win32',
    );
  }

  if (withApp) {
    startLocalApp();
    try {
      await waitForHealth(targetUrl);
    } catch (err) {
      console.error(
        `[FAIL] ${err instanceof Error ? err.message : String(err)}`,
      );
      killAllChildren();
      process.exit(1);
    }
  }

  if (!skipCheck) {
    runSyncOrExit(
      process.execPath,
      [PREFLIGHT_SCRIPT, `--url=${targetUrl}`],
      'Running demo preflight checks',
      demoExtraEnv,
    );
  }

  if (appOnly) {
    printAppOnlyBanner();
    return;
  }

  startCloudflared(cloudflaredBin);
}

void main();
