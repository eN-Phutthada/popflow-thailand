import { expect, test } from '@playwright/test';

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
    const dupTypeName = await request.get(
      '/api/geo/geonext/ows?service=WFS&request=GetFeature&typeName=geonext:thailand_provinces&TYPENAME=geonext:mobility_density_grid',
    );
    expect(dupTypeName.status()).toBe(400);

    const dupMaxFeatures = await request.get(
      '/api/geo/geonext/ows?service=WFS&request=GetFeature&typeName=geonext:mobility_density_grid&maxFeatures=10&MAXFEATURES=9999',
    );
    expect(dupMaxFeatures.status()).toBe(400);

    const sqlLineComment = await request.get(
      '/api/geo/geonext/ows?service=WFS&request=GetFeature&typeName=geonext:mobility_migration&cql_filter=has_data=true--drop',
    );
    expect(sqlLineComment.status()).toBe(400);

    const sqlBlockComment = await request.get(
      '/api/geo/geonext/ows?service=WFS&request=GetFeature&typeName=geonext:mobility_migration&viewparams=province:ALL/*x*/',
    );
    expect(sqlBlockComment.status()).toBe(400);

    const disallowedLayer = await request.get(
      '/api/geo/geonext/wms?service=WMS&request=GetMap&layers=geonext:forbidden_layer',
    );
    expect(disallowedLayer.status()).toBe(403);

    const bulkGridQuery = await request.get(
      '/api/geo/geonext/ows?service=WFS&request=GetFeature&typeName=geonext:mobility_density_grid&maxFeatures=999',
    );
    expect(bulkGridQuery.status()).toBe(403);

    const disallowedPath = await request.get('/api/geo/rest/workspaces');
    expect(disallowedPath.status()).toBe(403);
  });
});

test.describe('PopFlow Thailand core interactive flows', () => {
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
    await pauseBtn.click();
    await expect(playBtn).toBeVisible();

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

    const firstHotspotBtn = page
      .getByRole('button', { name: /#1/ })
      .first();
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
    const initialLoadRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/');
    await initialLoadRes;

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
      .locator('xpath=ancestor::div[contains(@class,"md:rounded-2xl")][1]')
      .locator('button')
      .filter({ hasText: '→' })
      .first();
    await expect(firstRouteBtn).toBeVisible();
    await firstRouteBtn.click();

    await expect(
      page.getByText('ปริมาณการเดินทาง (ตามตัวกรอง)'),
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

  test('supports Compare 2 Subdistricts and Compare Months workflows', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const searchInput = page.locator('#filter-search');
    await searchInput.click();
    await searchInput.fill('สุเทพ');
    await page.getByRole('option', { name: /ต\.สุเทพ/ }).first().click();

    await expect(page.getByRole('heading', { name: 'ต.สุเทพ' })).toBeVisible();

    // Compare 2 Subdistricts
    await page.getByRole('button', { name: /เทียบกับตำบลอื่น/ }).click();
    await expect(
      page.getByRole('heading', { name: 'เปรียบเทียบ 2 ตำบล' }),
    ).toBeVisible();

    const secondarySelect = page.locator('#compare-secondary-district');
    const secondOptionVal = await secondarySelect
      .locator('option')
      .nth(1)
      .getAttribute('value');
    expect(secondOptionVal).toBeTruthy();
    await secondarySelect.selectOption(secondOptionVal!);

    await expect(page.getByText('ความหนาแน่น (คน/ตร.กม.)')).toBeVisible();
    await page.getByRole('button', { name: 'ปิดโหมดเปรียบเทียบ' }).click();
    await expect(
      page.getByRole('heading', { name: 'เปรียบเทียบ 2 ตำบล' }),
    ).toBeHidden();

    // Compare Months
    await searchInput.click();
    await searchInput.fill('สุเทพ');
    await page.getByRole('option', { name: /ต\.สุเทพ/ }).first().click();

    const monthlyRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration_monthly'),
    );
    await page.getByRole('button', { name: /เทียบข้ามเดือน/ }).click();
    const res = await monthlyRes;
    expect(res.ok()).toBe(true);

    await expect(
      page.getByRole('heading', { name: /เทียบข้ามเดือน • ต\.สุเทพ/ }),
    ).toBeVisible();
    await expect(page.locator('#compare-month-a')).toBeVisible();
    await expect(page.locator('#compare-month-b')).toBeVisible();
    await expect(page.getByText('ประชากร (ตามตัวกรอง)')).toBeVisible();

    await page
      .getByRole('button', { name: 'ปิดการเปรียบเทียบข้ามเดือน' })
      .click();
    await expect(
      page.getByRole('heading', { name: /เทียบข้ามเดือน • ต\.สุเทพ/ }),
    ).toBeHidden();
  });

  test('opens MapContextMenu on canvas right-click and resets view', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    const initialLoadRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/');
    await initialLoadRes;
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
    const initialLoadRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/');
    await initialLoadRes;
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
    const initialLoadRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/');
    await initialLoadRes;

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
    const initialLoadRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/');
    await initialLoadRes;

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

  test('clears district cards, compare modals, search query, and OD focus when switching provinces', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    const initialLoadRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/');
    await initialLoadRes;

    // Open CompareMonthsCard and populate search in Chiang Mai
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

    // Switch province -> CompareMonthsCard, DistrictDetailCard, and search input must reset
    const roiEtRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.url().includes('ROI') &&
        res.ok(),
    );
    await page.getByRole('button', { name: 'ร้อยเอ็ด', exact: true }).click();
    await roiEtRes;

    await expect(
      page.getByRole('heading', { name: /เทียบข้ามเดือน/ }),
    ).toBeHidden();
    await expect(page.getByRole('heading', { name: /^ต\./ })).toBeHidden();
    await expect(searchInput).toHaveValue('');

    // Switch to Travel tab, focus a Roi Et subdistrict, then switch to Lamphun -> focus & route card must reset
    const roiEtOdRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_od_trips') &&
        res.url().includes('ROI') &&
        res.ok(),
    );
    await page.getByRole('button', { name: /2\. การเดินทาง/ }).click();
    await roiEtOdRes;

    await page.getByRole('button', { name: 'Top 10 อันดับ' }).click();
    const firstRouteBtn = page
      .getByRole('heading', { name: 'Top 10 เส้นทางหนาแน่นสุด' })
      .locator('xpath=ancestor::div[contains(@class,"md:rounded-2xl")][1]')
      .locator('button')
      .filter({ hasText: '→' })
      .first();
    await firstRouteBtn.click();
    await page.getByRole('button', { name: /^ดูเส้นเข้า–ออกของ/ }).first().click();
    await expect(
      page.getByRole('button', { name: 'ล้างการโฟกัสตำบล' }),
    ).toBeVisible();

    const lamphunOdRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_od_trips') &&
        res.url().includes('LAMPHUN') &&
        res.ok(),
    );
    await page.getByRole('button', { name: 'ลำพูน', exact: true }).click();
    await lamphunOdRes;

    await expect(
      page.getByRole('button', { name: 'ล้างการโฟกัสตำบล' }),
    ).toBeHidden();
    await expect(
      page.getByText('ปริมาณการเดินทาง (ตามตัวกรอง)'),
    ).toBeHidden();
  });
});
