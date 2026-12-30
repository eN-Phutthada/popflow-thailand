import { expect, test } from '@playwright/test';
import {
  assertSliderTicksAlignedAndSeparated,
  waitForInitialMigrationLoad,
} from './helpers';

test.describe('PopFlow Thailand API security & healthcheck', () => {
  test('serves GET /api/health with minimal status payload', async ({
    request,
  }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    expect(res.headers()['cache-control']).toBe('no-store');

    const body = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['status', 'timestamp']);
    expect(body.status).toBe('ok');
    expect(Number.isNaN(Date.parse(String(body.timestamp)))).toBe(false);
  });

  test('rejects duplicate critical query params, SQL comments, and disallowed layers/paths', async ({
    request,
  }) => {
    const okWfs = await request.get(
      '/api/geo/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=geonext:thailand_provinces&outputFormat=application/json',
    );
    expect(okWfs.status()).toBe(200);
    expect(okWfs.headers()['cache-control']).toBe(
      'public, max-age=300, stale-while-revalidate=3600',
    );

    const dupTypeName = await request.get(
      '/api/geo/geonext/ows?service=WFS&request=GetFeature&typeName=geonext:thailand_provinces&TYPENAME=geonext:mobility_density_grid',
    );
    expect(dupTypeName.status()).toBe(400);
    expect(dupTypeName.headers()['cache-control']).toBe('no-store');

    const dupMaxFeatures = await request.get(
      '/api/geo/geonext/ows?service=WFS&request=GetFeature&typeName=geonext:mobility_density_grid&maxFeatures=10&MAXFEATURES=9999',
    );
    expect(dupMaxFeatures.status()).toBe(400);
    expect(dupMaxFeatures.headers()['cache-control']).toBe('no-store');

    const sqlLineComment = await request.get(
      '/api/geo/geonext/ows?service=WFS&request=GetFeature&typeName=geonext:mobility_migration&cql_filter=has_data=true--drop',
    );
    expect(sqlLineComment.status()).toBe(400);
    expect(sqlLineComment.headers()['cache-control']).toBe('no-store');

    const sqlBlockComment = await request.get(
      '/api/geo/geonext/ows?service=WFS&request=GetFeature&typeName=geonext:mobility_migration&viewparams=province:ALL/*x*/',
    );
    expect(sqlBlockComment.status()).toBe(400);
    expect(sqlBlockComment.headers()['cache-control']).toBe('no-store');

    const disallowedLayer = await request.get(
      '/api/geo/geonext/wms?service=WMS&request=GetMap&layers=geonext:forbidden_layer',
    );
    expect(disallowedLayer.status()).toBe(403);
    expect(disallowedLayer.headers()['cache-control']).toBe('no-store');

    const bulkGridQuery = await request.get(
      '/api/geo/geonext/ows?service=WFS&request=GetFeature&typeName=geonext:mobility_density_grid&maxFeatures=999',
    );
    expect(bulkGridQuery.status()).toBe(403);
    expect(bulkGridQuery.headers()['cache-control']).toBe('no-store');

    const disallowedPath = await request.get('/api/geo/rest/workspaces');
    expect(disallowedPath.status()).toBe(403);
    expect(disallowedPath.headers()['cache-control']).toBe('no-store');
  });
});

