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
 *   yarn demo:tunnel --with-app --passcode=MY-CODE          # Explicit Access Gate passcode
 *   yarn demo:tunnel --skip-check             # Skip preflight check before opening tunnel
 */

import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
  --build                 Run production build before starting Next.js (implies --with-app)
  --gate                  Enable Access Gate (uses $DEMO_ACCESS_CODE or generates a temporary passcode)
  --passcode <value>      Enable Access Gate with an explicit passcode (overrides --gate)
  --watermark [text]      Enable internal watermark (sets NEXT_PUBLIC_WATERMARK_TEXT; requires --build)
  --skip-check            Skip demo preflight check before starting cloudflared
  -h, --help              Show this help message

Shortcut:
  yarn demo:tunnel:private  Equivalent to --with-app --build --gate --watermark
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
const port = Number(portRaw);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid --port value: "${portRaw}"`);
  process.exit(1);
}

const targetUrl = (explicitUrl ?? `http://127.0.0.1:${port}`).replace(/\/+$/, '');
const tunnelName = getArgValue(['--name']);
const protocol = getArgValue(['--protocol']);
if (protocol && !['quic', 'http2', 'auto'].includes(protocol)) {
  console.error(
    `Invalid --protocol value: "${protocol}". Expected one of: auto, quic, http2.`,
  );
  process.exit(1);
}
const shouldBuild = args.includes('--build');
const withApp = args.includes('--with-app') || shouldBuild;
const skipCheck = args.includes('--skip-check');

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

function checkPortAvailable(portToCheck, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', (err) => {
      resolve(err && err.code === 'EADDRINUSE' ? false : false);
    });
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen(portToCheck, host);
  });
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

function startLocalApp() {
  const nextBin = path.join(ROOT_DIR, 'node_modules', 'next', 'dist', 'bin', 'next');
  console.log(
    `\n==> Starting Next.js production server at http://127.0.0.1:${port} (TRUST_CLOUDFLARE_TUNNEL=true)`,
  );
  const appProc = spawn(
    process.execPath,
    [nextBin, 'start', '-H', '127.0.0.1', '-p', String(port)],
    {
      cwd: ROOT_DIR,
      stdio: 'inherit',
      env: {
        ...process.env,
        NODE_ENV: 'production',
        TRUST_CLOUDFLARE_TUNNEL: 'true',
        ...demoExtraEnv,
      },
    },
  );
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

async function waitForQuickTunnelDnsReady(hostname, timeoutMs = 45_000) {
  // Initial grace period after tunnel registration so we don't trigger early
  // negative DNS caching (NXDOMAIN) on Cloudflare's recursive resolver.
  await new Promise((r) => setTimeout(r, 5000));
  const deadline = Date.now() + timeoutMs;
  const dohUrl = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=A`;

  while (Date.now() < deadline && !shuttingDown) {
    try {
      const res = await fetch(dohUrl, {
        headers: { accept: 'application/dns-json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const data = await res.json();
        if (
          data &&
          data.Status === 0 &&
          Array.isArray(data.Answer) &&
          data.Answer.length > 0
        ) {
          return true;
        }
      }
    } catch {
      // Retry until DNS record propagates
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
  return false;
}

function startCloudflared(cloudflaredBin) {
  const protocolArgs = protocol ? ['--protocol', protocol] : [];
  const cfArgs = tunnelName
    ? ['tunnel', ...protocolArgs, 'run', '--url', targetUrl, tunnelName]
    : ['tunnel', ...protocolArgs, '--url', targetUrl];

  const modeLabel = tunnelName
    ? `Named Tunnel "${tunnelName}"`
    : 'Quick Tunnel (trycloudflare.com)';
  console.log(`\n==> Opening Cloudflare ${modeLabel} -> ${targetUrl}`);
  console.log('    Press Ctrl+C to stop the tunnel immediately.\n');

  const cfProc = spawn(cloudflaredBin, cfArgs, {
    cwd: ROOT_DIR,
    stdio: ['inherit', 'pipe', 'pipe'],
  });
  children.add(cfProc);

  let allocatedUrl = null;
  let allocatedHost = null;
  let dnsCheckStarted = false;

  const printReadyBanner = (url, dnsReady) => {
    const statusLine = dnsReady
      ? '  Status: [READY] Tunnel registered & DNS resolved via Cloudflare DoH'
      : '  Status: [WARN] Tunnel registered, but DNS is still propagating.\n' +
        '          Wait ~10s and run `ipconfig /flushdns` if the browser shows NXDOMAIN.';
    const gateLine = effectivePasscode
      ? `  Access Gate: ENABLED (Passcode: ${effectivePasscode})\n`
      : '';
    const watermarkLine = effectiveWatermark
      ? `  Watermark:   ${effectiveWatermark}\n`
      : '';
    console.log(
      `\n============================================================\n` +
        `  PopFlow Thailand Public Demo URL:\n` +
        `  ${url}\n` +
        `  Target: ${targetUrl}\n` +
        `${gateLine}` +
        `${watermarkLine}` +
        `${statusLine}\n` +
        `  Press Ctrl+C to close the public tunnel immediately.\n` +
        `============================================================\n`,
    );
  };

  const triggerDnsReadinessCheck = () => {
    if (dnsCheckStarted || !allocatedUrl || !allocatedHost) return;
    dnsCheckStarted = true;
    const url = allocatedUrl;
    const host = allocatedHost;
    console.log(
      `\n[WAIT] Tunnel registered. Waiting for DNS propagation of ${host} (via Cloudflare DoH)...`,
    );
    void waitForQuickTunnelDnsReady(host).then((ready) => {
      if (!shuttingDown) {
        printReadyBanner(url, ready);
      }
    });
  };

  const handleStream = (chunk, targetStream) => {
    const text = chunk.toString('utf8');
    targetStream.write(text);
    if (!allocatedUrl) {
      const match = text.match(/https:\/\/([a-z0-9-]+\.trycloudflare\.com)/i);
      if (match) {
        allocatedUrl = match[0];
        allocatedHost = match[1];
        console.log(
          `\n[INFO] Quick Tunnel URL allocated: ${allocatedUrl}\n` +
            `       Do NOT open yet — waiting for tunnel registration & DNS propagation...`,
        );
      }
    }
    if (
      allocatedUrl &&
      !dnsCheckStarted &&
      /Registered tunnel connection/i.test(text)
    ) {
      triggerDnsReadinessCheck();
    }
  };

  cfProc.stdout.on('data', (chunk) => handleStream(chunk, process.stdout));
  cfProc.stderr.on('data', (chunk) => handleStream(chunk, process.stderr));

  cfProc.on('exit', (code) => {
    children.delete(cfProc);
    if (!shuttingDown) {
      killAllChildren();
      process.exit(code ?? 0);
    }
  });
}

async function main() {
  const cloudflaredBin = resolveCloudflaredBin();

  if (withApp) {
    const portFree = await checkPortAvailable(port);
    if (!portFree) {
      console.error(
        `[ERROR] Port ${port} on 127.0.0.1 is already in use (e.g. an existing \`next dev\` or \`next start\` server).\n` +
          `Stop the process on port ${port}, or pass a free port such as \`yarn demo:tunnel --with-app --port=${port === 3000 ? 3001 : port + 1}\`,\n` +
          `or omit \`--with-app\` to attach the tunnel to the already-running server.`,
      );
      process.exit(1);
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
    );
  }

  startCloudflared(cloudflaredBin);
}

void main();
