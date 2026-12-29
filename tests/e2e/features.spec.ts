import { expect, test, type Page } from '@playwright/test';

async function assertSliderTicksAlignedAndSeparated(
  page: Page,
  options: { expectMinutesSuffix: boolean; restoreHour?: number },
) {
  const { expectMinutesSuffix, restoreHour } = options;
  const hourSlider = page.locator('#legend-hour-slider');
  const sliderBox = await hourSlider.boundingBox();
  expect(sliderBox).not.toBeNull();

  const thumbPx = await page.evaluate(() => {
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of Array.from(rules)) {
        if (
          rule instanceof CSSStyleRule &&
          rule.selectorText.includes('.modern-range::-webkit-slider-thumb')
        ) {
          const w = parseFloat(rule.style.width);
          if (Number.isFinite(w) && w > 0) return w;
        }
      }
    }
    return 16;
  });
  expect(thumbPx).toBe(16);

  const ticks = [
    { hour: 0, text: '00', ariaName: 'ไปยังเวลา 00:00 น.', title: '00:00 น.' },
    { hour: 6, text: '06', ariaName: 'ไปยังเวลา 06:00 น.', title: '06:00 น.' },
    { hour: 12, text: '12', ariaName: 'ไปยังเวลา 12:00 น.', title: '12:00 น.' },
    { hour: 18, text: '18', ariaName: 'ไปยังเวลา 18:00 น.', title: '18:00 น.' },
    { hour: 23, text: '23', ariaName: 'ไปยังเวลา 23:00 น.', title: '23:00 น.' },
  ] as const;

  const boxes = [];
  for (const tick of ticks) {
    const btn = page.getByRole('button', { name: tick.ariaName });
    const expectedText = expectMinutesSuffix ? `${tick.text}:00` : tick.text;
    const visibleText = await btn.evaluate((el) =>
      (el as HTMLElement).innerText.trim(),
    );
    expect(visibleText).toBe(expectedText);
    await expect(btn).toHaveAttribute('title', tick.title);
    const box = await btn.boundingBox();
    expect(box).not.toBeNull();
    boxes.push(box!);
  }

  if (sliderBox) {
    // Edge labels stay within slider bounds
    expect(boxes[0].x).toBeGreaterThanOrEqual(sliderBox.x - 1);
    expect(boxes[4].x + boxes[4].width).toBeLessThanOrEqual(
      sliderBox.x + sliderBox.width + 1,
    );
    // Clear horizontal separation between every adjacent pair
    for (let i = 0; i < boxes.length - 1; i++) {
      expect(boxes[i].x + boxes[i].width).toBeLessThanOrEqual(
        boxes[i + 1].x - 4,
      );
    }

    // Slide to 6, 12, 18 and assert tick center matches slider thumb center within 2px
    for (const tick of ticks.slice(1, 4)) {
      await hourSlider.fill(String(tick.hour));
      await expect(hourSlider).toHaveValue(String(tick.hour));
      const activeBox = await page
        .getByRole('button', { name: tick.ariaName })
        .boundingBox();
      expect(activeBox).not.toBeNull();
      if (activeBox) {
        const expectedThumbCenterX =
          sliderBox.x +
          thumbPx / 2 +
          (tick.hour / 23) * (sliderBox.width - thumbPx);
        const tickCenterX = activeBox.x + activeBox.width / 2;
        expect(Math.abs(tickCenterX - expectedThumbCenterX)).toBeLessThanOrEqual(
          2,
        );
      }
    }

    if (restoreHour !== undefined) {
      await hourSlider.fill(String(restoreHour));
    }
  }
}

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
    await expect(secondarySelect).toBeVisible();
    await secondarySelect.click();
    const firstOption = page.getByRole('option').first();
    await expect(firstOption).toBeVisible();
    await firstOption.click();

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
    await expect(
      page.getByText('ประชากรในพื้นที่', { exact: true }),
    ).toBeVisible();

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

  for (const vp of [
    { width: 844, height: 390 },
    { width: 667, height: 375 },
  ]) {
    test(`keeps RouteDetailCard, Time-Lapse ticks, and SecondaryFilterPanel overlap-free on ${vp.width}x${vp.height}`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize(vp);
      const initialLoadRes = page.waitForResponse(
        (res) =>
          res.url().includes('/api/geo/geonext/ows') &&
          res.url().includes('mobility_migration') &&
          res.ok(),
      );
      await page.goto('/');
      await initialLoadRes;

      const odRes = page.waitForResponse(
        (res) =>
          res.url().includes('/api/geo/geonext/ows') &&
          res.url().includes('mobility_od_trips') &&
          res.ok(),
      );
      await page.getByRole('button', { name: /2\. เดินทาง|2\. การเดินทาง/ }).click();
      await odRes;

      // 1. Time-Lapse tick labels must show compact HH on short viewports, align to thumb center (<=2px), and have clear separation
      await assertSliderTicksAlignedAndSeparated(page, {
        expectMinutesSuffix: false,
        restoreHour: 8,
      });

      const legendBox = await page
        .locator('[data-slot="mobile-legend-bar"]')
        .boundingBox();
      expect(legendBox).not.toBeNull();
      if (legendBox) {
        expect(legendBox.y + legendBox.height).toBeLessThanOrEqual(vp.height);
      }

      // 2. RouteDetailCard inside left-side MobileBottomSheet must not overlap Time-Lapse/Legend and close button must work
      await page.getByRole('button', { name: 'Top 10 อันดับ' }).click();
      const firstRouteBtn = page
        .locator('[data-slot="mobile-bottom-sheet"]')
        .locator('button')
        .filter({ hasText: '→' })
        .first();
      await expect(firstRouteBtn).toBeVisible();
      await firstRouteBtn.click();

      const routeSheet = page.locator('[data-slot="mobile-bottom-sheet"]');
      await expect(
        routeSheet.getByText('ปริมาณการเดินทาง', { exact: true }),
      ).toBeVisible();
      const routeCardBox = await routeSheet.boundingBox();
      expect(routeCardBox).not.toBeNull();
      if (routeCardBox && legendBox) {
        expect(routeCardBox.y).toBeGreaterThanOrEqual(0);
        expect(routeCardBox.y + routeCardBox.height).toBeLessThanOrEqual(
          vp.height,
        );
        expect(routeCardBox.x + routeCardBox.width).toBeLessThanOrEqual(
          legendBox.x + 1,
        );
      }

      const closeRouteBtn = page.getByRole('button', {
        name: 'ปิดรายละเอียดเส้นทาง',
      });
      await expect(closeRouteBtn).toBeVisible();
      await closeRouteBtn.click();
      await expect(routeSheet).toBeHidden();

      // 3. Unified Mobile Filter Sheet + More Filters must stay within viewport and not overlap Play button / Legend
      await page.getByRole('button', { name: /ตัวกรอง/ }).click();
      await page.getByRole('button', { name: 'ตัวกรองเพิ่มเติม' }).click();

      const filterSheet = page.locator('[data-slot="mobile-bottom-sheet"]');
      const playBtn = page.getByRole('button', {
        name: 'เล่น Time-Lapse 24 ชั่วโมง',
      });

      const filterBox = await filterSheet.boundingBox();
      const playBox = await playBtn.boundingBox();

      expect(filterBox).not.toBeNull();
      expect(playBox).not.toBeNull();

      // Sheet must clip inner scroll body cleanly so all 4 corners remain rounded
      const style = await filterSheet.evaluate((el) => {
        const cs = window.getComputedStyle(el);
        return {
          overflowX: cs.overflowX,
          overflowY: cs.overflowY,
          tl: cs.borderTopLeftRadius,
          tr: cs.borderTopRightRadius,
          bl: cs.borderBottomLeftRadius,
          br: cs.borderBottomRightRadius,
        };
      });
      expect(style.overflowX).toBe('hidden');
      expect(style.overflowY).toBe('hidden');
      expect(style.tl).toBe(style.tr);
      expect(style.tl).toBe(style.bl);
      expect(style.tl).toBe(style.br);
      expect(parseFloat(style.tl)).toBeGreaterThanOrEqual(16);

      const body = filterSheet.locator('.overflow-y-auto').first();
      await expect(body).toBeVisible();
      await body.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await expect(filterSheet.getByText('ค้นหาและตัวกรอง')).toBeVisible();
      await expect(
        filterSheet.getByText('ตัวกรองเพิ่มเติม', { exact: true }),
      ).toBeVisible();

      if (filterBox && playBox && legendBox) {
        expect(filterBox.y + filterBox.height).toBeLessThanOrEqual(vp.height);
        const overlapsLegend =
          filterBox.x < legendBox.x + legendBox.width &&
          filterBox.x + filterBox.width > legendBox.x &&
          filterBox.y < legendBox.y + legendBox.height &&
          filterBox.y + filterBox.height > legendBox.y;
        expect(overlapsLegend).toBe(false);
        expect(filterBox.x + filterBox.width).toBeLessThanOrEqual(
          playBox.x + 1,
        );
      }
    });
  }

  test('keeps Basemap switcher and SecondaryFilterPanel separated from MapLegend on Mobile Portrait (390x844)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const legendEl = page.locator('[data-slot="mobile-legend-bar"]');
    const basemapEl = page.locator('[data-slot="mobile-basemap-control"]');
    const tabBarEl = page.locator('[data-slot="mobile-bottom-tab-bar"]');

    const legendBox = await legendEl.boundingBox();
    const basemapBox = await basemapEl.boundingBox();
    const tabBarBox = await tabBarEl.boundingBox();

    expect(legendBox).not.toBeNull();
    expect(basemapBox).not.toBeNull();
    expect(tabBarBox).not.toBeNull();
    if (legendBox && basemapBox && tabBarBox) {
      expect(basemapBox.y + basemapBox.height).toBeLessThanOrEqual(
        legendBox.y - 2,
      );
      expect(legendBox.y + legendBox.height).toBeLessThanOrEqual(
        tabBarBox.y + 1,
      );
    }

    await page.getByRole('button', { name: /ตัวกรอง/ }).click();
    await page.getByRole('button', { name: 'ตัวกรองเพิ่มเติม' }).click();

    const sheetEl = page.locator('[data-slot="mobile-bottom-sheet"]');
    await expect(
      sheetEl.getByText('ตัวกรองเพิ่มเติม', { exact: true }),
    ).toBeVisible();
    const sheetBox = await sheetEl.boundingBox();
    expect(sheetBox).not.toBeNull();
    if (sheetBox && tabBarBox) {
      expect(sheetBox.y + sheetBox.height).toBeLessThanOrEqual(tabBarBox.y + 2);
    }
    // Legend bar hides cleanly behind half-snap sheet so there is zero visual collision
    await expect(legendEl).toHaveCSS('opacity', '0');
  });

  test('switches TH <-> EN live without reloading the map and translates shell, search, cards, ranking, and modal', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });

    const pageErrors: string[] = [];
    const hydrationWarnings: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('console', (msg) => {
      if (/hydrat|did not match/i.test(msg.text())) {
        hydrationWarnings.push(msg.text());
      }
    });

    const initialLoadRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/');
    await initialLoadRes;

    // Mark the live WebGL canvas so we can prove language switching never remounts MapLibre
    await page.locator('canvas').first().evaluate((el) => {
      el.setAttribute('data-e2e-map-instance', 'alive');
    });

    const searchInput = page.locator('#filter-search');
    await searchInput.click();
    await searchInput.fill('สุเทพ');
    await page.getByRole('option', { name: /ต\.สุเทพ/ }).first().click();
    await expect(page.getByRole('heading', { name: 'ต.สุเทพ' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'th');

    const assertSplitChipsIntegrity = async (locale: 'th' | 'en') => {
      const title = locale === 'th' ? 'ตัวกรองเพิ่มเติม' : 'More Filters';
      const groupHeaders =
        locale === 'th'
          ? ['เพศ', 'ช่วงอายุ', 'ระดับกำลังซื้อ']
          : ['Gender', 'Age Group', 'Purchasing Power'];
      const secondaryCard = page
        .getByText(title, { exact: true })
        .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
      await expect(secondaryCard).toBeVisible();

      const report = await secondaryCard.evaluate((card, headers) => {
        const rectsIntersect = (a: DOMRect, b: DOMRect) =>
          a.left < b.right - 0.5 &&
          a.right > b.left + 0.5 &&
          a.top < b.bottom - 0.5 &&
          a.bottom > b.top + 0.5;

        const headerRects = headers.map((h) => {
          const el = Array.from(card.querySelectorAll('span')).find(
            (s) => s.textContent?.trim() === h,
          );
          return {
            header: h,
            rect: el ? el.getBoundingClientRect() : null,
          };
        });

        const labels = Array.from(card.querySelectorAll('label'));
        const chips = labels.map((label) => {
          const textSpan = label.querySelector('span:last-of-type');
          const onlyBtn = label.parentElement?.querySelector('button');
          const labelRect = label.getBoundingClientRect();
          const btnRect = onlyBtn ? onlyBtn.getBoundingClientRect() : null;
          return {
            text: textSpan?.textContent?.trim() ?? '',
            labelTruncated: textSpan
              ? textSpan.scrollWidth > textSpan.clientWidth
              : true,
            btnTruncated: onlyBtn
              ? onlyBtn.scrollWidth > onlyBtn.clientWidth
              : true,
            overlapsLabel: btnRect ? rectsIntersect(labelRect, btnRect) : true,
            overlapsHeader: btnRect
              ? headerRects.some(
                  (h) => h.rect !== null && rectsIntersect(h.rect, btnRect),
                )
              : true,
          };
        });

        return {
          foundHeaders: headerRects.filter((h) => h.rect !== null).length,
          chips,
        };
      }, groupHeaders);

      expect(report.foundHeaders).toBe(3);
      expect(report.chips).toHaveLength(12);
      for (const chip of report.chips) {
        expect(chip.labelTruncated, `${locale} chip "${chip.text}" truncated`).toBe(false);
        expect(chip.btnTruncated, `${locale} Only button for "${chip.text}" truncated`).toBe(false);
        expect(chip.overlapsLabel, `${locale} Only button overlaps "${chip.text}" label`).toBe(false);
        expect(chip.overlapsHeader, `${locale} Only button overlaps group header near "${chip.text}"`).toBe(false);
      }
    };

    // TH More Filters: verify all 12 split chips have zero truncation and zero overlap
    await page.getByRole('button', { name: 'ตัวกรองเพิ่มเติม', exact: true }).click();
    await assertSplitChipsIntegrity('th');
    await page.getByRole('button', { name: 'ปิดตัวกรองเพิ่มเติม', exact: true }).click();

    // Switch TH -> EN live and verify bilingual map label WMS tiles switch to env=lang:en
    const enLabelsRes = page.waitForResponse((res) => {
      const decoded = decodeURIComponent(res.url());
      return (
        decoded.includes('/api/geo/geonext/wms') &&
        decoded.includes('geonext:labels') &&
        decoded.includes('env=lang:en') &&
        res.ok()
      );
    });
    await page
      .getByRole('group', { name: 'สลับภาษา' })
      .getByRole('button', { name: 'en', exact: true })
      .click();
    await enLabelsRes;

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page).toHaveTitle(/Population & Mobility Map/);
    await expect(page.locator('canvas').first()).toHaveAttribute(
      'data-e2e-map-instance',
      'alive',
    );

    // Brand title must not truncate on Desktop
    const brandTruncated = await page
      .getByText('PopFlow Thailand', { exact: true })
      .evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(brandTruncated).toBe(false);

    // Shell, Legend, and open DistrictDetailCard translate immediately
    await expect(page.getByText('Search & Filters')).toBeVisible();
    await expect(page.getByText('Present Population (people)')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Suthep', exact: true }),
    ).toBeVisible();
    await expect(page.getByText('12-Month Trend', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Compare Subdistrict' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Compare Months' }),
    ).toBeVisible();

    // Desktop Legend and Basemap switcher share the same bottom-3 baseline
    const desktopLegendBox = await page
      .getByText('Present Population (people)')
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
      .boundingBox();
    const desktopBasemapBox = await page
      .getByText('Basemap', { exact: true })
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
      .boundingBox();
    expect(desktopLegendBox).not.toBeNull();
    expect(desktopBasemapBox).not.toBeNull();
    if (desktopLegendBox && desktopBasemapBox) {
      expect(
        Math.abs(
          desktopLegendBox.y +
            desktopLegendBox.height -
            (desktopBasemapBox.y + desktopBasemapBox.height),
        ),
      ).toBeLessThanOrEqual(2);
    }

    // Data Dictionary modal translates in EN
    await page.getByRole('button', { name: 'About data and sources' }).click();
    await expect(
      page.getByRole('heading', { name: 'Data Sources & Dictionary' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Close data dictionary' }).click();

    // RankingPanel translates in EN and highlights the currently selected subdistrict
    await page.getByRole('button', { name: 'Top 10 Ranking' }).click();
    await expect(
      page.getByRole('heading', { name: 'Top 10 Subdistricts' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Top 10 Subdistricts' }).locator('..').getByText(/Chiang Mai.*people/),
    ).toBeVisible();
    await expect(
      page.locator('button[aria-current="true"]', { hasText: 'Suthep' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Close Top 10 ranking' }).click();

    // EN More Filters: verify all 12 split chips (no truncation/overlap) and 1-click isolation
    await page.getByRole('button', { name: 'More filters', exact: true }).click();
    await expect(page.getByText('All included').first()).toBeVisible();
    await assertSplitChipsIntegrity('en');

    const age18Label = page.locator('label', { hasText: '18–25' });
    const age18Chip = age18Label.locator('..');
    const onlyAge18Btn = page.getByRole('button', { name: 'Show only 18–25' });
    await expect(onlyAge18Btn).toBeVisible();
    const labelBoxBeforeHover = await age18Label.boundingBox();
    await age18Chip.hover();
    await expect(onlyAge18Btn).toHaveCSS('opacity', '1');
    const labelBoxAfterHover = await age18Label.boundingBox();
    expect(labelBoxBeforeHover).not.toBeNull();
    expect(labelBoxAfterHover).not.toBeNull();
    if (labelBoxBeforeHover && labelBoxAfterHover) {
      expect(Math.abs(labelBoxAfterHover.x - labelBoxBeforeHover.x)).toBeLessThanOrEqual(0.5);
    }
    await onlyAge18Btn.click();
    await expect(
      page.locator('#demographic-age-age18To25'),
    ).toBeChecked();
    await expect(
      page.locator('#demographic-age-ageLessthan18'),
    ).not.toBeChecked();
    await expect(
      page.locator('#demographic-age-age26To35'),
    ).not.toBeChecked();
    await expect(
      page.locator('#demographic-age-age36To45'),
    ).not.toBeChecked();
    await expect(
      page.locator('#demographic-age-age46To60'),
    ).not.toBeChecked();
    await expect(
      page.locator('#demographic-age-ageMorethan60'),
    ).not.toBeChecked();
    await page
      .getByRole('button', { name: 'All', exact: true })
      .first()
      .click();
    await expect(
      page.locator('#demographic-age-ageLessthan18'),
    ).toBeChecked();
    await page.getByRole('button', { name: 'Close more filters' }).click();

    // Travel tab & Legend time controls translate in EN
    const odRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_od_trips') &&
        res.ok(),
    );
    await page.getByRole('button', { name: /2\. Travel Flows/ }).click();
    await odRes;
    await expect(page.getByText('Travel Density (trips/hr)')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Play 24-hour Time-Lapse' }),
    ).toBeVisible();
    await expect(
      page.getByRole('combobox', { name: 'Select data hour' }),
    ).toContainText('08:00');

    // Switch EN -> TH live without remounting the map
    await page
      .getByRole('group', { name: 'Switch language' })
      .getByRole('button', { name: 'th', exact: true })
      .click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'th');
    await expect(page.getByText('ค้นหาและตัวกรอง')).toBeVisible();
    await expect(page.locator('canvas').first()).toHaveAttribute(
      'data-e2e-map-instance',
      'alive',
    );
    expect(pageErrors).toEqual([]);
    expect(hydrationWarnings).toEqual([]);
  });

  test('keeps EN layout overlap-free on Mobile Portrait (390x844) and short Landscape (667x375)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    // 1. Mobile Portrait (390x844) in English via ?lang=en
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?lang=en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    const portraitLegend = await page
      .locator('[data-slot="mobile-legend-bar"]')
      .boundingBox();
    const portraitBasemap = await page
      .locator('[data-slot="mobile-basemap-control"]')
      .boundingBox();
    const portraitTabBar = await page
      .locator('[data-slot="mobile-bottom-tab-bar"]')
      .boundingBox();
    expect(portraitLegend).not.toBeNull();
    expect(portraitBasemap).not.toBeNull();
    expect(portraitTabBar).not.toBeNull();
    if (portraitLegend && portraitBasemap && portraitTabBar) {
      expect(portraitBasemap.y + portraitBasemap.height).toBeLessThanOrEqual(
        portraitLegend.y - 2,
      );
      expect(portraitLegend.y + portraitLegend.height).toBeLessThanOrEqual(
        portraitTabBar.y + 1,
      );
    }

    await page.getByRole('button', { name: /Filters/ }).click();
    await page.getByRole('button', { name: 'More filters' }).click();

    const portraitSheet = page.locator('[data-slot="mobile-bottom-sheet"]');
    await expect(portraitSheet.getByText('Search & Filters')).toBeVisible();
    await expect(
      portraitSheet.getByText('More Filters', { exact: true }),
    ).toBeVisible();
    const portraitSheetBox = await portraitSheet.boundingBox();
    expect(portraitSheetBox).not.toBeNull();
    if (portraitSheetBox && portraitTabBar) {
      expect(
        portraitSheetBox.x + portraitSheetBox.width,
      ).toBeLessThanOrEqual(390);
      expect(
        portraitSheetBox.y + portraitSheetBox.height,
      ).toBeLessThanOrEqual(portraitTabBar.y + 2);
    }

    // 2. Short Landscape (667x375) in English — Travel Time-Lapse + Filters
    await page.setViewportSize({ width: 667, height: 375 });
    const shortInitRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/?lang=en');
    await shortInitRes;
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const odRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_od_trips') &&
        res.ok(),
    );
    await page.getByRole('button', { name: /2\. Travel/ }).click();
    await odRes;

    const shortLegend = await page
      .locator('[data-slot="mobile-legend-bar"]')
      .boundingBox();
    expect(shortLegend).not.toBeNull();
    if (shortLegend) {
      expect(shortLegend.y + shortLegend.height).toBeLessThanOrEqual(375);
    }

    // Verify 2-digit ticks remain cleanly separated on 667x375 in EN
    const enTicks = ['00:00', '06:00', '12:00', '18:00', '23:00'].map((t) =>
      page.getByRole('button', { name: `Jump to ${t}` }),
    );
    const tickBoxes = [];
    for (const btn of enTicks) {
      const box = await btn.boundingBox();
      expect(box).not.toBeNull();
      tickBoxes.push(box!);
    }
    for (let i = 0; i < tickBoxes.length - 1; i++) {
      expect(tickBoxes[i].x + tickBoxes[i].width).toBeLessThanOrEqual(
        tickBoxes[i + 1].x - 4,
      );
    }

    await page.getByRole('button', { name: /Filters/ }).click();
    await page.getByRole('button', { name: 'More filters' }).click();

    const shortSheet = page.locator('[data-slot="mobile-bottom-sheet"]');
    await expect(shortSheet.getByText('Search & Filters')).toBeVisible();
    await expect(
      shortSheet.getByText('More Filters', { exact: true }),
    ).toBeVisible();
    const shortSheetBox = await shortSheet.boundingBox();
    const shortPlay = await page
      .getByRole('button', { name: 'Play 24-hour Time-Lapse' })
      .boundingBox();

    expect(shortSheetBox).not.toBeNull();
    expect(shortPlay).not.toBeNull();
    if (shortSheetBox && shortPlay && shortLegend) {
      expect(shortSheetBox.y + shortSheetBox.height).toBeLessThanOrEqual(375);
      expect(shortSheetBox.x + shortSheetBox.width).toBeLessThanOrEqual(
        shortLegend.x + 1,
      );
      expect(shortSheetBox.x + shortSheetBox.width).toBeLessThanOrEqual(
        shortPlay.x + 1,
      );
    }

    expect(pageErrors).toEqual([]);
  });

  test('supports bidirectional cross-language search (TH UI + EN query and EN UI + TH query)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    // 1. TH UI + EN queries (subdistrict & province)
    const initialLoadRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/');
    await initialLoadRes;
    await expect(page.locator('html')).toHaveAttribute('lang', 'th');

    const searchInput = page.locator('#filter-search');
    await searchInput.click();
    await searchInput.fill('suthep');
    await page.getByRole('option', { name: /ต\.สุเทพ/ }).first().click();
    await expect(
      page.getByRole('heading', { name: 'ต.สุเทพ', exact: true }),
    ).toBeVisible();

    const lamphunRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.url().includes('LAMPHUN') &&
        res.ok(),
    );
    await searchInput.click();
    await searchInput.fill('Lamphun');
    await page.getByRole('option', { name: /ลำพูน/ }).first().click();
    await lamphunRes;
    await expect(
      page.getByRole('button', { name: 'ลำพูน', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');

    // 2. EN UI + TH queries (including Thai administrative prefix ต. and จ.)
    const enInitialRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/?lang=en');
    await enInitialRes;
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    await searchInput.click();
    await searchInput.fill('ต.สุเทพ');
    await page.getByRole('option', { name: /Suthep/ }).first().click();
    await expect(
      page.getByRole('heading', { name: 'Suthep', exact: true }),
    ).toBeVisible();

    const roiEtRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.url().includes('ROI+ET') &&
        res.ok(),
    );
    await searchInput.click();
    await searchInput.fill('จ.ร้อยเอ็ด');
    await page.getByRole('option', { name: /Roi Et/ }).first().click();
    await roiEtRes;
    await expect(
      page.getByRole('button', { name: 'Roi Et', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');

    expect(pageErrors).toEqual([]);
  });

  test('renders English OD map pins and dismisses open panels with Escape key', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    const initialLoadRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/?lang=en');
    await initialLoadRes;
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    // 1. Escape closes More Filters -> Ranking -> DistrictDetailCard in order
    const searchInput = page.locator('#filter-search');
    await searchInput.click();
    await searchInput.fill('suthep');
    await page.getByRole('option', { name: /Suthep/ }).first().click();
    await expect(
      page.getByRole('heading', { name: 'Suthep', exact: true }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Top 10 Ranking', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Top 10 Subdistricts' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'More filters' }).click();
    await expect(page.getByText('More Filters', { exact: true })).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByText('More Filters', { exact: true })).toBeHidden();
    await expect(
      page.getByRole('heading', { name: 'Top 10 Subdistricts' }),
    ).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('heading', { name: 'Top 10 Subdistricts' }),
    ).toBeHidden();
    await expect(
      page.getByRole('heading', { name: 'Suthep', exact: true }),
    ).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('heading', { name: 'Suthep', exact: true }),
    ).toBeHidden();

    // 2. EN Travel Flows route pins use English Origin:/Destination: labels
    const odResponse = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_od_trips') &&
        res.ok(),
    );
    await page.getByRole('button', { name: /2\. Travel Flows/ }).click();
    await odResponse;

    await page.getByRole('button', { name: 'Top 10 Ranking', exact: true }).click();
    const firstRouteBtn = page
      .getByRole('heading', { name: 'Top 10 Busiest Routes' })
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
      .locator('button')
      .filter({ hasText: '→' })
      .first();
    await expect(firstRouteBtn).toBeVisible();
    await firstRouteBtn.click();

    await expect(page.getByText(/^Origin: /).first()).toBeVisible();
    await expect(page.getByText(/^Destination: /).first()).toBeVisible();
    await expect(page.getByText(/^ต้นทาง:/)).toHaveCount(0);
    await expect(page.getByText(/^ปลายทาง:/)).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test('loads EN geonext:labels on initial /?lang=en, avoids 667x375 overlaps, and supports tab aria-current & mobile Escape', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    // 1. Direct /?lang=en load requests geonext:labels with env=lang:en immediately
    const labelUrls: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/api/geo/geonext/wms') && url.includes('geonext%3Alabels')) {
        labelUrls.push(decodeURIComponent(url));
      } else if (url.includes('/api/geo/geonext/wms') && url.includes('geonext:labels')) {
        labelUrls.push(url);
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    const initialLoadRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/?lang=en');
    await initialLoadRes;
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect.poll(() => labelUrls.length, { timeout: 8000 }).toBeGreaterThan(0);
    expect(labelUrls.every((u) => u.includes('env=lang:en'))).toBe(true);
    expect(labelUrls.some((u) => u.includes('env=lang:th'))).toBe(false);

    // 2. Primary tabs expose aria-current="page" on active tab
    const popTab = page.getByRole('button', { name: /1\. Population/ });
    const travelTab = page.getByRole('button', { name: /2\. Travel Flows/ });
    const flowTab = page.getByRole('button', { name: /3\. Entry \/ Exit/ });
    await expect(popTab).toHaveAttribute('aria-current', 'page');
    await expect(travelTab).not.toHaveAttribute('aria-current', 'page');
    await expect(flowTab).not.toHaveAttribute('aria-current', 'page');

    // 2b. On Desktop 1280x720: SecondaryFilterPanel stays strictly above MapLegend
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole('button', { name: 'More filters', exact: true }).click();
    const sec1280 = page
      .getByText('More Filters', { exact: true })
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    const leg1280 = page
      .getByText('Present Population (people)')
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await expect(sec1280).toBeVisible();
    await expect(leg1280).toBeVisible();
    const sec1280Box = await sec1280.boundingBox();
    const leg1280Box = await leg1280.boundingBox();
    expect(sec1280Box).not.toBeNull();
    expect(leg1280Box).not.toBeNull();
    if (sec1280Box && leg1280Box) {
      expect(sec1280Box.y + sec1280Box.height).toBeLessThanOrEqual(leg1280Box.y);
    }
    await page.getByRole('button', { name: 'Close more filters', exact: true }).click();

    // 3. On short Landscape (667x375): left-side MobileBottomSheet does not overlap
    //    MobileLegendBar or Basemap switcher, and Escape dismisses More Filters then Filters
    await page.setViewportSize({ width: 667, height: 375 });
    await page.getByRole('button', { name: /Filters/ }).click();
    await page.getByRole('button', { name: 'More filters' }).click();

    const mobileSheet = page.locator('[data-slot="mobile-bottom-sheet"]');
    const moreHeading = mobileSheet.getByText('More Filters', { exact: true });
    const legendCard = page.locator('[data-slot="mobile-legend-bar"]');
    const basemapCardInitial = page.locator(
      '[data-slot="mobile-basemap-control"]',
    );
    await expect(mobileSheet).toBeVisible();
    await expect(moreHeading).toBeVisible();
    await expect(legendCard).toBeVisible();
    await expect(basemapCardInitial).toBeVisible();

    const sheetBox = await mobileSheet.boundingBox();
    const legBox = await legendCard.boundingBox();
    const baseBoxInitial = await basemapCardInitial.boundingBox();
    expect(sheetBox).not.toBeNull();
    expect(legBox).not.toBeNull();
    expect(baseBoxInitial).not.toBeNull();
    if (sheetBox && legBox) {
      expect(sheetBox.x + sheetBox.width).toBeLessThanOrEqual(legBox.x + 1);
    }
    if (sheetBox && baseBoxInitial) {
      expect(sheetBox.x + sheetBox.width).toBeLessThanOrEqual(
        baseBoxInitial.x + 1,
      );
    }

    // Close More Filters & Filter sheet, then open RankingPanel on 667x375
    await page.keyboard.press('Escape');
    await expect(moreHeading).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.getByText('Search & Filters', { exact: true })).toBeHidden();

    await page.getByRole('button', { name: 'Top 10 Ranking', exact: true }).click();
    await expect(
      mobileSheet.getByRole('heading', { name: 'Top 10 Subdistricts' }),
    ).toBeVisible();
    const basemapCard = page.locator('[data-slot="mobile-basemap-control"]');
    await expect(basemapCard).toBeVisible();

    const rankBox = await mobileSheet.boundingBox();
    const baseBox = await basemapCard.boundingBox();
    expect(rankBox).not.toBeNull();
    expect(baseBox).not.toBeNull();
    if (rankBox && baseBox) {
      expect(rankBox.x + rankBox.width).toBeLessThanOrEqual(baseBox.x + 1);
    }
    await page.keyboard.press('Escape');
    await expect(mobileSheet).toBeHidden();

    // 4. On Mobile Portrait (390x844): Escape closes mobileFilterOpen
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: /Filters/ }).click();
    await expect(page.getByText('Search & Filters', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText('Search & Filters', { exact: true })).toBeHidden();

    expect(pageErrors).toEqual([]);
  });

  test('shows off-screen Back-to pill when panning away from selected subdistrict and refocuses cleanly', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    const initialLoadRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/');
    await initialLoadRes;

    // 1. Select Suthep via search -> DistrictDetailCard opens with Focus button
    const searchInput = page.locator('#filter-search');
    await searchInput.click();
    await searchInput.fill('สุเทพ');
    await page.getByRole('option', { name: /ต\.สุเทพ/ }).first().click();

    await expect(
      page.getByRole('heading', { name: 'ต.สุเทพ', exact: true }),
    ).toBeVisible();
    const focusBtn = page.getByRole('button', {
      name: 'โฟกัสตำแหน่งนี้บนแผนที่',
    });
    await expect(focusBtn).toBeVisible();

    // 2. Pan map far away from Suthep (~25 km at zoom ~12) so it leaves the viewport
    const canvas = page.locator('.maplibregl-canvas');
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      const startX = box.x + box.width * 0.58;
      const startY = box.y + box.height * 0.52;
      for (let i = 0; i < 5; i++) {
        await page.mouse.move(startX, startY);
        await page.mouse.down();
        await page.mouse.move(startX - 320, startY - 220, { steps: 8 });
        await page.mouse.up();
        await page.waitForTimeout(80);
      }
    }

    // 3. Off-screen floating pill appears -> click it -> map refocuses and pill disappears
    const backPill = page.getByRole('button', { name: 'กลับไปที่ ต.สุเทพ' });
    await expect(backPill).toBeVisible({ timeout: 8000 });
    await backPill.click();
    await expect(backPill).toBeHidden({ timeout: 8000 });

    // 4. Compare 2 Subdistricts exposes both header focus-both button and per-district focus buttons
    await page.getByRole('button', { name: /เทียบกับตำบลอื่น/ }).click();
    await page.locator('#compare-secondary-district').click();
    await page.getByRole('option').first().click();

    await expect(
      page.getByRole('button', { name: 'โฟกัสทั้ง 2 ตำบลบนแผนที่' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'โฟกัส ต.สุเทพ บนแผนที่' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'โฟกัสทั้ง 2 ตำบลบนแผนที่' }).click();

    expect(pageErrors).toEqual([]);
  });

  test('verifies SegmentedPillSwitch aria-pressed states and non-overflow on Desktop and 667x375', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    const initialLoadRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/?lang=en');
    await initialLoadRes;
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    const assertGroupNoOverflow = async (groupName: string) => {
      const group = page.getByRole('group', { name: groupName }).first();
      await expect(group).toBeVisible();
      const groupBox = await group.boundingBox();
      expect(groupBox).not.toBeNull();
      const buttons = group.getByRole('button');
      const count = await buttons.count();
      expect(count).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < count; i++) {
        const btn = buttons.nth(i);
        const btnBox = await btn.boundingBox();
        expect(btnBox).not.toBeNull();
        if (groupBox && btnBox) {
          expect(btnBox.x).toBeGreaterThanOrEqual(groupBox.x - 1);
          expect(btnBox.x + btnBox.width).toBeLessThanOrEqual(
            groupBox.x + groupBox.width + 1,
          );
        }
      }
    };

    // Desktop checks across Language, Province, View Mode, Basemap
    await assertGroupNoOverflow('Switch language');
    await assertGroupNoOverflow('Select Province');
    await assertGroupNoOverflow('View');
    await assertGroupNoOverflow('Basemap');

    // Toggle Basemap and verify aria-pressed flips cleanly
    const darkBtn = page
      .getByRole('group', { name: 'Basemap' })
      .getByRole('button', { name: 'Dark', exact: true });
    const satBtn = page
      .getByRole('group', { name: 'Basemap' })
      .getByRole('button', { name: 'Satellite', exact: true });
    await darkBtn.click();
    await expect(darkBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(satBtn).toHaveAttribute('aria-pressed', 'false');
    await satBtn.click();
    await expect(satBtn).toHaveAttribute('aria-pressed', 'true');

    // Travel tab -> verify Route Limit group
    const odRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_od_trips') &&
        res.ok(),
    );
    await page.getByRole('button', { name: /2\. Travel Flows/ }).click();
    await odRes;
    await assertGroupNoOverflow('Route Limit');

    // Short Landscape 667x375 -> verify Language, Province, Basemap do not clip or overflow
    await page.setViewportSize({ width: 667, height: 375 });
    await page.getByRole('button', { name: /1\. Pop/ }).click();
    await page.getByRole('button', { name: /Filters/ }).click();
    await assertGroupNoOverflow('Switch language');
    await assertGroupNoOverflow('Select Province');
    await assertGroupNoOverflow('Basemap');

    expect(pageErrors).toEqual([]);
  });

  for (const motionMode of ['no-preference', 'reduce'] as const) {
    test(`handles rapid panel/menu/Escape toggles and FilterPanel accordion cleanly (${motionMode})`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: motionMode });
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(String(err)));

      await page.setViewportSize({ width: 1280, height: 800 });
      const initialLoadRes = page.waitForResponse(
        (res) =>
          res.url().includes('/api/geo/geonext/ows') &&
          res.url().includes('mobility_migration') &&
          res.ok(),
      );
      await page.goto('/?lang=en');
      await initialLoadRes;
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');

      // 1. Rapid toggle More Filters open -> close -> open -> Escape
      const moreBtn = page.getByRole('button', { name: 'More filters', exact: true });
      await moreBtn.click();
      await expect(page.getByText('More Filters', { exact: true })).toBeVisible();
      await moreBtn.click();
      await moreBtn.click();
      await expect(page.getByText('More Filters', { exact: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByText('More Filters', { exact: true })).toBeHidden();

      // 2. Rapid toggle RankingPanel open -> close -> open -> Escape
      const top10Btn = page.getByRole('button', { name: 'Top 10 Ranking', exact: true });
      await top10Btn.click();
      await expect(
        page.getByRole('heading', { name: 'Top 10 Subdistricts' }),
      ).toBeVisible();
      await top10Btn.click();
      await top10Btn.click();
      await expect(
        page.getByRole('heading', { name: 'Top 10 Subdistricts' }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(
        page.getByRole('heading', { name: 'Top 10 Subdistricts' }),
      ).toBeHidden();

      // 3. Right-click canvas -> MapContextMenu opens -> Escape closes -> right-click again works immediately
      await page
        .context()
        .grantPermissions(['clipboard-read', 'clipboard-write']);
      const canvas = page.locator('canvas').first();
      await canvas.click({ button: 'right', position: { x: 760, y: 400 } });
      const ctxMenu = page.getByRole('menu', { name: 'Map context menu' });
      await expect(ctxMenu).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(ctxMenu).toBeHidden();

      // DBG-3 regression: Copy coordinates arms a 450ms auto-close timer; right-clicking
      // a new spot within <200ms must cancel the stale timer so the new menu stays open >600ms
      await canvas.click({ button: 'right', position: { x: 760, y: 400 } });
      await expect(ctxMenu).toBeVisible();
      await page
        .getByRole('menuitem', { name: 'Copy coordinates (Lat, Lng)' })
        .click();
      await expect(
        page.getByRole('menuitem', { name: 'Coordinates copied ✓' }),
      ).toBeVisible();
      await canvas.click({ button: 'right', position: { x: 860, y: 460 } });
      await expect(ctxMenu).toBeVisible();
      await page.waitForTimeout(650);
      await expect(ctxMenu).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(ctxMenu).toBeHidden();

      // Ensure no stale exiting overlays remain stuck in DOM
      await expect
        .poll(() =>
          page.locator('[data-state="closed"][aria-hidden="true"]').count(),
        )
        .toBe(0);

      // 4. Collapse FilterPanel -> body grid collapses cleanly to 0px (DBG-1) and Tab must NOT focus hidden inputs
      const collapseBtn = page.getByRole('button', {
        name: 'Collapse filters',
        exact: true,
      });
      const expandBtn = page.getByRole('button', {
        name: 'Expand filters',
        exact: true,
      });
      await collapseBtn.click();
      await expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
      await expect
        .poll(async () => {
          const box = await page
            .locator('[data-slot="filter-panel-body-grid"]')
            .boundingBox();
          return box ? box.height : -1;
        })
        .toBeLessThanOrEqual(0.5);

      const searchInput = page.locator('#filter-search');
      await expect(
        searchInput.locator('xpath=ancestor::*[@inert][1]'),
      ).toHaveCount(1);
      await expandBtn.focus();
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press('Tab');
        const focusedInsideCollapsed = await page.evaluate(() => {
          const active = document.activeElement;
          return Boolean(active && active.closest('[inert]'));
        });
        expect(focusedInsideCollapsed).toBe(false);
      }

      // 5. Re-expand FilterPanel -> search dropdown opens unclipped on Desktop
      await expandBtn.click();
      await expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');
      await expect
        .poll(() =>
          page
            .getByText('Search & Filters', { exact: true })
            .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
            .evaluate((el) => getComputedStyle(el).overflowY),
        )
        .toBe('visible');

      await searchInput.click();
      await searchInput.fill('suthep');
      const listbox = page.getByRole('listbox').first();
      await expect(listbox).toBeVisible();
      const option = page.getByRole('option', { name: /Suthep/ }).first();
      await expect(option).toBeVisible();
      const optionBox = await option.boundingBox();
      expect(optionBox).not.toBeNull();
      if (optionBox) {
        expect(optionBox.height).toBeGreaterThan(20);
      }
      await page.keyboard.press('Escape');
      await expect(listbox).toBeHidden();

      expect(pageErrors).toEqual([]);
    });
  }

  test('tracks SidebarPanel sliding indicator across orientations/locales, FilterPanel View transitions, and More Filters Check/scroll-fade', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await page.setViewportSize({ width: 1440, height: 900 });
    const initialLoadRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/?lang=en');
    await initialLoadRes;
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    const indicator = page.locator('[data-slot="sidebar-active-indicator"]');
    await expect(indicator).toBeVisible();

    const expectIndicatorMatchesButton = async (btnLocator: ReturnType<typeof page.getByRole>) => {
      await expect
        .poll(async () => {
          const indBox = await indicator.boundingBox();
          const btnBox = await btnLocator.boundingBox();
          if (!indBox || !btnBox) return 999;
          return Math.max(
            Math.abs(indBox.x - btnBox.x),
            Math.abs(indBox.y - btnBox.y),
            Math.abs(indBox.width - btnBox.width),
            Math.abs(indBox.height - btnBox.height),
          );
        })
        .toBeLessThanOrEqual(2.5);
    };

    // 1. Desktop (1440x900): sliding black indicator moves vertically (y) across 3 tabs
    const popTab = page.getByRole('button', { name: /1\. Population/ });
    const travelTab = page.getByRole('button', { name: /2\. Travel Flows/ });
    const flowTab = page.getByRole('button', { name: /3\. Entry \/ Exit/ });

    await expectIndicatorMatchesButton(popTab);
    const yPop = (await indicator.boundingBox())!.y;

    await travelTab.click();
    await expectIndicatorMatchesButton(travelTab);
    const yTravel = (await indicator.boundingBox())!.y;
    expect(yTravel).toBeGreaterThan(yPop + 10);

    await flowTab.click();
    await expectIndicatorMatchesButton(flowTab);
    const yFlow = (await indicator.boundingBox())!.y;
    expect(yFlow).toBeGreaterThan(yTravel + 10);

    // Switch EN -> TH and verify indicator stays aligned with active tab
    await page
      .getByRole('group', { name: 'Switch language' })
      .getByRole('button', { name: 'th', exact: true })
      .click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'th');
    await expectIndicatorMatchesButton(
      page.getByRole('button', { name: /3\. เข้า-ออก/ }),
    );
    // Switch back to EN and Tab 1
    await page
      .getByRole('group', { name: 'สลับภาษา' })
      .getByRole('button', { name: 'en', exact: true })
      .click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await popTab.click();
    await expectIndicatorMatchesButton(popTab);

    // 2. Search & Filters: View toggle (Subdistrict <-> 100m Grid) smoothly collapses Data Month with inert
    const viewGroup = page.getByRole('group', { name: 'View' });
    const gridBtn = viewGroup.getByRole('button', { name: /100m Grid/ });
    const subdistrictBtn = viewGroup.getByRole('button', { name: 'Subdistrict' });
    await gridBtn.click();
    await expect(
      page.locator('#filter-migration-month').locator('xpath=ancestor::*[@inert][1]'),
    ).toHaveCount(1);

    await subdistrictBtn.click();
    await expect(
      page.locator('#filter-migration-month').locator('xpath=ancestor::*[@inert][1]'),
    ).toHaveCount(0);

    // Rapid tab switches keep collapsed sections inert and search dropdown unclipped
    await travelTab.click();
    await popTab.click();
    const searchInput = page.locator('#filter-search');
    await searchInput.click();
    await searchInput.fill('suthep');
    await expect(page.getByRole('listbox').first()).toBeVisible();
    await expect(page.getByRole('option', { name: /Suthep/ }).first()).toBeVisible();
    await page.keyboard.press('Escape');

    // 3. More Filters: unchecking chip preserves 0px horizontal label text shift (Check icon reserves space)
    await page.getByRole('button', { name: 'More filters', exact: true }).click();
    const femaleTextSpan = page
      .locator('label', { hasText: /^Female$/ })
      .locator('span:last-of-type');
    const femaleBoxBefore = await femaleTextSpan.boundingBox();
    expect(femaleBoxBefore).not.toBeNull();
    await page.locator('label', { hasText: /^Female$/ }).click();
    await expect(page.locator('#demographic-gender-female')).not.toBeChecked();
    const femaleBoxAfter = await femaleTextSpan.boundingBox();
    expect(femaleBoxAfter).not.toBeNull();
    if (femaleBoxBefore && femaleBoxAfter) {
      expect(Math.abs(femaleBoxAfter.x - femaleBoxBefore.x)).toBeLessThanOrEqual(
        0.5,
      );
    }
    await page.getByRole('button', { name: 'All', exact: true }).first().click();
    await expect(page.locator('#demographic-gender-female')).toBeChecked();
    await page.getByRole('button', { name: 'Close more filters', exact: true }).click();

    // 4. Mobile Portrait (390x844): sliding indicator moves horizontally (x)
    await page.setViewportSize({ width: 390, height: 844 });
    const popShort = page.getByRole('button', { name: /1\. Pop/ });
    const travelShort = page.getByRole('button', { name: /2\. Travel/ });
    const flowShort = page.getByRole('button', { name: /3\. Flow/ });
    await expectIndicatorMatchesButton(popShort);
    const xPopMobile = (await indicator.boundingBox())!.x;
    await travelShort.click();
    await expectIndicatorMatchesButton(travelShort);
    const xTravelMobile = (await indicator.boundingBox())!.x;
    expect(xTravelMobile).toBeGreaterThan(xPopMobile + 20);
    await flowShort.click();
    await expectIndicatorMatchesButton(flowShort);
    const xFlowMobile = (await indicator.boundingBox())!.x;
    expect(xFlowMobile).toBeGreaterThan(xTravelMobile + 20);

    // 5. short Landscape (667x375): sliding indicator moves horizontally + More Filters scroll fade hides at bottom
    await page.setViewportSize({ width: 667, height: 375 });
    await popShort.click();
    await expectIndicatorMatchesButton(popShort);
    const xPopShort = (await indicator.boundingBox())!.x;
    await travelShort.click();
    await expectIndicatorMatchesButton(travelShort);
    const xTravelShort = (await indicator.boundingBox())!.x;
    expect(xTravelShort).toBeGreaterThan(xPopShort + 20);
    await popShort.click();
    await expectIndicatorMatchesButton(popShort);

    await page.getByRole('button', { name: /Filters/ }).click();
    await page.getByRole('button', { name: 'More filters', exact: true }).click();
    const scrollContainer = page.locator('[data-slot="secondary-scroll-container"]');
    const scrollFade = page.locator('[data-slot="secondary-scroll-fade"]');
    await expect(scrollContainer).toBeVisible();
    await expect(scrollFade).toHaveAttribute('data-visible', 'true');
    await expect(scrollFade).toHaveCSS('opacity', '1');

    await scrollContainer.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect(scrollFade).toHaveAttribute('data-visible', 'false');
    await expect(scrollFade).toHaveCSS('opacity', '0');

    expect(pageErrors).toEqual([]);
  });

  test('Mobile HUD switches cleanly between Detail Card, Top 10, and Filters with synced button active states', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    const initialLoadRes = page.waitForResponse(
      (res) =>
        res.url().includes('/api/geo/geonext/ows') &&
        res.url().includes('mobility_migration') &&
        res.ok(),
    );
    await page.goto('/');
    await initialLoadRes;

    const top10Btn = page.getByRole('button', {
      name: 'Top 10 อันดับ',
      exact: true,
    });
    const filterBtn = page
      .locator('[data-slot="mobile-top-bar"]')
      .getByRole('button', { name: /ตัวกรอง/ });
    const sheet = page.locator('[data-slot="mobile-bottom-sheet"]');

    // 1. Open Top 10
    await top10Btn.click();
    await expect(sheet).toHaveAttribute('data-sheet-kind', 'ranking');
    await expect(
      page.getByRole('heading', { name: 'Top 10 ตำบลยอดสูงสุด' }),
    ).toBeVisible();
    await expect(top10Btn).toHaveAttribute('aria-pressed', 'true');
    await expect(filterBtn).toHaveAttribute('aria-pressed', 'false');

    // 2. Select a subdistrict from Top 10 -> opens Detail Card and clears Top 10 active state
    const firstRankItem = sheet.getByRole('button', { name: /^#1/ }).first();
    await expect(firstRankItem).toBeVisible();
    await firstRankItem.click();

    await expect(sheet).toHaveAttribute('data-sheet-kind', 'detail');
    await expect(
      page.getByRole('button', { name: 'ปิดรายละเอียดตำบล' }),
    ).toBeVisible();
    await expect(top10Btn).toHaveAttribute('aria-pressed', 'false');
    await expect(filterBtn).toHaveAttribute('aria-pressed', 'false');

    // 3. Click Top 10 while Detail Card is open -> closes Detail Card and switches sheet to Top 10
    await top10Btn.click();
    await expect(sheet).toHaveAttribute('data-sheet-kind', 'ranking');
    await expect(
      page.getByRole('heading', { name: 'Top 10 ตำบลยอดสูงสุด' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'ปิดรายละเอียดตำบล' }),
    ).toBeHidden();
    await expect(top10Btn).toHaveAttribute('aria-pressed', 'true');
    await expect(filterBtn).toHaveAttribute('aria-pressed', 'false');

    // 4. Click Filters -> switches sheet to Filters and sets Top 10 back to inactive
    await filterBtn.click();
    await expect(sheet).toHaveAttribute('data-sheet-kind', 'filters');
    await expect(page.locator('#filter-search')).toBeVisible();
    await expect(filterBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(top10Btn).toHaveAttribute('aria-pressed', 'false');

    expect(pageErrors).toEqual([]);
  });
});
