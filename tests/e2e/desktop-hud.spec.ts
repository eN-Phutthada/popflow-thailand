import { expect, test } from '@playwright/test';
import { waitForInitialMigrationLoad } from './helpers';

test.describe('PopFlow Thailand Desktop HUD workflows & motion', () => {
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

  test('clears district cards, compare modals, search query, and OD focus when switching provinces', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await waitForInitialMigrationLoad(page);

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
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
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

  test('shows off-screen Back-to pill when panning away from selected subdistrict and refocuses cleanly', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await waitForInitialMigrationLoad(page);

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

    await waitForInitialMigrationLoad(page, '/?lang=en');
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
      await waitForInitialMigrationLoad(page, '/?lang=en');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');

      // 1. Rapid toggle More Filters open -> close -> open -> Escape
      const moreBtn = page.getByRole('button', {
        name: 'More filters',
        exact: true,
      });
      await moreBtn.click();
      await expect(page.getByText('More Filters', { exact: true })).toBeVisible();
      await moreBtn.click();
      await moreBtn.click();
      await expect(page.getByText('More Filters', { exact: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByText('More Filters', { exact: true })).toBeHidden();

      // 2. Rapid toggle RankingPanel open -> close -> open -> Escape
      const top10Btn = page.getByRole('button', {
        name: 'Top 10 Ranking',
        exact: true,
      });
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
    await waitForInitialMigrationLoad(page, '/?lang=en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    const indicator = page.locator('[data-slot="sidebar-active-indicator"]');
    await expect(indicator).toBeVisible();

    const expectIndicatorMatchesButton = async (
      btnLocator: ReturnType<typeof page.getByRole>,
    ) => {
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
    const subdistrictBtn = viewGroup.getByRole('button', {
      name: 'Subdistrict',
    });
    await gridBtn.click();
    await expect(
      page
        .locator('#filter-migration-month')
        .locator('xpath=ancestor::*[@inert][1]'),
    ).toHaveCount(1);

    await subdistrictBtn.click();
    await expect(
      page
        .locator('#filter-migration-month')
        .locator('xpath=ancestor::*[@inert][1]'),
    ).toHaveCount(0);

    // Rapid tab switches keep collapsed sections inert and search dropdown unclipped
    await travelTab.click();
    await popTab.click();
    const searchInput = page.locator('#filter-search');
    await searchInput.click();
    await searchInput.fill('suthep');
    await expect(page.getByRole('listbox').first()).toBeVisible();
    await expect(
      page.getByRole('option', { name: /Suthep/ }).first(),
    ).toBeVisible();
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
    await page
      .getByRole('button', { name: 'Close more filters', exact: true })
      .click();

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
    const scrollContainer = page.locator(
      '[data-slot="secondary-scroll-container"]',
    );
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
});