test.describe('PopFlow Thailand map interactions, Grid 100m & Travel OD', () => {
  test('validates and navigates via Coordinate Search', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const searchInput = page.locator('#filter-search');
    await searchInput.click();

    await searchInput.fill('1.3521, 103.8198');
    await expect(
      page.getByText(/พิกัดอยู่นอกขอบเขตประเทศไทย/),
    ).toBeVisible();

    await searchInput.fill('13.7563, 100.5018');
    await expect(
      page.getByText(/พิกัดนี้อยู่นอกพื้นที่ที่มีข้อมูล/),
    ).toBeVisible();

    await searchInput.fill('18.7883, 98.9853');
    const coordOption = page.getByRole('option', {
      name: /ไปยังพิกัด 18\.7883, 98\.9853/,
    });
    await expect(coordOption).toBeVisible();

    const wfsResponse = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.url().includes('INTERSECTS'),
    );
    await coordOption.click();
    const res = await wfsResponse;
    expect(res.ok()).toBe(true);

    await expect(page.getByRole('heading', { name: /^ต\./ })).toBeVisible();
  });

  test('switches to Grid 100m mode, controls Time-Lapse, and opens HotspotDetailCard from Top 10', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.getByRole('button', { name: 'Grid 100 ม.' }).click();
    await page.getByRole('button', { name: 'ลำพูน', exact: true }).click();

    const playBtn = page.getByRole('button', {
      name: 'เล่น Time-Lapse 24 ชั่วโมง',
    });
    const speedBtn = page.getByRole('button', {
      name: 'สลับความเร็ว Time-Lapse',
    });
    const hourSlider = page.locator('#legend-hour-slider');

    await expect(playBtn).toBeVisible();
    await expect(speedBtn).toHaveText('1x');
    await speedBtn.click();
    await expect(speedBtn).toHaveText('2x');

    await hourSlider.fill('12');
    await expect(page.getByText('12:00 น.', { exact: true })).toBeVisible();

    await playBtn.click();
    const pauseBtn = page.getByRole('button', { name: 'หยุดเล่น Time-Lapse' });
    await expect(pauseBtn).toBeVisible();

    // Selecting an hour from the dropdown stops Time-Lapse and updates the slider
    const hourSelect = page.getByRole('combobox', {
      name: 'เลือกชั่วโมงข้อมูล',
    });
    await hourSelect.click();
    await page.getByRole('option', { name: '17:00 น.' }).click();
    await expect(playBtn).toBeVisible();
    await expect(hourSelect).toContainText('17:00 น.');
    await expect(hourSlider).toHaveValue('17');

    // Clicking a slider tick jumps directly to that hour and stops Time-Lapse
    await playBtn.click();
    await expect(pauseBtn).toBeVisible();
    await page.getByRole('button', { name: 'ไปยังเวลา 06:00 น.' }).click();
    await expect(playBtn).toBeVisible();
    await expect(hourSelect).toContainText('06:00 น.');
    await expect(hourSlider).toHaveValue('6');

    // Verify HH:00 tick alignment and clear separation on Desktop (1280x800)
    await assertSliderTicksAlignedAndSeparated(page, {
      expectMinutesSuffix: true,
      restoreHour: 6,
    });

    const topHotspotsRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_density_grid') &&
        res.url().includes('maxFeatures=10'),
    );
    await page.getByRole('button', { name: 'Top 10 อันดับ' }).click();
    const res = await topHotspotsRes;
    expect(res.ok()).toBe(true);

    await expect(
      page.getByRole('heading', { name: 'Top 10 จุดพิกัดหนาแน่นสุด' }),
    ).toBeVisible();

    const firstHotspotBtn = page.getByRole('button', { name: /#1/ }).first();
    await expect(firstHotspotBtn).toBeVisible();
    await firstHotspotBtn.click();

    await expect(
      page.getByText(/ความหนาแน่นระดับ Grid สะสมรายเดือน/),
    ).toBeVisible();
    await expect(page.getByText(/แนวโน้ม 24 ชม\./)).toBeVisible();
  });

  test('loads Travel OD routes, opens RouteDetailCard, and focuses subdistrict', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await waitForInitialMigrationLoad(page);

    const odResponse = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_od_trips'),
    );
    await page.getByRole('button', { name: /2\. การเดินทาง/ }).click();
    const res = await odResponse;
    expect(res.ok()).toBe(true);

    await page.getByRole('button', { name: 'Top 10 อันดับ' }).click();
    await expect(
      page.getByRole('heading', { name: 'Top 10 เส้นทางหนาแน่นสุด' }),
    ).toBeVisible();

    const firstRouteBtn = page
      .getByRole('heading', { name: 'Top 10 เส้นทางหนาแน่นสุด' })
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
      .locator('button')
      .filter({ hasText: '→' })
      .first();
    await expect(firstRouteBtn).toBeVisible();
    await firstRouteBtn.click();

    await expect(
      page.getByText('ปริมาณการเดินทาง', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText(/เที่ยว\/ชั่วโมง/)).toBeVisible();

    const focusBtn = page
      .getByRole('button', { name: /^ดูเส้นเข้า–ออกของ/ })
      .first();
    await expect(focusBtn).toBeVisible();
    await focusBtn.click();

    await expect(page.getByText('โฟกัส:').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'ขาเข้า' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'ขาออก' })).toBeVisible();

    const clearFocusBtn = page.getByRole('button', {
      name: 'ล้างการโฟกัสตำบล',
    });
    await clearFocusBtn.click();
    await expect(clearFocusBtn).toBeHidden();
  });

  test('opens MapContextMenu on canvas right-click and resets view', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await waitForInitialMigrationLoad(page);
    await expect(page.getByText(/\d+ ตำบล/).first()).toBeVisible();

    const canvas = page.locator('.maplibregl-canvas');
    await expect(canvas).toBeVisible();
    const featureInfoRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/wms') &&
        res.url().includes('GetFeatureInfo'),
    );
    await canvas.click({ button: 'right', position: { x: 760, y: 400 } });
    await featureInfoRes;

    const menu = page.getByRole('menu', { name: 'เมนูคลิกขวาบนแผนที่' });
    await expect(menu).toBeVisible();
    await expect(
      menu.getByRole('menuitem', { name: 'ซูมเข้าบริเวณนี้' }),
    ).toBeVisible();
    await expect(
      menu.getByRole('menuitem', { name: /คัดลอกพิกัด/ }),
    ).toBeVisible();
    await expect(
      menu.getByRole('menuitem', { name: 'เปิดใน Google Maps' }),
    ).toBeVisible();

    await menu
      .getByRole('menuitem', { name: 'ล้างการเลือก / รีเซ็ตมุมมอง' })
      .click();
    await expect(menu).toBeHidden();
  });

  test('isolates Grid 100m mode from district cards, compare modals, and context menu compare action', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await waitForInitialMigrationLoad(page);
    await expect(page.getByText(/\d+ ตำบล/).first()).toBeVisible();

    // Open CompareMonthsCard in polygon mode
    const searchInput = page.locator('#filter-search');
    await searchInput.click();
    await searchInput.fill('สุเทพ');
    await page.getByRole('option', { name: /ต\.สุเทพ/ }).first().click();
    await expect(page.getByRole('heading', { name: 'ต.สุเทพ' })).toBeVisible();

    const monthlyRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration_monthly'),
    );
    await page.getByRole('button', { name: /เทียบข้ามเดือน/ }).click();
    await monthlyRes;
    await expect(
      page.getByRole('heading', { name: /เทียบข้ามเดือน • ต\.สุเทพ/ }),
    ).toBeVisible();

    // Switch to Grid 100m mode -> CompareMonthsCard and DistrictDetailCard must close immediately
    await page.getByRole('button', { name: 'Grid 100 ม.' }).click();
    await expect(
      page.getByRole('heading', { name: /เทียบข้ามเดือน • ต\.สุเทพ/ }),
    ).toBeHidden();
    await expect(page.getByRole('heading', { name: /^ต\./ })).toBeHidden();

    // Clicking empty map area in Grid 100m mode must NOT open DistrictDetailCard
    const canvas = page.locator('.maplibregl-canvas');
    const hotspotClickRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/wms') &&
        res.url().includes('GetFeatureInfo') &&
        res.url().includes('mobility_density_grid'),
    );
    await canvas.click({ position: { x: 760, y: 400 } });
    await hotspotClickRes;
    await expect(page.getByRole('heading', { name: /^ต\./ })).toBeHidden();

    // Right-clicking in Grid 100m mode must NOT show district compare action
    await canvas.click({ button: 'right', position: { x: 760, y: 400 } });
    const menu = page.getByRole('menu', { name: 'เมนูคลิกขวาบนแผนที่' });
    await expect(menu).toBeVisible();
    await expect(
      menu.getByRole('menuitem', { name: 'ซูมเข้าบริเวณนี้' }),
    ).toBeVisible();
    await expect(
      menu.getByRole('menuitem', { name: /เปรียบเทียบตำบล|เทียบกับ ต\./ }),
    ).toHaveCount(0);

    await menu
      .getByRole('menuitem', { name: 'ล้างการเลือก / รีเซ็ตมุมมอง' })
      .click();
    await expect(menu).toBeHidden();
  });

  test('allows searching and panning to a subdistrict in Grid 100m mode without opening DistrictDetailCard', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await waitForInitialMigrationLoad(page);

    await page.getByRole('button', { name: 'Grid 100 ม.' }).click();
    const lamphunDistrictsRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.url().includes('LAMPHUN') &&
        res.ok(),
    );
    await page.getByRole('button', { name: 'ลำพูน', exact: true }).click();
    await lamphunDistrictsRes;

    const searchInput = page.locator('#filter-search');
    await searchInput.click();
    await searchInput.fill('เมือง');
    const districtOption = page.getByRole('option', { name: /^ต\./ }).first();
    await expect(districtOption).toBeVisible();
    await districtOption.click();

    await expect(page.getByRole('heading', { name: /^ต\./ })).toBeHidden();
  });

  test('supports searching and focusing ODTrip subdistricts in Lamphun', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await waitForInitialMigrationLoad(page);

    await page.getByRole('button', { name: /2\. การเดินทาง/ }).click();

    const lamphunOdRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_od_trips') &&
        res.url().includes('LAMPHUN') &&
        res.ok(),
    );
    const lamphunDistrictsRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.url().includes('LAMPHUN') &&
        res.ok(),
    );
    await page.getByRole('button', { name: 'ลำพูน', exact: true }).click();
    await Promise.all([lamphunOdRes, lamphunDistrictsRes]);

    const searchInput = page.locator('#filter-search');
    await searchInput.click();
    await searchInput.fill('เมือง');
    const districtOption = page.getByRole('option', { name: /^ต\./ }).first();
    await expect(districtOption).toBeVisible();
    await districtOption.click();

    await expect(
      page.getByRole('button', { name: 'ล้างการโฟกัสตำบล' }),
    ).toBeVisible();
    await expect(page.getByText(/\d+ เส้นทาง/)).toBeVisible();
  });

  test('keeps Time-Lapse advancing after rapid Focus and Fit-Province toggling on Grid 100m', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await waitForInitialMigrationLoad(page);

    await page.getByRole('button', { name: 'Grid 100 ม.' }).click();

    const searchInput = page.locator('#filter-search');
    await searchInput.click();
    await searchInput.fill('18.5707, 99.0447');
    const coordOption = page.getByRole('option', {
      name: /ไปยังพิกัด 18\.5707, 99\.0447/,
    });
    await expect(coordOption).toBeVisible();
    await coordOption.click();

    const focusBtn = page.getByRole('button', {
      name: 'โฟกัสตำแหน่งนี้บนแผนที่',
    });
    const fitProvinceBtn = page.getByRole('button', {
      name: 'ซูมกลับพอดีจังหวัด',
    });
    await expect(focusBtn).toBeVisible({ timeout: 10_000 });
    await expect(fitProvinceBtn).toBeVisible();

    const playBtn = page.getByRole('button', {
      name: 'เล่น Time-Lapse 24 ชั่วโมง',
    });
    const pauseBtn = page.getByRole('button', { name: 'หยุดเล่น Time-Lapse' });
    const hourSlider = page.locator('#legend-hour-slider');

    await playBtn.click();
    await expect(pauseBtn).toBeVisible();
    const hourBeforeBurst = Number(await hourSlider.inputValue());

    // Rapidly alternate Fit Province <-> Focus continuously (~3s across 6 rounds)
    for (let i = 0; i < 6; i += 1) {
      await fitProvinceBtn.click();
      await page.waitForTimeout(250);
      await focusBtn.click();
      await page.waitForTimeout(250);
    }

    // Time-Lapse must keep ticking even DURING continuous zoom/pan toggling
    await expect(pauseBtn).toBeVisible();
    const hourAfterBurst = Number(await hourSlider.inputValue());
    const ticksDuringBurst = (hourAfterBurst - hourBeforeBurst + 24) % 24;
    expect(ticksDuringBurst).toBeGreaterThanOrEqual(1);

    // And must continue advancing at least 2 more ticks after stopping clicks
    await expect
      .poll(
        async () => {
          const current = Number(await hourSlider.inputValue());
          return (current - hourAfterBurst + 24) % 24;
        },
        { timeout: 10_000, intervals: [300] },
      )
      .toBeGreaterThanOrEqual(2);

    await expect(pauseBtn).toBeVisible();
  });

  test('shows anti-flicker Time-Lapse Sync Badge in TH/EN during slow WMS frames without shifting slider layout', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await waitForInitialMigrationLoad(page);

    await page.getByRole('button', { name: 'Grid 100 ม.' }).click();
    await page.getByRole('button', { name: 'ลำพูน', exact: true }).click();

    const syncBadge = page.locator('[data-slot="timelapse-sync-badge"]');
    const hourSlider = page.locator('#legend-hour-slider');
    const playBtn = page.getByRole('button', {
      name: 'เล่น Time-Lapse 24 ชั่วโมง',
    });
    const speedBtn = page.getByRole('button', {
      name: 'สลับความเร็ว Time-Lapse',
    });

    await expect(playBtn).toBeVisible();
    await expect(syncBadge).toHaveAttribute('data-visible', 'false');

    const sliderBoxBefore = await hourSlider.boundingBox();
    expect(sliderBoxBefore).not.toBeNull();

    // Use a deterministic gate so delayed Grid WMS tiles stay in-flight until we assert the Sync Badge
    let releaseGate: (() => void) | null = null;
    let gatePromise: Promise<void> | null = null;
    const armGate = () => {
      gatePromise = new Promise<void>((resolve) => {
        releaseGate = resolve;
      });
    };
    const openGate = () => {
      releaseGate?.();
      releaseGate = null;
      gatePromise = null;
    };

    await page.route('**/api/geo/geonext/wms**', async (route) => {
      if (gatePromise && route.request().url().includes('mobility_density_grid')) {
        await gatePromise;
      }
      await route.continue();
    });

    await speedBtn.click();
    await expect(speedBtn).toHaveText('2x');
    armGate();
    await playBtn.click();

    // Badge must appear in Thai during slow frame sync without shifting slider geometry
    await expect(syncBadge).toHaveAttribute('data-visible', 'true', {
      timeout: 5000,
    });
    await expect(syncBadge).toContainText('กำลังซิงก์ภาพ...');

    const sliderBoxDuring = await hourSlider.boundingBox();
    expect(sliderBoxDuring).not.toBeNull();
    if (sliderBoxBefore && sliderBoxDuring) {
      expect(Math.abs(sliderBoxDuring.x - sliderBoxBefore.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(sliderBoxDuring.y - sliderBoxBefore.y)).toBeLessThanOrEqual(1);
      expect(
        Math.abs(sliderBoxDuring.width - sliderBoxBefore.width),
      ).toBeLessThanOrEqual(1);
    }

    // Release delayed tiles -> badge must clear cleanly
    openGate();
    await expect(syncBadge).toHaveAttribute('data-visible', 'false', {
      timeout: 5000,
    });

    // Switch to EN and verify bilingual Sync Badge label
    await page
      .getByRole('group', { name: 'สลับภาษา' })
      .getByRole('button', { name: 'en', exact: true })
      .click();
    armGate();
    await expect(syncBadge).toHaveAttribute('data-visible', 'true', {
      timeout: 5000,
    });
    await expect(syncBadge).toContainText('Syncing frame...');

    openGate();
    await expect(syncBadge).toHaveAttribute('data-visible', 'false', {
      timeout: 5000,
    });

    await page.unroute('**/api/geo/geonext/wms**');
  });

  test('stacks loadingHotspots and backToTarget pills vertically with zero overlap on Desktop (1280x720) and Mobile (390x844, 667x375)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const intersectionArea = (
      a: { x: number; y: number; width: number; height: number },
      b: { x: number; y: number; width: number; height: number },
    ) => {
      const ix = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
      const iy = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
      return ix * iy;
    };

    const viewports = [
      { width: 1280, height: 720, isMobile: false, isPortrait: false },
      { width: 390, height: 844, isMobile: true, isPortrait: true },
      { width: 360, height: 800, isMobile: true, isPortrait: true },
      { width: 667, height: 375, isMobile: true, isPortrait: false },
    ] as const;

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await waitForInitialMigrationLoad(page);

      if (vp.isMobile) {
        await page.getByRole('button', { name: /ตัวกรอง|Filters/ }).first().click();
      }

      // Switch to Lamphun (51) and Grid 100m, then search coordinate 18.5707, 99.0447
      await page.getByRole('button', { name: 'ลำพูน', exact: true }).click();
      if (vp.isMobile) {
        await page.getByRole('button', { name: /ตัวกรอง|Filters/ }).first().click();
      }
      await page.getByRole('button', { name: /Grid 100 ม\.|100m Grid/i }).click();
      const searchInput = page.locator('#filter-search');
      await searchInput.fill('18.5707, 99.0447');
      await searchInput.press('Enter');

      // Wait for HotspotDetailCard to open
      await expect(
        page.getByRole('button', { name: /โฟกัสตำแหน่งนี้บนแผนที่|Focus on map/i }).first(),
      ).toBeVisible({ timeout: 10000 });
      await page.waitForTimeout(350);

      // Gate Grid 100m WMS tiles so loadingHotspots stays visible while we pan off-target
      let releaseGate: (() => void) | null = null;
      let gatePromise: Promise<void> | null = null;
      const armGate = () => {
        gatePromise = new Promise<void>((resolve) => {
          releaseGate = resolve;
        });
      };
      const openGate = () => {
        releaseGate?.();
        releaseGate = null;
        gatePromise = null;
      };

      await page.route('**/api/geo/geonext/wms**', async (route) => {
        if (
          gatePromise &&
          route.request().url().includes('mobility_density_grid')
        ) {
          await gatePromise;
        }
        await route.continue().catch(() => {});
      });

      armGate();

      // Pan away from the Grid 100m target so both loadingHotspots and backToTarget render together
      const startX = Math.round(vp.width * (vp.isMobile ? 0.85 : 0.58));
      const startY = Math.round(vp.height * (vp.isMobile ? 0.36 : 0.52));
      const endX = Math.round(vp.width * (vp.isMobile ? 0.12 : 0.32));
      const endY = Math.round(vp.height * (vp.isMobile ? 0.12 : 0.25));
      for (let i = 0; i < 6; i++) {
        await page.mouse.move(startX, startY);
        await page.mouse.down();
        await page.mouse.move(endX, endY, { steps: 6 });
        await page.mouse.up();
        await page.waitForTimeout(70);
      }

      const loadingPill = page.locator('[data-slot="map-loading-pill"]');
      const backToPill = page.locator('[data-slot="map-back-to-pill"]');

      await expect(
        loadingPill,
        `${vp.width}x${vp.height} loadingHotspots pill visible`,
      ).toBeVisible({ timeout: 6000 });
      await expect(
        backToPill,
        `${vp.width}x${vp.height} backToTarget pill visible`,
      ).toBeVisible({ timeout: 6000 });

      const loadingBox = await loadingPill.boundingBox();
      const backToBox = await backToPill.boundingBox();
      expect(loadingBox).not.toBeNull();
      expect(backToBox).not.toBeNull();

      if (loadingBox && backToBox) {
        // Zero overlap between backToTarget and loadingHotspots
        expect(
          intersectionArea(loadingBox, backToBox),
          `${vp.width}x${vp.height} loading vs backTo overlap`,
        ).toBe(0);
        // Anti-moving-target ordering: interactive backTo sits strictly ABOVE transient loader
        expect(loadingBox.y).toBeGreaterThanOrEqual(
          backToBox.y + backToBox.height - 0.5,
        );
        // Both inside viewport
        for (const [label, box] of [
          ['loadingPill', loadingBox],
          ['backToPill', backToBox],
        ] as const) {
          expect(box.x, `${vp.width}x${vp.height} ${label} left`).toBeGreaterThanOrEqual(0);
          expect(box.y, `${vp.width}x${vp.height} ${label} top`).toBeGreaterThanOrEqual(0);
          expect(
            box.x + box.width,
            `${vp.width}x${vp.height} ${label} right`,
          ).toBeLessThanOrEqual(vp.width + 0.5);
          expect(
            box.y + box.height,
            `${vp.width}x${vp.height} ${label} bottom`,
          ).toBeLessThanOrEqual(vp.height + 0.5);
        }

        // On Mobile, neither pill may overlap MobileTopBar; on Portrait, verify >= 8px safe-lane clearance from Top 10 and Zoom/Compass
        if (vp.isMobile) {
          const topBarBox = await page
            .locator('[data-slot="mobile-top-bar"]')
            .boundingBox();
          expect(topBarBox).not.toBeNull();
          if (topBarBox) {
            expect(
              intersectionArea(loadingBox, topBarBox),
              `${vp.width}x${vp.height} loading vs MobileTopBar overlap`,
            ).toBe(0);
            expect(
              intersectionArea(backToBox, topBarBox),
              `${vp.width}x${vp.height} backTo vs MobileTopBar overlap`,
            ).toBe(0);
          }

          if (vp.isPortrait) {
            const top10Box = await page
              .getByRole('button', { name: /Top 10/i })
              .first()
              .boundingBox();
            const ctrlBox = await page
              .locator('.maplibregl-ctrl-top-right')
              .boundingBox();
            expect(top10Box).not.toBeNull();
            expect(ctrlBox).not.toBeNull();
            if (top10Box && ctrlBox) {
              expect(
                backToBox.x - (top10Box.x + top10Box.width),
                `${vp.width}x${vp.height} backTo left gap from Top 10`,
              ).toBeGreaterThanOrEqual(8);
              expect(
                ctrlBox.x - (backToBox.x + backToBox.width),
                `${vp.width}x${vp.height} backTo right gap from map controls`,
              ).toBeGreaterThanOrEqual(8);
            }

            // Concise Mobile 100m Grid label must NOT be truncated in TH or EN
            const assertNoTruncation = async (langLabel: string) => {
              const metrics = await backToPill
                .locator('span.truncate')
                .evaluate((el) => ({
                  scrollWidth: el.scrollWidth,
                  clientWidth: el.clientWidth,
                  text: el.textContent ?? '',
                }));
              expect(
                metrics.scrollWidth,
                `${vp.width}x${vp.height} [${langLabel}] "${metrics.text}" truncated`,
              ).toBeLessThanOrEqual(metrics.clientWidth + 1);
            };
            await assertNoTruncation('TH');

            // Toggle to EN and verify concise EN label is also not truncated
            await page
              .getByRole('group', { name: /สลับภาษา|Switch language/i })
              .getByRole('button', { name: 'en', exact: true })
              .click();
            await expect(backToPill).toContainText('Back to 100m Grid');
            await assertNoTruncation('EN');
            // Restore TH for subsequent checks
            await page
              .getByRole('group', { name: /สลับภาษา|Switch language/i })
              .getByRole('button', { name: 'th', exact: true })
              .click();
          }
        }
      }

      const backToYBefore = backToBox?.y ?? 0;

      // Release WMS gate -> loadingHotspots disappears cleanly while backToTarget stays stationary (<= 1px drift)
      openGate();
      await expect(
        loadingPill,
        `${vp.width}x${vp.height} loadingHotspots pill disappears after WMS gate releases`,
      ).toBeHidden({ timeout: 6000 });

      const backToBoxAfter = await backToPill.boundingBox();
      expect(backToBoxAfter).not.toBeNull();
      if (backToBoxAfter) {
        expect(
          Math.abs(backToBoxAfter.y - backToYBefore),
          `${vp.width}x${vp.height} backToTarget Y drift after loadingHotspots disappears`,
        ).toBeLessThanOrEqual(1);
      }

      await page.unroute('**/api/geo/geonext/wms**');
    }

    expect(pageErrors).toEqual([]);
  });
});
