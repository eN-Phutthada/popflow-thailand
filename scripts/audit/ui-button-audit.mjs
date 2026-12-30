#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const argv = process.argv.slice(2);

const VALID_SECTIONS = [
  'global',
  'tab1',
  'compare',
  'tab2',
  'tab3',
  'responsive',
];

const DESKTOP_SECTIONS = ['global', 'tab1', 'compare', 'tab2', 'tab3'];

function parseArgs(args) {
  let url = 'http://localhost:3000';
  let lang = 'both';
  let allViewports = false;
  let onlyResponsive = false;
  let viewport = null;
  let sections = null;
  let parallel = false;
  let headed = false;

  for (const arg of args) {
    if (arg.startsWith('--url=')) {
      url = arg.slice('--url='.length).replace(/\/+$/, '');
    } else if (arg.startsWith('--lang=')) {
      const val = arg.slice('--lang='.length).toLowerCase();
      if (val === 'both' || val === 'th' || val === 'en') {
        lang = val;
      } else {
        throw new Error(`Invalid --lang value "${val}". Expected both|th|en.`);
      }
    } else if (arg === '--all-viewports') {
      allViewports = true;
    } else if (arg === '--only-responsive') {
      onlyResponsive = true;
    } else if (arg.startsWith('--viewport=')) {
      const val = arg.slice('--viewport='.length).toLowerCase();
      if (
        val === 'all' ||
        val === 'desktop' ||
        val === 'mobile' ||
        val === 'landscape'
      ) {
        viewport = val;
      } else {
        throw new Error(
          `Invalid --viewport value "${val}". Expected all|desktop|mobile|landscape.`,
        );
      }
    } else if (arg.startsWith('--section=')) {
      const rawList = arg
        .slice('--section='.length)
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (rawList.length === 0) {
        throw new Error(
          `Empty --section value. Expected one or more of: ${VALID_SECTIONS.join(', ')}.`,
        );
      }
      for (const item of rawList) {
        if (!VALID_SECTIONS.includes(item)) {
          throw new Error(
            `Invalid --section "${item}". Expected one or more of: ${VALID_SECTIONS.join(', ')}.`,
          );
        }
      }
      sections = [...new Set([...(sections ?? []), ...rawList])];
    } else if (arg === '--parallel') {
      parallel = true;
    } else if (arg === '--headed') {
      headed = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        [
          'Usage: node scripts/audit/ui-button-audit.mjs [options]',
          '',
          'Options:',
          '  --url=<url>                         Base URL to audit (default: http://localhost:3000)',
          '  --lang=both|th|en                   Languages to audit (default: both)',
          '  --all-viewports                     Run Desktop (1440x900) + Mobile (390x844) + Landscape (667x375)',
          '  --only-responsive                   Skip Desktop and run only 390x844 & 667x375',
          '  --viewport=all|desktop|mobile|landscape',
          '                                      Target a specific viewport set',
          '  --section=<name[,name...]>          Run specific self-contained sections:',
          '                                      global, tab1, compare, tab2, tab3, responsive',
          '  --parallel                          Run TH & EN locales concurrently (opt-in)',
          '  --headed                            Show live browser window while auditing',
        ].join('\n'),
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown option "${arg}". Run with --help to see options.`);
    }
  }

  // Resolve target viewports cleanly
  let runDesktop = true;
  let responsiveViewports = [];

  if (onlyResponsive) {
    runDesktop = false;
    responsiveViewports = [
      { key: 'mobile', width: 390, height: 844 },
      { key: 'landscape', width: 667, height: 375 },
    ];
  } else if (viewport === 'all' || allViewports) {
    runDesktop = true;
    responsiveViewports = [
      { key: 'mobile', width: 390, height: 844 },
      { key: 'landscape', width: 667, height: 375 },
    ];
  } else if (viewport === 'mobile') {
    runDesktop = false;
    responsiveViewports = [{ key: 'mobile', width: 390, height: 844 }];
  } else if (viewport === 'landscape') {
    runDesktop = false;
    responsiveViewports = [{ key: 'landscape', width: 667, height: 375 }];
  } else if (viewport === 'desktop') {
    runDesktop = true;
    responsiveViewports = [];
  }

  // Reconcile --section with viewport flags
  let activeDesktopSections = runDesktop ? [...DESKTOP_SECTIONS] : [];
  if (sections) {
    const requestedDesktop = sections.filter((s) =>
      DESKTOP_SECTIONS.includes(s),
    );
    const requestedResponsive = sections.includes('responsive');
    runDesktop = requestedDesktop.length > 0 && !onlyResponsive && viewport !== 'mobile' && viewport !== 'landscape';
    activeDesktopSections = runDesktop ? requestedDesktop : [];
    if (requestedResponsive && responsiveViewports.length === 0) {
      responsiveViewports = [
        { key: 'mobile', width: 390, height: 844 },
        { key: 'landscape', width: 667, height: 375 },
      ];
    } else if (!requestedResponsive) {
      responsiveViewports = [];
    }
  }

  return {
    url,
    lang,
    allViewports: runDesktop && responsiveViewports.length === 2,
    onlyResponsive,
    viewport: viewport ?? (allViewports ? 'all' : onlyResponsive ? 'responsive' : 'desktop'),
    sections: sections ?? [
      ...activeDesktopSections,
      ...(responsiveViewports.length > 0 ? ['responsive'] : []),
    ],
    runDesktop,
    activeDesktopSections,
    responsiveViewports,
    parallel,
    headed,
  };
}

function formatTimestampDir(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const UI_STRINGS = {
  th: {
    otherLang: 'en',
    langGroup: 'สลับภาษา',
    otherLangGroup: 'Switch language',
    aboutBtn: 'เกี่ยวกับข้อมูลและแหล่งที่มา',
    aboutDialog: 'แหล่งที่มาและคำอธิบายข้อมูล',
    aboutClose: 'ปิดหน้าต่างข้อมูล',
    basemapDark: 'มืด',
    basemapSatellite: 'ดาวเทียม',
    fitProvince: 'ซูมกลับพอดีจังหวัด',
    provChiangMai: 'เชียงใหม่',
    provLamphun: 'ลำพูน',
    provRoiEt: 'ร้อยเอ็ด',
    viewPolygon: 'รายตำบล',
    viewGrid: 'Grid 100 ม.',
    moreBtn: 'ตัวกรองเพิ่มเติม',
    moreTitle: 'ตัวกรองเพิ่มเติม',
    moreAllIncluded: 'รวมทุกกลุ่ม',
    moreFemale: 'หญิง',
    moreAge18: '18–25 ปี',
    moreOnlyAge18: 'เลือกเฉพาะ 18–25 ปี',
    moreAllBtn: 'ทั้งหมด',
    moreClose: 'ปิดตัวกรองเพิ่มเติม',
    resetBtn: 'รีเซ็ต',
    clearSearch: 'ล้างคำค้นหา',
    top10Btn: 'Top 10 อันดับ',
    top10Close: 'ปิดอันดับ Top 10',
    top10HotspotsTitle: 'Top 10 จุดพิกัดหนาแน่นสุด',
    top10DistrictsTitle: 'Top 10 ตำบลยอดสูงสุด',
    top10RoutesTitle: 'Top 10 เส้นทางหนาแน่นสุด',
    top10OutflowTab: 'ออกสุทธิ (–)',
    closeHotspot: 'ปิดรายละเอียดจุดพิกัด',
    closeDistrict: 'ปิดรายละเอียดตำบล',
    closeRoute: 'ปิดรายละเอียดเส้นทาง',
    crossSearchQuery: 'suthep',
    suthepOptionRe: /ต\.สุเทพ/,
    suthepHeading: 'ต.สุเทพ',
    sparklineTargetRe: /ก\.ย\. 68/,
    compareMonthsBtn: 'เทียบข้ามเดือน',
    compareMonthsClose: 'ปิดการเปรียบเทียบข้ามเดือน',
    compareDistrictBtn: 'เทียบกับตำบลอื่น',
    comparePickHint: 'คลิกเลือกตำบลที่ 2 บนแผนที่เพื่อเปรียบเทียบ',
    compareClose: 'ปิดโหมดเปรียบเทียบ',
    contextMenuLabel: 'เมนูคลิกขวาบนแผนที่',
    contextResetView: 'ล้างการเลือก / รีเซ็ตมุมมอง',
    tabDensityRe: /1\. จำนวนประชากร/,
    tabTravelRe: /2\. การเดินทาง/,
    mobileTabTravelRe: /2\. เดินทาง/,
    tabEntryExitRe: /3\. เข้า-ออกเขต/,
    top30: 'Top 30',
    top80: 'Top 80',
    allLabel: 'ทั้งหมด',
    tick12: 'ไปยังเวลา 12:00 น.',
    hourSelect: 'เลือกชั่วโมงข้อมูล',
    playBtn: 'เล่น Time-Lapse 24 ชั่วโมง',
    pauseBtn: 'หยุดเล่น Time-Lapse',
    speedBtn: 'สลับความเร็ว Time-Lapse',
    mobileFilterToggle: /ตัวกรอง/,
    mobileFilterClose: 'ปิดตัวกรอง',
    hourlyTrendTitle: 'แนวโน้ม 24 ชม.',
    netFlowLegend: 'สุทธิย้ายเข้า (+) / ย้ายออก (–) (คน)',
  },
  en: {
    otherLang: 'th',
    langGroup: 'Switch language',
    otherLangGroup: 'สลับภาษา',
    aboutBtn: 'About data and sources',
    aboutDialog: 'Data Sources & Dictionary',
    aboutClose: 'Close data dictionary',
    basemapDark: 'Dark',
    basemapSatellite: 'Satellite',
    fitProvince: 'Fit map to province',
    provChiangMai: 'Chiang Mai',
    provLamphun: 'Lamphun',
    provRoiEt: 'Roi Et',
    viewPolygon: 'Subdistrict',
    viewGrid: '100m Grid',
    moreBtn: 'More filters',
    moreTitle: 'More Filters',
    moreAllIncluded: 'All included',
    moreFemale: 'Female',
    moreAge18: '18–25',
    moreOnlyAge18: 'Show only 18–25',
    moreAllBtn: 'All',
    moreClose: 'Close more filters',
    resetBtn: 'Reset',
    clearSearch: 'Clear search',
    top10Btn: 'Top 10 Ranking',
    top10Close: 'Close Top 10 ranking',
    top10HotspotsTitle: 'Top 10 Densest Grid Points',
    top10DistrictsTitle: 'Top 10 Subdistricts',
    top10RoutesTitle: 'Top 10 Busiest Routes',
    top10OutflowTab: 'Net Outbound (–)',
    closeHotspot: 'Close grid point details',
    closeDistrict: 'Close subdistrict details',
    closeRoute: 'Close route details',
    crossSearchQuery: 'ต.สุเทพ',
    suthepOptionRe: /Suthep/,
    suthepHeading: 'Suthep',
    sparklineTargetRe: /Sep 2025/,
    compareMonthsBtn: 'Compare Months',
    compareMonthsClose: 'Close monthly comparison',
    compareDistrictBtn: 'Compare Subdistrict',
    comparePickHint: 'Click a 2nd subdistrict on the map to compare',
    compareClose: 'Close comparison mode',
    contextMenuLabel: 'Map context menu',
    contextResetView: 'Clear selection / Reset view',
    tabDensityRe: /1\. Population/,
    tabTravelRe: /2\. Travel Flows/,
    mobileTabTravelRe: /2\. Travel/,
    tabEntryExitRe: /3\. Entry \/ Exit/,
    top30: 'Top 30',
    top80: 'Top 80',
    allLabel: 'All',
    tick12: 'Jump to 12:00',
    hourSelect: 'Select data hour',
    playBtn: 'Play 24-hour Time-Lapse',
    pauseBtn: 'Pause Time-Lapse',
    speedBtn: 'Toggle Time-Lapse speed',
    mobileFilterToggle: /Filters/,
    mobileFilterClose: 'Close filters',
    hourlyTrendTitle: '24h Trend',
    netFlowLegend: 'Net Inbound (+) / Outbound (–) (people)',
  },
};

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function waitForSettle(
  page,
  {
    waitForNetwork = false,
    networkTimeoutMs = 800,
    maxAnimTimeoutMs = 350,
    fallbackMs = 260,
    minPaintMs = 50,
  } = {},
) {
  if (waitForNetwork) {
    await page
      .waitForLoadState('networkidle', { timeout: networkTimeoutMs })
      .catch(() => {});
  }

  // Wait 2 rAFs + any finite CSS transitions/animations (e.g. 200ms SegmentedPillSwitch)
  // while ignoring infinite spinners/pulses.
  const settledViaApi = await page
    .evaluate(async (capMs) => {
      const raf = () =>
        new Promise((resolve) => requestAnimationFrame(() => resolve()));
      await raf();
      await raf();
      if (typeof document.getAnimations !== 'function') return false;

      const finiteAnims = document.getAnimations().filter((anim) => {
        if (anim.playState === 'finished' || anim.playState === 'idle') {
          return false;
        }
        const timing = anim.effect?.getTiming?.();
        return Boolean(timing && timing.iterations !== Infinity);
      });

      if (finiteAnims.length > 0) {
        await Promise.race([
          Promise.allSettled(finiteAnims.map((a) => a.finished)),
          new Promise((resolve) => setTimeout(resolve, capMs)),
        ]);
        await raf();
      }

      // Also wait for any exiting presence surfaces ([data-state="closed"][aria-hidden="true"])
      // to finish unmounting so screenshots never capture half-faded overlays.
      const exitDeadline = performance.now() + 200;
      while (
        document.querySelector('[data-state="closed"][aria-hidden="true"]') &&
        performance.now() < exitDeadline
      ) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      await raf();
      return true;
    }, maxAnimTimeoutMs)
    .catch(() => false);

  if (!settledViaApi) {
    await page.waitForTimeout(fallbackMs);
  } else if (minPaintMs > 0) {
    await page.waitForTimeout(minPaintMs);
  }
}

function buildReportHtml(summary) {
  const cardsHtml = summary.steps
    .map((s) => {
      const badgeCls =
        s.status === 'PASS' ? 'badge-pass' : 'badge-fail';
      const errBlocks = [];
      if (s.error) {
        errBlocks.push(`<div class="err-box"><strong>Step Error:</strong> ${escapeHtml(s.error)}</div>`);
      }
      if (s.pageErrors.length > 0) {
        errBlocks.push(
          `<div class="err-box"><strong>Page Errors (${s.pageErrors.length}):</strong><pre>${escapeHtml(s.pageErrors.join('\n'))}</pre></div>`,
        );
      }
      if (s.consoleErrors.length > 0) {
        errBlocks.push(
          `<div class="err-box"><strong>Console Errors (${s.consoleErrors.length}):</strong><pre>${escapeHtml(s.consoleErrors.join('\n'))}</pre></div>`,
        );
      }
      if (s.failedRequests.length > 0) {
        const lines = s.failedRequests
          .map((r) => `${r.status} ${r.method} ${r.url}`)
          .join('\n');
        errBlocks.push(
          `<div class="err-box"><strong>Failed Requests (${s.failedRequests.length}):</strong><pre>${escapeHtml(lines)}</pre></div>`,
        );
      }
      return `
      <article class="card" data-status="${s.status}" data-locale="${s.locale}" data-viewport="${s.viewport}">
        <div class="card-head">
          <div class="card-title">
            <span class="step-num">#${String(s.index).padStart(2, '0')}</span>
            <span class="name">${escapeHtml(s.name)}</span>
          </div>
          <div class="meta-pills">
            <span class="pill">${escapeHtml(s.locale.toUpperCase())}</span>
            <span class="pill">${escapeHtml(s.viewport)}</span>
            <span class="pill">${s.durationMs}ms</span>
            <span class="pill ${badgeCls}">${s.status}</span>
          </div>
        </div>
        ${
          s.screenshot
            ? `<button type="button" class="shot-btn" data-src="${escapeHtml(s.screenshot)}" data-caption="#${String(s.index).padStart(2, '0')} ${escapeHtml(s.name)} (${escapeHtml(s.locale.toUpperCase())} · ${escapeHtml(s.viewport)})">
                <img src="${escapeHtml(s.screenshot)}" alt="${escapeHtml(s.name)}" loading="lazy" />
              </button>`
            : `<div class="no-shot">No screenshot captured</div>`
        }
        ${errBlocks.length > 0 ? `<div class="errors">${errBlocks.join('')}</div>` : ''}
      </article>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>PopFlow Thailand — UI Button Audit Report</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: #f4f4f5; color: #18181b; }
    header { position: sticky; top: 0; z-index: 20; background: #ffffff; border-bottom: 1px solid #e4e4e7; padding: 12px 20px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    h1 { margin: 0; font-size: 16px; }
    .sub { font-size: 12px; color: #52525b; margin-top: 2px; }
    .controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .filter-btn { border: 1px solid #d4d4d8; background: #fff; color: #3f3f46; border-radius: 8px; padding: 5px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .filter-btn.active { background: #18181b; border-color: #18181b; color: #fff; }
    .stat-pass { color: #047857; font-weight: 700; }
    .stat-fail { color: #b91c1c; font-weight: 700; }
    main { padding: 18px 20px 40px; display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap: 16px; }
    .card { background: #fff; border: 1px solid #e4e4e7; border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 2px 10px rgba(0,0,0,0.04); }
    .card[data-status="FAIL"] { border-color: #fca5a5; }
    .card-head { padding: 10px 12px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; border-bottom: 1px solid #f4f4f5; }
    .card-title { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; }
    .step-num { font-family: ui-monospace, monospace; font-size: 11px; color: #52525b; }
    .meta-pills { display: flex; flex-wrap: wrap; gap: 4px; }
    .pill { font-size: 10.5px; font-weight: 600; padding: 2px 7px; border-radius: 999px; background: #f4f4f5; color: #3f3f46; }
    .badge-pass { background: #d1fae5; color: #065f46; }
    .badge-fail { background: #fee2e2; color: #991b1b; }
    .shot-btn { border: 0; padding: 0; background: #09090b; cursor: zoom-in; display: block; width: 100%; }
    .shot-btn img { display: block; width: 100%; height: auto; }
    .no-shot { padding: 28px; text-align: center; color: #71717a; font-size: 12px; }
    .errors { padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; background: #fef2f2; border-top: 1px solid #fecaca; }
    .err-box { font-size: 11.5px; color: #7f1d1d; }
    .err-box pre { margin: 4px 0 0; white-space: pre-wrap; word-break: break-word; font-family: ui-monospace, monospace; font-size: 11px; background: #fff; border: 1px solid #fecaca; border-radius: 6px; padding: 6px; }
    .hidden { display: none !important; }
    .lightbox { position: fixed; inset: 0; z-index: 50; background: rgba(9,9,11,0.92); display: none; flex-direction: column; align-items: center; justify-content: center; padding: 20px; }
    .lightbox.open { display: flex; }
    .lightbox img { max-width: 96vw; max-height: 86vh; border-radius: 10px; box-shadow: 0 20px 50px rgba(0,0,0,0.45); }
    .lightbox-bar { margin-top: 10px; color: #fafafa; font-size: 13px; display: flex; align-items: center; gap: 12px; }
    .lightbox-close { background: #27272a; color: #fff; border: 1px solid #52525b; border-radius: 8px; padding: 4px 10px; cursor: pointer; font-size: 12px; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>PopFlow Thailand — UI Button Audit Report</h1>
      <div class="sub">
        Target: ${escapeHtml(summary.url)} · Duration: ${(summary.durationMs / 1000).toFixed(1)}s ·
        Total: <strong>${summary.totals.total}</strong> ·
        <span class="stat-pass">PASS: ${summary.totals.passed}</span> ·
        <span class="stat-fail">FAIL: ${summary.totals.failed}</span>
      </div>
    </div>
    <div class="controls">
      <button type="button" class="filter-btn active" data-filter="ALL">All (${summary.totals.total})</button>
      <button type="button" class="filter-btn" data-filter="FAIL">FAIL (${summary.totals.failed})</button>
      <button type="button" class="filter-btn" data-filter="PASS">PASS (${summary.totals.passed})</button>
    </div>
  </header>
  <main id="grid">${cardsHtml}</main>
  <div id="lightbox" class="lightbox" role="dialog" aria-modal="true">
    <img id="lb-img" src="" alt="" />
    <div class="lightbox-bar">
      <span id="lb-caption"></span>
      <button type="button" id="lb-close" class="lightbox-close">Close (Esc)</button>
    </div>
  </div>
  <script>
    const buttons = document.querySelectorAll('.filter-btn');
    const cards = document.querySelectorAll('.card');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        buttons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const mode = btn.dataset.filter;
        cards.forEach((card) => {
          const show = mode === 'ALL' || card.dataset.status === mode;
          card.classList.toggle('hidden', !show);
        });
      });
    });
    const lb = document.getElementById('lightbox');
    const lbImg = document.getElementById('lb-img');
    const lbCap = document.getElementById('lb-caption');
    const closeLb = () => lb.classList.remove('open');
    document.querySelectorAll('.shot-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        lbImg.src = btn.dataset.src;
        lbImg.alt = btn.dataset.caption;
        lbCap.textContent = btn.dataset.caption;
        lb.classList.add('open');
      });
    });
    document.getElementById('lb-close').addEventListener('click', closeLb);
    lb.addEventListener('click', (e) => { if (e.target === lb) closeLb(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLb(); });
  </script>
</body>
</html>`;
}

async function runDesktopAudit(
  context,
  { baseUrl, locale, sections, runStep },
) {
  const s = UI_STRINGS[locale];
  const sectionSet = new Set(sections);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });

  // Attach listeners for per-step diagnostics
  let stepPageErrors = [];
  let stepConsoleErrors = [];
  let stepFailedRequests = [];

  page.on('pageerror', (err) => {
    stepPageErrors.push(String(err));
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      stepConsoleErrors.push(msg.text());
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      stepFailedRequests.push({
        status: res.status(),
        method: res.request().method(),
        url: res.url(),
      });
    }
  });

  const step = (slug, name, fn, settleOptions = {}) =>
    runStep({
      page,
      locale,
      viewport: '1440x900',
      slug: `${locale}-${slug}`,
      name: `[${locale.toUpperCase()}] ${name}`,
      settleOptions,
      resetCollectors: () => {
        stepPageErrors = [];
        stepConsoleErrors = [];
        stepFailedRequests = [];
      },
      readCollectors: () => ({
        pageErrors: [...stepPageErrors],
        consoleErrors: [...stepConsoleErrors],
        failedRequests: [...stepFailedRequests],
      }),
      fn,
    });

  const loadInitialPage = async () => {
    const initialWfs = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
      { timeout: 15000 },
    );
    await page.goto(`${baseUrl}/?lang=${locale}`, {
      waitUntil: 'domcontentloaded',
    });
    await initialWfs;
    await page.locator(`html[lang="${locale}"]`).waitFor({ timeout: 5000 });
    await page.locator('canvas').first().evaluate((el) => {
      el.setAttribute('data-audit-canvas', 'alive');
    });
  };

  try {
    // 1. Global / Chrome
    if (sectionSet.has('global')) {
      await step('initial-load', 'Initial load & map canvas ready', loadInitialPage, {
        waitForNetwork: true,
        networkTimeoutMs: 900,
        minPaintMs: 120,
      });

      await step('info-modal-open', 'Open DataDictionaryModal (i)', async () => {
        await page.getByRole('button', { name: s.aboutBtn }).click();
        await page
          .getByRole('dialog', { name: s.aboutDialog })
          .waitFor({ state: 'visible', timeout: 5000 });
      });

      await step('info-modal-close', 'Close DataDictionaryModal', async () => {
        await page.getByRole('button', { name: s.aboutClose }).click();
        await page
          .getByRole('dialog', { name: s.aboutDialog })
          .waitFor({ state: 'hidden', timeout: 5000 });
      });

      await step(
        'lang-toggle-live',
        'Live TH <-> EN toggle without canvas remount',
        async () => {
          await page
            .getByRole('group', { name: s.langGroup })
            .getByRole('button', { name: s.otherLang, exact: true })
            .click();
          await page
            .locator(`html[lang="${s.otherLang}"]`)
            .waitFor({ timeout: 5000 });
          const alive1 = await page
            .locator('canvas')
            .first()
            .getAttribute('data-audit-canvas');
          assert(alive1 === 'alive', 'Map canvas remounted after locale switch');

          // Switch back to audited locale
          await page
            .getByRole('group', { name: s.otherLangGroup })
            .getByRole('button', { name: locale, exact: true })
            .click();
          await page
            .locator(`html[lang="${locale}"]`)
            .waitFor({ timeout: 5000 });
          const alive2 = await page
            .locator('canvas')
            .first()
            .getAttribute('data-audit-canvas');
          assert(alive2 === 'alive', 'Map canvas remounted after switching back');
        },
        { waitForNetwork: true, networkTimeoutMs: 600 },
      );

      await step(
        'basemap-dark',
        'Switch Basemap to Dark',
        async () => {
          const darkBtn = page.getByRole('button', {
            name: s.basemapDark,
            exact: true,
          });
          await darkBtn.click();
          assert(
            (await darkBtn.getAttribute('aria-pressed')) === 'true',
            'Dark basemap button did not become active',
          );
        },
        { minPaintMs: 120 },
      );

      await step(
        'basemap-satellite',
        'Switch Basemap to Satellite',
        async () => {
          const satBtn = page.getByRole('button', {
            name: s.basemapSatellite,
            exact: true,
          });
          await satBtn.click();
          assert(
            (await satBtn.getAttribute('aria-pressed')) === 'true',
            'Satellite basemap button did not become active',
          );
        },
        { waitForNetwork: true, networkTimeoutMs: 600 },
      );

      await step(
        'zoom-controls',
        'Map Zoom In (+), Zoom Out (-), and Fit Province',
        async () => {
          await page.locator('.maplibregl-ctrl-zoom-in').click();
          await page.waitForTimeout(120);
          await page.locator('.maplibregl-ctrl-zoom-out').click();
          await page.waitForTimeout(120);
          await page.getByRole('button', { name: s.fitProvince }).click();
        },
        { minPaintMs: 120 },
      );
    } else {
      // Bootstrap initial page silently when running a targeted section without 'global'
      await loadInitialPage();
      await waitForSettle(page, { waitForNetwork: true, networkTimeoutMs: 700 });
    }

    // 2. Tab 1 (Population)
    if (sectionSet.has('tab1')) {
      await step(
        'province-lamphun',
        'Select Province: Lamphun',
        async () => {
          const btn = page
            .getByRole('button', { name: s.provLamphun, exact: true })
            .first();
          await btn.click();
          assert(
            (await btn.getAttribute('aria-pressed')) === 'true',
            'Lamphun button not active',
          );
        },
        { waitForNetwork: true, networkTimeoutMs: 700 },
      );

      await step(
        'province-roiet',
        'Select Province: Roi Et',
        async () => {
          const btn = page
            .getByRole('button', { name: s.provRoiEt, exact: true })
            .first();
          await btn.click();
          assert(
            (await btn.getAttribute('aria-pressed')) === 'true',
            'Roi Et button not active',
          );
        },
        { waitForNetwork: true, networkTimeoutMs: 700 },
      );

      await step(
        'grid-100m-hotspot',
        'Switch to Lamphun 100m Grid & open HotspotDetailCard',
        async () => {
          await page
            .getByRole('button', { name: s.provLamphun, exact: true })
            .first()
            .click();
          await page
            .getByRole('button', { name: s.viewGrid, exact: true })
            .click();
          await page
            .getByRole('button', { name: s.top10Btn, exact: true })
            .click();
          await page
            .getByRole('heading', { name: s.top10HotspotsTitle })
            .waitFor({ state: 'visible', timeout: 8000 });
          const firstHotspotBtn = page
            .getByRole('heading', { name: s.top10HotspotsTitle })
            .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
            .locator('button')
            .filter({ hasText: /#1/ })
            .first();
          await firstHotspotBtn.waitFor({ state: 'visible', timeout: 10000 });
          await firstHotspotBtn.click();
          await page
            .getByRole('button', { name: s.closeHotspot })
            .waitFor({ state: 'visible', timeout: 8000 });
        },
        { waitForNetwork: true, networkTimeoutMs: 800 },
      );

      await step(
        'return-chiangmai-polygon',
        'Close HotspotDetailCard & return to Chiang Mai Subdistrict',
        async () => {
          await page.getByRole('button', { name: s.closeHotspot }).click();
          await page
            .getByRole('button', { name: s.viewPolygon, exact: true })
            .click();
          await page
            .getByRole('button', { name: s.provChiangMai, exact: true })
            .first()
            .click();
          await page
            .getByRole('button', { name: s.provChiangMai, exact: true })
            .first()
            .waitFor({ state: 'visible' });
        },
        { waitForNetwork: true, networkTimeoutMs: 700 },
      );

      await step(
        'search-cross-lang-select',
        'Cross-language search & select Suthep',
        async () => {
          const input = page.locator('#filter-search');
          await input.click();
          await input.fill(s.crossSearchQuery);
          await page
            .getByRole('option', { name: s.suthepOptionRe })
            .first()
            .click();
          await page
            .getByRole('heading', { name: s.suthepHeading, exact: true })
            .waitFor({ state: 'visible', timeout: 8000 });
        },
      );

      await step('search-clear', 'Clear search input button', async () => {
        await page.getByRole('button', { name: s.clearSearch }).click();
        const val = await page.locator('#filter-search').inputValue();
        assert(val === '', `Expected empty search input, got "${val}"`);
      });

      await step('more-filters-open', 'Open More Filters panel', async () => {
        await page.getByRole('button', { name: s.moreBtn }).click();
        await page
          .getByText(s.moreTitle, { exact: true })
          .waitFor({ state: 'visible', timeout: 5000 });
        await page
          .getByText(s.moreAllIncluded)
          .first()
          .waitFor({ state: 'visible', timeout: 5000 });
      });

      await step(
        'more-filters-toggle-and-only',
        'Toggle chip + Only quick-isolate + All restore',
        async () => {
          await page.locator('label', { hasText: s.moreFemale }).click();
          assert(
            !(await page.locator('#demographic-gender-female').isChecked()),
            'Female checkbox should be unchecked',
          );
          const age18Wrap = page
            .locator('label', { hasText: s.moreAge18 })
            .locator('..');
          await age18Wrap.hover();
          await page.getByRole('button', { name: s.moreOnlyAge18 }).click();
          assert(
            await page.locator('#demographic-age-age18To25').isChecked(),
            '18-25 should remain checked after Only',
          );
          assert(
            !(await page.locator('#demographic-age-ageLessthan18').isChecked()),
            '<18 should be unchecked after Only',
          );
        },
      );

      await step(
        'more-filters-all-and-close',
        'Restore age group via All & close More Filters (X)',
        async () => {
          const allButtons = page.getByRole('button', {
            name: s.moreAllBtn,
            exact: true,
          });
          await allButtons.last().click();
          assert(
            await page.locator('#demographic-age-ageLessthan18').isChecked(),
            '<18 should be re-checked after group All',
          );
          await page.getByRole('button', { name: s.moreClose }).click();
          await page
            .getByText(s.moreTitle, { exact: true })
            .waitFor({ state: 'hidden', timeout: 5000 });
        },
      );

      await step(
        'filter-reset',
        'Reset active filters via Reset button',
        async () => {
          const resetBtn = page.getByRole('button', {
            name: s.resetBtn,
            exact: true,
          });
          await resetBtn.waitFor({ state: 'visible', timeout: 5000 });
          await resetBtn.click();
          await resetBtn.waitFor({ state: 'hidden', timeout: 5000 });
        },
      );

      await step(
        'ranking-open-select',
        'Open Top 10 Ranking & select #1 subdistrict',
        async () => {
          await page
            .getByRole('button', { name: s.top10Btn, exact: true })
            .click();
          await page
            .getByRole('heading', { name: s.top10DistrictsTitle })
            .waitFor({ state: 'visible', timeout: 5000 });
          await page
            .getByRole('heading', { name: s.top10DistrictsTitle })
            .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
            .locator('button', { hasText: s.suthepHeading })
            .first()
            .click();
          await page
            .getByRole('heading', { name: s.suthepHeading, exact: true })
            .waitFor({ state: 'visible', timeout: 5000 });
        },
      );

      await step(
        'ranking-highlight-close',
        'Re-open Top 10 Ranking, verify selected highlight & close',
        async () => {
          await page
            .getByRole('button', { name: s.top10Btn, exact: true })
            .click();
          await page
            .locator('button[aria-current="true"]', { hasText: s.suthepHeading })
            .waitFor({ state: 'visible', timeout: 5000 });
          await page.getByRole('button', { name: s.top10Close }).click();
          await page
            .getByRole('heading', { name: s.suthepHeading, exact: true })
            .waitFor({ state: 'visible', timeout: 5000 });
        },
      );
    }

    // 3. Detail & Compare
    if (sectionSet.has('compare')) {
      // Self-contained setup: ensure Suthep DistrictDetailCard is open if 'tab1' was skipped
      if (!sectionSet.has('tab1')) {
        const input = page.locator('#filter-search');
        await input.click();
        await input.fill(s.crossSearchQuery);
        await page
          .getByRole('option', { name: s.suthepOptionRe })
          .first()
          .click();
        await page
          .getByRole('heading', { name: s.suthepHeading, exact: true })
          .waitFor({ state: 'visible', timeout: 8000 });
        await page.getByRole('button', { name: s.clearSearch }).click();
      }

      await step(
        'monthly-sparkline-click',
        'Click MonthlySparkline point to switch month',
        async () => {
          const sepBtn = page
            .locator('button[aria-label]')
            .filter({ has: page.locator('span') })
            .and(page.getByRole('button', { name: s.sparklineTargetRe }))
            .first();
          await sepBtn.waitFor({ state: 'visible', timeout: 8000 });
          await sepBtn.click();
        },
      );

      await step(
        'compare-months-open',
        'Open CompareMonthsCard from DistrictDetailCard',
        async () => {
          await page
            .getByRole('button', { name: s.compareMonthsBtn, exact: true })
            .click();
          await page
            .getByRole('button', { name: s.compareMonthsClose })
            .waitFor({ state: 'visible', timeout: 8000 });
        },
      );

      await step('compare-months-close', 'Close CompareMonthsCard', async () => {
        await page.getByRole('button', { name: s.compareMonthsClose }).click();
        await page
          .getByRole('heading', { name: s.suthepHeading, exact: true })
          .waitFor({ state: 'visible', timeout: 5000 });
      });

      await step(
        'compare-subdistrict-banner',
        'Start Compare Subdistrict & verify floating map hint pill',
        async () => {
          await page
            .getByRole('button', { name: s.compareDistrictBtn, exact: true })
            .click();
          await page
            .getByText(s.comparePickHint)
            .waitFor({ state: 'visible', timeout: 5000 });
        },
      );

      await step(
        'compare-subdistrict-select',
        'Select 2nd subdistrict & inspect CompareDistrictsCard',
        async () => {
          const sel = page.locator('#compare-secondary-district');
          await sel.waitFor({ state: 'visible', timeout: 5000 });
          await sel.click();
          const firstOpt = page.getByRole('option').first();
          await firstOpt.waitFor({ state: 'visible', timeout: 5000 });
          await firstOpt.click();
          await page
            .getByText(s.comparePickHint)
            .waitFor({ state: 'hidden', timeout: 5000 });
        },
      );

      await step(
        'compare-subdistrict-close',
        'Close CompareDistrictsCard',
        async () => {
          await page.getByRole('button', { name: s.compareClose }).click();
          await page
            .locator('#compare-secondary-district')
            .waitFor({ state: 'hidden', timeout: 5000 });
        },
      );

      await step(
        'context-menu-open-reset',
        'Right-click map canvas -> MapContextMenu -> Reset view',
        async () => {
          const canvas = page.locator('canvas').first();
          const box = await canvas.boundingBox();
          assert(box !== null, 'Canvas bounding box unavailable');
          await page.mouse.click(
            box.x + box.width * 0.5,
            box.y + box.height * 0.5,
            { button: 'right' },
          );
          await page
            .getByRole('menu', { name: s.contextMenuLabel })
            .waitFor({ state: 'visible', timeout: 5000 });
        },
      );

      await step(
        'context-menu-reset-action',
        'Click Reset view inside MapContextMenu',
        async () => {
          await page
            .getByRole('menuitem', { name: s.contextResetView })
            .click();
          await page
            .getByRole('menu', { name: s.contextMenuLabel })
            .waitFor({ state: 'hidden', timeout: 5000 });
        },
      );
    }

    // 4. Tab 2 (Travel Flows)
    if (sectionSet.has('tab2')) {
      await step(
        'tab-travel',
        'Switch to Tab 2 (Travel Flows)',
        async () => {
          const odRes = page.waitForResponse(
            (res) =>
              res.url().includes('/api/geo/geonext/ows') &&
              res.url().includes('mobility_od_trips') &&
              res.ok(),
            { timeout: 15000 },
          );
          await page.getByRole('button', { name: s.tabTravelRe }).click();
          await odRes;
        },
        { minPaintMs: 120 },
      );

      await step(
        'travel-route-limits',
        'Cycle Route Limit (Top 80 -> All -> Top 30)',
        async () => {
          await page.getByRole('button', { name: s.top80, exact: true }).click();
          await page
            .getByRole('button', { name: s.allLabel, exact: true })
            .click();
          await page.getByRole('button', { name: s.top30, exact: true }).click();
        },
      );

      await step(
        'travel-timeline-tick',
        'Click 12:00 tick on Time-Lapse slider',
        async () => {
          await page.getByRole('button', { name: s.tick12 }).click();
          const val = await page
            .getByRole('combobox', { name: s.hourSelect })
            .textContent();
          assert(
            Boolean(val && val.includes('12:00')),
            `Expected hour select to show 12:00, got "${val}"`,
          );
        },
      );

      await step(
        'travel-timelapse-controls',
        'Play Time-Lapse, toggle speed 2x, and Pause',
        async () => {
          await page.getByRole('button', { name: s.playBtn }).click();
          await page.getByRole('button', { name: s.speedBtn }).click();
          await page.getByRole('button', { name: s.pauseBtn }).click();
          await page.getByRole('button', { name: s.speedBtn }).click();
        },
      );

      await step(
        'travel-route-detail',
        'Open RouteDetailCard from Top 10 & verify HourlySparkline',
        async () => {
          await page
            .getByRole('button', { name: s.top10Btn, exact: true })
            .click();
          await page
            .getByRole('heading', { name: s.top10RoutesTitle })
            .waitFor({ state: 'visible', timeout: 8000 });
          const firstRouteBtn = page
            .getByRole('heading', { name: s.top10RoutesTitle })
            .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
            .locator('button')
            .filter({ hasText: /#1/ })
            .first();
          await firstRouteBtn.waitFor({ state: 'visible', timeout: 8000 });
          await firstRouteBtn.click();
          await page
            .getByText(s.hourlyTrendTitle)
            .waitFor({ state: 'visible', timeout: 8000 });
        },
        { minPaintMs: 120 },
      );

      await step('travel-route-close', 'Close RouteDetailCard', async () => {
        await page.getByRole('button', { name: s.closeRoute }).click();
        await page
          .getByRole('button', { name: s.closeRoute })
          .waitFor({ state: 'hidden', timeout: 5000 });
      });
    }

    // 5. Tab 3 (Entry-Exit)
    if (sectionSet.has('tab3')) {
      await step(
        'tab-entry-exit',
        'Switch to Tab 3 (Entry / Exit)',
        async () => {
          await page.getByRole('button', { name: s.tabEntryExitRe }).click();
          await page
            .getByText(s.netFlowLegend)
            .waitFor({ state: 'visible', timeout: 8000 });
        },
        { waitForNetwork: true, networkTimeoutMs: 700 },
      );

      await step(
        'entry-exit-district',
        'Select Suthep in Entry-Exit tab',
        async () => {
          const input = page.locator('#filter-search');
          await input.click();
          await input.fill(s.crossSearchQuery);
          await page
            .getByRole('option', { name: s.suthepOptionRe })
            .first()
            .click();
          await page
            .getByRole('heading', { name: s.suthepHeading, exact: true })
            .waitFor({ state: 'visible', timeout: 8000 });
        },
      );

      await step(
        'entry-exit-ranking',
        'Open Top 10 Net Flow Ranking & switch to Outbound tab',
        async () => {
          await page
            .getByRole('button', { name: s.top10Btn, exact: true })
            .click();
          await page
            .getByRole('tab', { name: s.top10OutflowTab })
            .waitFor({ state: 'visible', timeout: 5000 });
          await page.getByRole('tab', { name: s.top10OutflowTab }).click();
        },
      );
    }
  } finally {
    await page.close();
  }
}

async function runResponsiveAudit(context, { baseUrl, locale, viewport, runStep }) {
  const s = UI_STRINGS[locale];
  const vpLabel = `${viewport.width}x${viewport.height}`;
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);

  let stepPageErrors = [];
  let stepConsoleErrors = [];
  let stepFailedRequests = [];

  page.on('pageerror', (err) => stepPageErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') stepConsoleErrors.push(msg.text());
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      stepFailedRequests.push({
        status: res.status(),
        method: res.request().method(),
        url: res.url(),
      });
    }
  });

  const step = (slug, name, fn, settleOptions = {}) =>
    runStep({
      page,
      locale,
      viewport: vpLabel,
      slug: `${locale}-${vpLabel}-${slug}`,
      name: `[${locale.toUpperCase()} ${vpLabel}] ${name}`,
      settleOptions,
      resetCollectors: () => {
        stepPageErrors = [];
        stepConsoleErrors = [];
        stepFailedRequests = [];
      },
      readCollectors: () => ({
        pageErrors: [...stepPageErrors],
        consoleErrors: [...stepConsoleErrors],
        failedRequests: [...stepFailedRequests],
      }),
      fn,
    });

  try {
    await step(
      'initial',
      'Initial responsive viewport load',
      async () => {
        const initialWfs = page.waitForResponse(
          (res) =>
            res.url().includes('/api/geo/geonext/ows') &&
            res.url().includes('mobility_migration') &&
            res.ok(),
          { timeout: 15000 },
        );
        await page.goto(`${baseUrl}/?lang=${locale}`, {
          waitUntil: 'domcontentloaded',
        });
        await initialWfs;
        await page.locator(`html[lang="${locale}"]`).waitFor({ timeout: 5000 });
      },
      { waitForNetwork: true, networkTimeoutMs: 800, minPaintMs: 120 },
    );

    await step('filters-and-more', 'Open mobile Filters & More Filters', async () => {
      await page.getByRole('button', { name: s.mobileFilterToggle }).click();
      await page.getByRole('button', { name: s.moreBtn }).click();
      await page
        .getByText(s.moreTitle, { exact: true })
        .waitFor({ state: 'visible', timeout: 5000 });
    });

    await step('ranking', 'Close Filters & open Top 10 Ranking', async () => {
      await page.getByRole('button', { name: s.moreClose }).click();
      await page.getByRole('button', { name: s.mobileFilterClose }).click();
      await page.getByRole('button', { name: s.top10Btn }).click();
      await page
        .getByRole('heading', { name: /Top 10/ })
        .waitFor({ state: 'visible', timeout: 5000 });
    });

    await step(
      'detail',
      'Select #1 subdistrict from Top 10 to open DistrictDetailCard',
      async () => {
        const sheet = page.locator('[data-slot="mobile-bottom-sheet"]');
        const firstRankBtn = sheet.getByRole('button', { name: /^#1/ }).first();
        await firstRankBtn.waitFor({ state: 'visible', timeout: 5000 });
        await firstRankBtn.click();
        await page
          .getByRole('button', { name: s.closeDistrict, exact: true })
          .waitFor({ state: 'visible', timeout: 8000 });
      },
      { waitForNetwork: true, networkTimeoutMs: 700 },
    );

    await step(
      'travel-timelapse',
      'Close Detail Card & switch to Travel tab with Time-Lapse controls',
      async () => {
        await page
          .getByRole('button', { name: s.closeDistrict, exact: true })
          .click();
        await page
          .locator('[data-slot="mobile-bottom-sheet"]')
          .waitFor({ state: 'hidden', timeout: 5000 });
        const odRes = page.waitForResponse(
          (res) =>
            res.url().includes('/api/geo/geonext/ows') &&
            res.url().includes('mobility_od_trips') &&
            res.ok(),
          { timeout: 15000 },
        );
        await page.getByRole('button', { name: s.mobileTabTravelRe }).click();
        await odRes;
        await page
          .locator('[data-slot="mobile-legend-bar"] #legend-hour-slider')
          .waitFor({ state: 'visible', timeout: 8000 });
        await page
          .getByRole('button', { name: s.playBtn, exact: true })
          .waitFor({ state: 'visible', timeout: 5000 });
      },
      { waitForNetwork: true, networkTimeoutMs: 800, minPaintMs: 120 },
    );
  } finally {
    await page.close();
  }
}

async function main() {
  const options = parseArgs(argv);
  const startedAt = new Date();
  const outDir = path.resolve(
    process.cwd(),
    'artifacts',
    'ui-audit',
    formatTimestampDir(startedAt),
  );
  fs.mkdirSync(outDir, { recursive: true });

  const locales = options.lang === 'both' ? ['th', 'en'] : [options.lang];
  const stepsByLocale = new Map(locales.map((l) => [l, []]));
  let globalStepCounter = 0;

  const createLocaleRunner = (locale) => async ({
    page,
    viewport,
    slug,
    name,
    settleOptions,
    resetCollectors,
    readCollectors,
    fn,
  }) => {
    globalStepCounter += 1;
    const index = globalStepCounter;
    const fileName = `${String(index).padStart(2, '0')}-${slug}.png`;
    const filePath = path.join(outDir, fileName);
    const t0 = Date.now();
    resetCollectors();

    let stepError = null;
    try {
      await fn();
    } catch (err) {
      stepError = err instanceof Error ? err.message : String(err);
    }

    await waitForSettle(page, settleOptions);

    let screenshotSaved = false;
    try {
      await page.screenshot({ path: filePath, fullPage: false });
      screenshotSaved = true;
    } catch {
      screenshotSaved = false;
    }

    const { pageErrors, consoleErrors, failedRequests } = readCollectors();
    const hasDiagnosticsError =
      pageErrors.length > 0 ||
      consoleErrors.length > 0 ||
      failedRequests.length > 0;
    const status = stepError || hasDiagnosticsError ? 'FAIL' : 'PASS';
    const durationMs = Date.now() - t0;

    const entry = {
      index,
      slug,
      name,
      locale,
      viewport,
      status,
      durationMs,
      screenshot: screenshotSaved ? fileName : null,
      error: stepError,
      pageErrors,
      consoleErrors,
      failedRequests,
    };
    stepsByLocale.get(locale).push(entry);

    const icon = status === 'PASS' ? 'PASS' : 'FAIL';
    console.log(
      `[${icon}] #${String(index).padStart(2, '0')} ${name} (${durationMs}ms)${stepError ? ` — ${stepError}` : ''}`,
    );
  };

  let browser;
  try {
    browser = await chromium.launch({
      channel: 'chrome',
      headless: !options.headed,
    });
  } catch {
    browser = await chromium.launch({ headless: !options.headed });
  }

  const runLocaleSuite = async (locale) => {
    const context = await browser.newContext();
    const runStep = createLocaleRunner(locale);
    try {
      if (options.runDesktop && options.activeDesktopSections.length > 0) {
        await runDesktopAudit(context, {
          baseUrl: options.url,
          locale,
          sections: options.activeDesktopSections,
          runStep,
        });
      }
      for (const vp of options.responsiveViewports) {
        await runResponsiveAudit(context, {
          baseUrl: options.url,
          locale,
          viewport: vp,
          runStep,
        });
      }
    } finally {
      await context.close();
    }
  };

  try {
    if (options.parallel && locales.length > 1) {
      await Promise.all(locales.map((locale) => runLocaleSuite(locale)));
    } else {
      for (const locale of locales) {
        await runLocaleSuite(locale);
      }
    }
  } finally {
    await browser.close();
  }

  const steps = locales.flatMap((locale) => stepsByLocale.get(locale));
  const finishedAt = new Date();
  const passed = steps.filter((s) => s.status === 'PASS').length;
  const failed = steps.length - passed;
  const summary = {
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: finishedAt.getTime() - startedAt.getTime(),
    url: options.url,
    options,
    totals: {
      total: steps.length,
      passed,
      failed,
    },
    outputDir: outDir,
    steps,
  };

  const summaryPath = path.join(outDir, 'summary.json');
  const reportPath = path.join(outDir, 'report.html');
  fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2), 'utf8');
  fs.writeFileSync(reportPath, buildReportHtml(summary), 'utf8');

  console.log('');
  console.log(
    `Audit complete: ${passed}/${steps.length} PASS, ${failed} FAIL (${(summary.durationMs / 1000).toFixed(1)}s)`,
  );
  console.log(`Summary: ${summaryPath}`);
  console.log(`Report:  ${reportPath}`);

  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
