import { expect, test } from '@playwright/test';
import { computeResponsiveMapPadding } from '../../app/utils/clientCache';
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
    const pickSecondPill = page.getByText('แตะเลือกตำบลที่ 2');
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

  test('centers Lamphun Fit-Province framing within visible mobile safe rect (390x844 closed/open sheet & 667x375)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const viewports = [
      { width: 390, height: 844, label: 'portrait' },
      { width: 667, height: 375, label: 'landscape' },
    ] as const;

    const assertCenteredInSafeRect = async (
      vp: { width: number; height: number; label: string },
      expectSheetOpen: boolean,
    ) => {
      const hud = await page.evaluate(() => {
        const readRect = (sel: string) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const st = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          if (
            st.display === 'none' ||
            st.visibility === 'hidden' ||
            Number(st.opacity) < 0.05 ||
            r.width === 0 ||
            r.height === 0
          ) {
            return null;
          }
          return {
            top: r.top,
            bottom: r.bottom,
            left: r.left,
            right: r.right,
            width: r.width,
            height: r.height,
          };
        };
        return {
          topBar: readRect('[data-slot="mobile-top-bar"]') ?? readRect('header'),
          bottomTabBar:
            readRect('[data-slot="mobile-bottom-tab-bar"]') ??
            readRect('nav[aria-label]'),
          legendBar: readRect('[data-slot="mobile-legend-bar"]'),
          sheet: readRect('[data-slot="mobile-bottom-sheet"]'),
          hasTimeControls: Boolean(
            document.querySelector('[data-has-time-controls="true"]'),
          ),
        };
      });

      expect(Boolean(hud.sheet)).toBe(expectSheetOpen);

      const safeTop = hud.topBar ? hud.topBar.bottom : 0;
      let safeBottom = vp.height;
      let safeLeft = 0;
      const safeRight = vp.width;

      if (vp.height > 520) {
        const blockers = [hud.bottomTabBar, hud.legendBar, hud.sheet].filter(
          (b): b is NonNullable<typeof b> => Boolean(b),
        );
        if (blockers.length > 0) {
          safeBottom = Math.min(...blockers.map((b) => b.top));
        }
      } else {
        if (hud.sheet) safeLeft = hud.sheet.right;
        if (hud.legendBar) safeBottom = hud.legendBar.top;
      }

      const sheetInset = hud.sheet
        ? vp.height <= 520
          ? hud.sheet.right
          : vp.height - hud.sheet.top
        : undefined;

      const pad = computeResponsiveMapPadding({
        width: vp.width,
        height: vp.height,
        isMobileSheetOpen: Boolean(hud.sheet),
        mobileSheetInsetPx: sheetInset,
        hasMobileTimeControls: hud.hasTimeControls,
      });

      const safeCenterX = (safeLeft + safeRight) / 2;
      const safeCenterY = (safeTop + safeBottom) / 2;
      const paddedCenterX = pad.left + (vp.width - pad.left - pad.right) / 2;
      const paddedCenterY = pad.top + (vp.height - pad.top - pad.bottom) / 2;

      // Projected bbox center under `fitBounds(..., { padding })` must align tightly with visible safe rect
      expect(
        Math.abs(paddedCenterX - safeCenterX),
        `${vp.label} sheetOpen=${expectSheetOpen} horizontal center drift`,
      ).toBeLessThanOrEqual(12);
      expect(
        Math.abs(paddedCenterY - safeCenterY),
        `${vp.label} sheetOpen=${expectSheetOpen} vertical center drift`,
      ).toBeLessThanOrEqual(12);
      expect(safeBottom - safeTop).toBeGreaterThan(150);
    };

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await waitForInitialMigrationLoad(page);

      const filterBtn = page
        .getByRole('button', { name: /ตัวกรอง|Filters/ })
        .first();
      const fitProvinceBtn = page.getByRole('button', {
        name: 'ซูมกลับพอดีจังหวัด',
      });

      // Switch province to Lamphun (51)
      await filterBtn.click();
      const lamphunRes = page.waitForResponse(
        (res) =>
          res.url().includes('/api/geo/geonext/ows') &&
          res.url().includes('LAMPHUN') &&
          res.ok(),
      );
      await page.getByRole('button', { name: 'ลำพูน', exact: true }).click();
      await lamphunRes;

      // (1) Fit map to province with MobileBottomSheet closed
      await expect(fitProvinceBtn).toBeVisible();
      await fitProvinceBtn.click();
      await page.waitForTimeout(250);
      await assertCenteredInSafeRect(vp, false);

      // (2) Open MobileBottomSheet and click Fit map to province while sheet is open
      await filterBtn.click();
      await expect(page.locator('[data-slot="mobile-bottom-sheet"]')).toBeVisible();
      await fitProvinceBtn.click();
      await page.waitForTimeout(250);
      await assertCenteredInSafeRect(vp, true);
    }

    expect(pageErrors).toEqual([]);
  });

  test('Focus button returns camera to target across Tab 1 Subdistrict, Grid 100m, Tab 2 Travel OD (Lamphun), and Tab 3 Entry/Exit on 390x844 and 667x375', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const viewports = [
      { width: 390, height: 844, isPortrait: true },
      { width: 667, height: 375, isPortrait: false },
    ] as const;

    const panCanvasAway = async (vp: { width: number; height: number }) => {
      const startX = Math.round(vp.width * 0.85);
      const startY = Math.round(vp.height * 0.36);
      const endX = Math.round(vp.width * 0.12);
      const endY = Math.round(vp.height * 0.12);
      for (let i = 0; i < 6; i++) {
        await page.mouse.move(startX, startY);
        await page.mouse.down();
        await page.mouse.move(endX, endY, { steps: 8 });
        await page.mouse.up();
        await page.waitForTimeout(80);
      }
      await page.waitForTimeout(250);
    };

    const verifyFocusReturnsCamera = async (
      vp: { width: number; height: number; isPortrait: boolean },
      modeLabel: string,
    ) => {
      const sheet = page.locator('[data-slot="mobile-bottom-sheet"]');
      const focusBtn = sheet.getByRole('button', {
        name: /โฟกัสตำแหน่งนี้บนแผนที่|Focus on map/i,
      });
      await expect(focusBtn, `${modeLabel} focus button visible`).toBeVisible();

      // Pan far away at current zoom so the target leaves the viewport and "Back to ..." pill appears
      await panCanvasAway(vp);

      const backToBtn = page.getByRole('button', { name: /กลับไปที่|Back to/i });
      await expect(
        backToBtn,
        `${modeLabel} Back-to pill visible after panning away`,
      ).toBeVisible({ timeout: 5000 });

      // Tap Focus inside the Detail Card
      await focusBtn.click();

      // Camera must return to target (Back-to pill disappears)
      await expect(
        backToBtn,
        `${modeLabel} Back-to pill disappears after Focus`,
      ).toBeHidden({ timeout: 5000 });

      // On Mobile Portrait, sheet lowers to peek so the focused map area is visible
      if (vp.isPortrait) {
        await expect(
          sheet,
          `${modeLabel} sheet lowers to peek on Focus`,
        ).toHaveAttribute('data-snap', 'peek');
      }
    };

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await waitForInitialMigrationLoad(page);

      const sheet = page.locator('[data-slot="mobile-bottom-sheet"]');
      const top10Btn = page
        .getByRole('button', { name: /Top 10/i })
        .first();
      const filterBtn = page
        .getByRole('button', { name: /ตัวกรอง|Filters/ })
        .first();

      // 1) Tab 1: Subdistrict Detail Card (Chiang Mai - migration data)
      await top10Btn.click();
      await expect(sheet).toHaveAttribute('data-sheet-kind', 'ranking');
      await sheet.getByRole('button', { name: /^#1/ }).first().click();
      await expect(sheet).toHaveAttribute('data-sheet-kind', 'detail');
      await verifyFocusReturnsCamera(vp, `${vp.width}x${vp.height} Tab1-Subdistrict`);

      // 2) Tab 3: Entry/Exit Subdistrict DetailCard (Chiang Mai - migration data)
      const entryExitTabBtn = page
        .getByRole('button', { name: /เข้า\/ออก|เข้า-ออก|Entry/i })
        .first();
      await entryExitTabBtn.click();
      await page.waitForTimeout(400);
      await top10Btn.click();
      await expect(sheet).toHaveAttribute('data-sheet-kind', 'ranking');
      await sheet.getByRole('button', { name: /^#1/ }).first().click();
      await expect(sheet).toHaveAttribute('data-sheet-kind', 'detail');
      await verifyFocusReturnsCamera(vp, `${vp.width}x${vp.height} Tab3-EntryExit`);

      // Switch to Tab 1 & Lamphun (51) for 100m Grid & cross-province Travel OD routes
      const popTabBtn = page
        .getByRole('button', { name: /ประชากร|Population/i })
        .first();
      await popTabBtn.click();
      await filterBtn.click();
      const lamphunRes = page.waitForResponse(
        (res) =>
          res.url().includes('/api/geo/geonext/ows') &&
          res.url().includes('LAMPHUN') &&
          res.ok(),
      );
      await page.getByRole('button', { name: 'ลำพูน', exact: true }).click();
      await lamphunRes;

      // 3) Tab 1: 100m Grid HotspotDetailCard (via coordinate search in Lamphun)
      await filterBtn.click();
      await expect(sheet).toHaveAttribute('data-sheet-kind', 'filters');
      await page.getByRole('button', { name: /Grid 100 ม\.|100m Grid/i }).click();
      const searchInput = page.locator('#filter-search');
      await searchInput.fill('18.5707, 99.0447');
      await searchInput.press('Enter');
      await expect(sheet).toHaveAttribute('data-sheet-kind', 'detail', {
        timeout: 10000,
      });
      await verifyFocusReturnsCamera(vp, `${vp.width}x${vp.height} Tab1-Grid100m`);

      // 4) Tab 2: Travel OD RouteDetailCard (Lamphun cross-province route)
      const travelTabBtn = page
        .getByRole('button', { name: /เดินทาง|การเดินทาง|Travel/i })
        .first();
      await travelTabBtn.click();
      await page.waitForTimeout(600);
      await top10Btn.click();
      await expect(sheet).toHaveAttribute('data-sheet-kind', 'ranking');
      await sheet.getByRole('button', { name: /^#1/ }).first().click();
      await expect(sheet).toHaveAttribute('data-sheet-kind', 'detail');
      await verifyFocusReturnsCamera(vp, `${vp.width}x${vp.height} Tab2-TravelOD`);
    }

    expect(pageErrors).toEqual([]);
  });

  test('Fit map to province centers Lamphun cleanly after 100m Grid Detail Card focus (no double-padding)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const viewports = [
      { width: 390, height: 844 },
      { width: 667, height: 375 },
    ] as const;

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await waitForInitialMigrationLoad(page);

      const filterBtn = page
        .getByRole('button', { name: /ตัวกรอง|Filters/ })
        .first();
      const sheet = page.locator('[data-slot="mobile-bottom-sheet"]');

      // Switch to Lamphun (51) -> 100m Grid -> open HotspotDetailCard at 18.5707, 99.0447
      await filterBtn.click();
      await page.getByRole('button', { name: 'ลำพูน', exact: true }).click();
      await filterBtn.click();
      await page.getByRole('button', { name: /Grid 100 ม\.|100m Grid/i }).click();
      const searchInput = page.locator('#filter-search');
      await searchInput.fill('18.5707, 99.0447');
      await searchInput.press('Enter');
      await expect(sheet).toHaveAttribute('data-sheet-kind', 'detail', {
        timeout: 10000,
      });

      // Click Focus on 100m Grid Detail Card (sets easeTo padding on MapLibre transform)
      await sheet
        .getByRole('button', { name: /โฟกัสตำแหน่งนี้บนแผนที่|Focus on map/i })
        .click();
      await page.waitForTimeout(300);

      // Now click Fit map to province while Detail Card is open -> must reset padding before fitBounds
      const fitProvinceBtn = page.getByRole('button', {
        name: 'ซูมกลับพอดีจังหวัด',
      });
      await fitProvinceBtn.click();
      await page.waitForTimeout(350);

      // Verify live MapLibre zoom zoomed back out to province scale (<= 11.2, not stuck at 15 from failed double-padding)
      const camZoom = await page.evaluate(() => {
        const el = document.querySelector('[data-hud-mode]');
        if (!el) return null;
        const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
        if (!key) return null;
        let fiber = (el as unknown as Record<string, unknown>)[key] as {
          memoizedState?: { memoizedState?: unknown; next?: unknown };
          return?: unknown;
        } | null;
        while (fiber) {
          let s = fiber.memoizedState;
          let guard = 0;
          while (s && guard++ < 80) {
            const v = s.memoizedState as {
              current?: { getZoom?: () => number };
            } | null;
            if (v?.current && typeof v.current.getZoom === 'function') {
              return v.current.getZoom();
            }
            s = s.next as typeof s;
          }
          fiber = fiber.return as typeof fiber;
        }
        return null;
      });
      expect(camZoom).not.toBeNull();
      if (camZoom !== null) {
        expect(
          camZoom,
          `${vp.width}x${vp.height} Fit-Province zoom after Grid 100m Detail Card`,
        ).toBeLessThanOrEqual(11.5);
      }
    }

    expect(pageErrors).toEqual([]);
  });

  test('shows no-subdistrict-data status pill immediately on Mobile without opening Filters and hides it on Desktop', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // Mock WFS OWS responses deterministically so this pure UI-pill test never
    // collides with /api/geo's 120 req/min WFS rate limit late in the full suite.
    await page.route('**/api/geo/geonext/ows**', async (route) => {
      const url = route.request().url();
      if (url.includes('thailand_provinces')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            type: 'FeatureCollection',
            features: [
              { type: 'Feature', geometry: null, properties: { pro_code: '50', pro_th: 'เชียงใหม่', pro_en: 'CHIANG MAI' } },
              { type: 'Feature', geometry: null, properties: { pro_code: '51', pro_th: 'ลำพูน', pro_en: 'LAMPHUN' } },
              { type: 'Feature', geometry: null, properties: { pro_code: '45', pro_th: 'ร้อยเอ็ด', pro_en: 'ROI ET' } },
            ],
          }),
        });
        return;
      }
      if (url.includes('mobility_migration') && url.includes('LAMPHUN')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ type: 'FeatureCollection', features: [] }),
        });
        return;
      }
      if (url.includes('mobility_migration')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: {
                  type: 'Polygon',
                  coordinates: [[[98.95, 18.78], [98.99, 18.78], [98.99, 18.81], [98.95, 18.81], [98.95, 18.78]]],
                },
                properties: {
                  tam_code: '500101',
                  amp_code: '5001',
                  pro_code: '50',
                  tam_th: 'ศรีภูมิ',
                  amp_th: 'เมืองเชียงใหม่',
                  pro_th: 'เชียงใหม่',
                  tam_en: 'Si Phum',
                  amp_en: 'Mueang Chiang Mai',
                  pro_en: 'CHIANG MAI',
                  has_data: true,
                  population: 10000,
                  center_lng: 98.97,
                  center_lat: 18.795,
                },
              },
            ],
          }),
        });
        return;
      }
      await route.continue().catch(() => {});
    });

    // 1. Mobile Portrait (390x844): select Lamphun (51) -> pill appears immediately after Filters closes
    await page.setViewportSize({ width: 390, height: 844 });
    await waitForInitialMigrationLoad(page);

    const filterBtn = page
      .getByRole('button', { name: /ตัวกรอง|Filters/ })
      .first();
    await filterBtn.click();
    await page.getByRole('button', { name: 'ลำพูน', exact: true }).click();

    const noSubdistrictPill = page.locator(
      '[data-slot="map-no-subdistrict-pill"]',
    );
    await expect(noSubdistrictPill).toBeVisible({ timeout: 6000 });
    await expect(noSubdistrictPill).toContainText('ไม่มีข้อมูลรายตำบล');
    const noSubMetrics = await noSubdistrictPill
      .locator('span.truncate')
      .evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      }));
    expect(noSubMetrics.scrollWidth).toBeLessThanOrEqual(
      noSubMetrics.clientWidth + 1,
    );

    // Must sit cleanly inside the asymmetric safe lane (>= 8px from Top 10 and map controls)
    const pillBox = await noSubdistrictPill.boundingBox();
    const top10Box = await page
      .getByRole('button', { name: /Top 10/i })
      .first()
      .boundingBox();
    const ctrlBox = await page
      .locator('.maplibregl-ctrl-top-right')
      .boundingBox();
    expect(pillBox).not.toBeNull();
    expect(top10Box).not.toBeNull();
    expect(ctrlBox).not.toBeNull();
    if (pillBox && top10Box && ctrlBox) {
      expect(pillBox.x - (top10Box.x + top10Box.width)).toBeGreaterThanOrEqual(
        8,
      );
      expect(ctrlBox.x - (pillBox.x + pillBox.width)).toBeGreaterThanOrEqual(8);
    }

    // 2. Desktop (1280x720): must NOT render duplicate map pill (Sidebar already displays it)
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(noSubdistrictPill).toBeHidden({ timeout: 5000 });

    // 3. Mobile Portrait (390x844) in Grid 100m on Chiang Mai (50) -> shows Grid Lamphun-only pill immediately
    await page.setViewportSize({ width: 390, height: 844 });
    await filterBtn.click();
    await page.getByRole('button', { name: 'เชียงใหม่', exact: true }).click();
    await filterBtn.click();
    await page.getByRole('button', { name: /Grid 100 ม\.|100m Grid/i }).click();
    await page.getByRole('button', { name: 'ปิดตัวกรอง', exact: true }).click();

    const noGridPill = page.locator('[data-slot="map-no-grid-pill"]');
    await expect(noGridPill).toBeVisible({ timeout: 6000 });
    await expect(noGridPill).toContainText('Grid 100 ม. มีเฉพาะลำพูน');
    const noGridMetrics = await noGridPill
      .locator('span.truncate')
      .evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      }));
    expect(noGridMetrics.scrollWidth).toBeLessThanOrEqual(
      noGridMetrics.clientWidth + 1,
    );

    await page.unroute('**/api/geo/geonext/ows**');
    expect(pageErrors).toEqual([]);
  });
});
