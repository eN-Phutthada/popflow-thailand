import { expect, test } from '@playwright/test';
import {
  assertSliderTicksAlignedAndSeparated,
  waitForInitialMigrationLoad,
} from './helpers';

test.describe('PopFlow Thailand Mobile HUD layouts & edge cases', () => {
  for (const vp of [
    { width: 844, height: 390 },
    { width: 667, height: 375 },
  ]) {
    test(`keeps RouteDetailCard, Time-Lapse ticks, and SecondaryFilterPanel overlap-free on ${vp.width}x${vp.height}`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize(vp);
      await waitForInitialMigrationLoad(page);

      const odRes = page.waitForResponse(
        (res) =>
          res.url().includes('/api/geo/geonext/ows') &&
          res.url().includes('mobility_od_trips') &&
          res.ok(),
      );
      await page
        .getByRole('button', { name: /2\. เดินทาง|2\. การเดินทาง/ })
        .click();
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
      expect(sheetBox.y + sheetBox.height).toBeLessThanOrEqual(
        tabBarBox.y + 2,
      );
    }
    // Legend bar hides cleanly behind half-snap sheet so there is zero visual collision
    await expect(legendEl).toHaveCSS('opacity', '0');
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
      expect(portraitSheetBox.x + portraitSheetBox.width).toBeLessThanOrEqual(
        390,
      );
      expect(portraitSheetBox.y + portraitSheetBox.height).toBeLessThanOrEqual(
        portraitTabBar.y + 2,
      );
    }

    // 2. Short Landscape (667x375) in English — Travel Time-Lapse + Filters
    await page.setViewportSize({ width: 667, height: 375 });
    await waitForInitialMigrationLoad(page, '/?lang=en');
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

  test('Mobile HUD switches cleanly between Detail Card, Top 10, and Filters with synced button active states', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await waitForInitialMigrationLoad(page);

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

  test('preserves WebGL canvas identity and open Detail Card across viewport rotations (390x844 -> 667x375 -> 1280x720 -> 390x844)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await waitForInitialMigrationLoad(page);

    // Store exact DOM reference to the live MapLibre WebGL canvas on window
    const savedCanvas = await page.evaluate(() => {
      const canvas = document.querySelector('canvas.maplibregl-canvas');
      if (!canvas) return false;
      (
        window as unknown as { __e2eInitialCanvas?: Element }
      ).__e2eInitialCanvas = canvas;
      return true;
    });
    expect(savedCanvas).toBe(true);

    const assertSameCanvasAndSingleHud = async (
      expectedMode: 'mobile-portrait' | 'mobile-landscape' | 'desktop',
    ) => {
      await expect(page.locator('[data-hud-mode]').first()).toHaveAttribute(
        'data-hud-mode',
        expectedMode,
      );
      const isSameNode = await page.evaluate(() => {
        const current = document.querySelector('canvas.maplibregl-canvas');
        const initial = (
          window as unknown as { __e2eInitialCanvas?: Element }
        ).__e2eInitialCanvas;
        return Boolean(current && initial && current === initial);
      });
      expect(isSameNode).toBe(true);

      if (expectedMode === 'desktop') {
        await expect(page.locator('[data-slot="mobile-hud"]')).toHaveCount(0);
        await expect(page.locator('#filter-search')).toBeVisible();
      } else {
        await expect(page.locator('[data-slot="mobile-hud"]')).toHaveCount(1);
      }

      // No stuck exiting ghost overlays
      await expect
        .poll(() =>
          page.locator('[data-state="closed"][aria-hidden="true"]').count(),
        )
        .toBe(0);
    };

    // Open Top 10 and select #1 subdistrict to open DistrictDetailCard on 390x844
    await page.getByRole('button', { name: 'Top 10 อันดับ', exact: true }).click();
    const sheet = page.locator('[data-slot="mobile-bottom-sheet"]');
    await expect(sheet).toHaveAttribute('data-sheet-kind', 'ranking');
    const firstRankItem = sheet.getByRole('button', { name: /^#1/ }).first();
    await expect(firstRankItem).toBeVisible();
    await firstRankItem.click();

    const closeDetailBtn = page.getByRole('button', {
      name: 'ปิดรายละเอียดตำบล',
      exact: true,
    });
    await expect(closeDetailBtn).toBeVisible();
    const selectedHeadingText = (
      await sheet.locator('h2').first().innerText()
    ).trim();
    expect(selectedHeadingText.length).toBeGreaterThan(0);

    // 1. Rotate to Mobile Landscape (667x375)
    await page.setViewportSize({ width: 667, height: 375 });
    await assertSameCanvasAndSingleHud('mobile-landscape');
    await expect(sheet).toHaveAttribute('data-sheet-kind', 'detail');
    await expect(
      sheet.getByRole('heading', { name: selectedHeadingText, exact: true }),
    ).toBeVisible();
    await expect(closeDetailBtn).toBeVisible();

    // 2. Resize to Desktop (1280x720)
    await page.setViewportSize({ width: 1280, height: 720 });
    await assertSameCanvasAndSingleHud('desktop');
    await expect(
      page.getByRole('heading', { name: selectedHeadingText, exact: true }),
    ).toBeVisible();
    await expect(closeDetailBtn).toBeVisible();

    // 3. Return to Mobile Portrait (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await assertSameCanvasAndSingleHud('mobile-portrait');
    await expect(sheet).toHaveAttribute('data-sheet-kind', 'detail');
    await expect(
      sheet.getByRole('heading', { name: selectedHeadingText, exact: true }),
    ).toBeVisible();
    await expect(closeDetailBtn).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('handles Mobile compare mid-flow cross-surface transition cleanly on 390x844', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await waitForInitialMigrationLoad(page);

    const top10Btn = page.getByRole('button', {
      name: 'Top 10 อันดับ',
      exact: true,
    });
    const filterBtn = page
      .locator('[data-slot="mobile-top-bar"]')
      .getByRole('button', { name: /ตัวกรอง/ });
    const sheet = page.locator('[data-slot="mobile-bottom-sheet"]');

    // 1. Open Detail Card via Top 10
    await top10Btn.click();
    await expect(sheet).toHaveAttribute('data-sheet-kind', 'ranking');
    await sheet.getByRole('button', { name: /^#1/ }).first().click();
    await expect(sheet).toHaveAttribute('data-sheet-kind', 'detail');

    // 2. Start Compare 2 Subdistricts -> floating "Pick 2nd" pill appears & sheet closes
    await page.getByRole('button', { name: /เทียบกับตำบลอื่น/ }).click();
    const pickSecondPill = page.getByText(
      'คลิกเลือกตำบลที่ 2 บนแผนที่เพื่อเปรียบเทียบ',
    );
    await expect(pickSecondPill).toBeVisible();
    await expect(sheet).toBeHidden();
    await expect(top10Btn).toHaveAttribute('aria-pressed', 'false');
    await expect(filterBtn).toHaveAttribute('aria-pressed', 'false');

    // Ensure floating pill does not overlap the Top 10 toggle button
    const top10Box = await top10Btn.boundingBox();
    const pillBox = await pickSecondPill
      .locator('xpath=ancestor::div[@role="status"][1]')
      .boundingBox();
    expect(top10Box).not.toBeNull();
    expect(pillBox).not.toBeNull();
    if (top10Box && pillBox) {
      const overlaps =
        top10Box.x < pillBox.x + pillBox.width &&
        top10Box.x + top10Box.width > pillBox.x &&
        top10Box.y < pillBox.y + pillBox.height &&
        top10Box.y + top10Box.height > pillBox.y;
      expect(overlaps).toBe(false);
    }

    // 3. Mid-flow: open Top 10 -> cancels pick-2nd pill, opens Ranking sheet cleanly, button active synced
    await top10Btn.click();
    await expect(sheet).toHaveAttribute('data-sheet-kind', 'ranking');
    await expect(pickSecondPill).toBeHidden();
    await expect(top10Btn).toHaveAttribute('aria-pressed', 'true');
    await expect(filterBtn).toHaveAttribute('aria-pressed', 'false');

    // Close Top 10 cleanly via its Close button
    await page.getByRole('button', { name: 'ปิดอันดับ Top 10' }).click();
    await expect(sheet).toBeHidden();
    await expect(top10Btn).toHaveAttribute('aria-pressed', 'false');

    // 4. Repeat mid-flow with Filters button -> opens Filters cleanly & can close cleanly
    await top10Btn.click();
    await sheet.getByRole('button', { name: /^#1/ }).first().click();
    await page.getByRole('button', { name: /เทียบกับตำบลอื่น/ }).click();
    await expect(pickSecondPill).toBeVisible();
    await expect(sheet).toBeHidden();

    await filterBtn.click();
    await expect(sheet).toHaveAttribute('data-sheet-kind', 'filters');
    await expect(pickSecondPill).toBeHidden();
    await expect(filterBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(top10Btn).toHaveAttribute('aria-pressed', 'false');

    await page.getByRole('button', { name: 'ปิดตัวกรอง', exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(filterBtn).toHaveAttribute('aria-pressed', 'false');

    expect(pageErrors).toEqual([]);
  });

  test('resets scrollTop and eliminates excess scrollHeight when switching Detail -> Filters or toggling More Filters (390x844, 667x375, 667x468)', async ({
    page,
  }) => {
    // Run with default motion (no-preference) so .animate-swap-in CSS animation runs just like in real browsers
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    for (const vp of [
      { width: 390, height: 844, expectNoOverflow: true },
      { width: 667, height: 468, expectNoOverflow: true },
      { width: 667, height: 375, expectNoOverflow: false },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await waitForInitialMigrationLoad(page);

      const sheet = page.locator('[data-slot="mobile-bottom-sheet"]');
      const scrollEl = sheet.locator('[data-slot="secondary-scroll-container"]');
      const scrollFade = sheet.locator('[data-slot="secondary-scroll-fade"]');
      const top10Btn = page.getByRole('button', {
        name: 'Top 10 อันดับ',
        exact: true,
      });
      const filterBtn = page
        .locator('[data-slot="mobile-top-bar"]')
        .getByRole('button', { name: /ตัวกรอง/ });

      const assertNoTrailingBlankSpace = async (stage: string) => {
        await expect
          .poll(() => scrollEl.evaluate((el) => el.scrollTop))
          .toBe(0);

        // Wait for swap/collapse animations to settle, then try scrolling to the very bottom
        const metrics = await expect
          .poll(async () => {
            return scrollEl.evaluate((el) => {
              el.scrollTop = el.scrollHeight;
              const scRect = el.getBoundingClientRect();
              const summaryLabel = Array.from(el.querySelectorAll('*')).find(
                (node) =>
                  (node.textContent || '').includes('ยอดรวมทั้งจังหวัด') &&
                  node.children.length === 0,
              );
              const summaryBox = summaryLabel
                ?.closest('div.rounded-lg, div.rounded-xl')
                ?.getBoundingClientRect();
              const summaryRelBottom = summaryBox
                ? summaryBox.bottom - scRect.top + el.scrollTop
                : null;
              const gapAfterSummary =
                summaryRelBottom !== null
                  ? el.scrollHeight - summaryRelBottom
                  : 999;
              el.scrollTop = 0;
              return {
                scrollHeight: el.scrollHeight,
                clientHeight: el.clientHeight,
                gapAfterSummary,
              };
            });
          })
          .toMatchObject({
            gapAfterSummary: expect.any(Number),
          })
          .then(() =>
            scrollEl.evaluate((el) => {
              el.scrollTop = el.scrollHeight;
              const scRect = el.getBoundingClientRect();
              const summaryLabel = Array.from(el.querySelectorAll('*')).find(
                (node) =>
                  (node.textContent || '').includes('ยอดรวมทั้งจังหวัด') &&
                  node.children.length === 0,
              );
              const summaryBox = summaryLabel
                ?.closest('div.rounded-lg, div.rounded-xl')
                ?.getBoundingClientRect();
              const summaryRelBottom = summaryBox
                ? summaryBox.bottom - scRect.top + el.scrollTop
                : null;
              const gapAfterSummary =
                summaryRelBottom !== null
                  ? el.scrollHeight - summaryRelBottom
                  : 999;
              const maxScrollTop = el.scrollTop;
              el.scrollTop = 0;
              return {
                scrollHeight: el.scrollHeight,
                clientHeight: el.clientHeight,
                gapAfterSummary,
                maxScrollTop,
              };
            }),
          );

        // Trailing gap after the last visible box ("ยอดรวมทั้งจังหวัด") must only be normal padding (<= 32px)
        expect(
          metrics.gapAfterSummary,
          `${vp.width}x${vp.height} ${stage}: excess blank space after summary box`,
        ).toBeLessThanOrEqual(32);

        if (vp.expectNoOverflow) {
          expect(
            metrics.scrollHeight,
            `${vp.width}x${vp.height} ${stage}: unexpected scrollbar when More Filters is closed`,
          ).toBeLessThanOrEqual(metrics.clientHeight + 2);
          expect(metrics.maxScrollTop).toBe(0);
          await expect(scrollFade).toHaveAttribute('data-visible', 'false');
        }
      };

      // Scenario A: Open Detail Card from Top 10 -> scroll down -> switch directly to Filters
      await top10Btn.click();
      await expect(sheet).toHaveAttribute('data-sheet-kind', 'ranking');
      await sheet.getByRole('button', { name: /^#1/ }).first().click();
      await expect(sheet).toHaveAttribute('data-sheet-kind', 'detail');
      await expect(
        page.getByRole('button', { name: 'ปิดรายละเอียดตำบล', exact: true }),
      ).toBeVisible();

      const scrolledDetailTop = await scrollEl.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return el.scrollTop;
      });
      expect(scrolledDetailTop).toBeGreaterThan(0);

      await filterBtn.click();
      await expect(sheet).toHaveAttribute('data-sheet-kind', 'filters');
      await expect(page.locator('#filter-search')).toBeVisible();
      await page.waitForTimeout(250);
      await assertNoTrailingBlankSpace('Detail->Filters');

      // Scenario B: Filters -> open More Filters -> scroll down -> close More Filters
      await page.getByRole('button', { name: 'ตัวกรองเพิ่มเติม' }).click();
      await expect(
        sheet.getByText('ตัวกรองเพิ่มเติม', { exact: true }),
      ).toBeVisible();
      await page.waitForTimeout(250);
      const scrolledMoreTop = await scrollEl.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return el.scrollTop;
      });
      expect(scrolledMoreTop).toBeGreaterThan(0);

      await page.getByRole('button', { name: 'ปิดตัวกรองเพิ่มเติม' }).click();
      await page.waitForTimeout(300);
      await assertNoTrailingBlankSpace('MoreFilters open->close');
    }

    expect(pageErrors).toEqual([]);
  });
});
