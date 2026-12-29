import { expect, test } from '@playwright/test';
import { waitForInitialMigrationLoad } from './helpers';

test.describe('PopFlow Thailand bilingual TH/EN & keyboard accessibility', () => {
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

    await waitForInitialMigrationLoad(page);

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
        expect(
          chip.labelTruncated,
          `${locale} chip "${chip.text}" truncated`,
        ).toBe(false);
        expect(
          chip.btnTruncated,
          `${locale} Only button for "${chip.text}" truncated`,
        ).toBe(false);
        expect(
          chip.overlapsLabel,
          `${locale} Only button overlaps "${chip.text}" label`,
        ).toBe(false);
        expect(
          chip.overlapsHeader,
          `${locale} Only button overlaps group header near "${chip.text}"`,
        ).toBe(false);
      }
    };

    // TH More Filters: verify all 12 split chips have zero truncation and zero overlap
    await page
      .getByRole('button', { name: 'ตัวกรองเพิ่มเติม', exact: true })
      .click();
    await assertSplitChipsIntegrity('th');
    await page
      .getByRole('button', { name: 'ปิดตัวกรองเพิ่มเติม', exact: true })
      .click();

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
      page
        .getByRole('heading', { name: 'Top 10 Subdistricts' })
        .locator('..')
        .getByText(/Chiang Mai.*people/),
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
      expect(
        Math.abs(labelBoxAfterHover.x - labelBoxBeforeHover.x),
      ).toBeLessThanOrEqual(0.5);
    }
    await onlyAge18Btn.click();
    await expect(page.locator('#demographic-age-age18To25')).toBeChecked();
    await expect(
      page.locator('#demographic-age-ageLessthan18'),
    ).not.toBeChecked();
    await expect(page.locator('#demographic-age-age26To35')).not.toBeChecked();
    await expect(page.locator('#demographic-age-age36To45')).not.toBeChecked();
    await expect(page.locator('#demographic-age-age46To60')).not.toBeChecked();
    await expect(
      page.locator('#demographic-age-ageMorethan60'),
    ).not.toBeChecked();
    await page.getByRole('button', { name: 'All', exact: true }).first().click();
    await expect(page.locator('#demographic-age-ageLessthan18')).toBeChecked();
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

  test('supports bidirectional cross-language search (TH UI + EN query and EN UI + TH query)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    // 1. TH UI + EN queries (subdistrict & province)
    await waitForInitialMigrationLoad(page);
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
    await waitForInitialMigrationLoad(page, '/?lang=en');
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

    await waitForInitialMigrationLoad(page, '/?lang=en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    // 1. Escape closes More Filters -> Ranking -> DistrictDetailCard in order
    const searchInput = page.locator('#filter-search');
    await searchInput.click();
    await searchInput.fill('suthep');
    await page.getByRole('option', { name: /Suthep/ }).first().click();
    await expect(
      page.getByRole('heading', { name: 'Suthep', exact: true }),
    ).toBeVisible();

    await page
      .getByRole('button', { name: 'Top 10 Ranking', exact: true })
      .click();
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

    await page
      .getByRole('button', { name: 'Top 10 Ranking', exact: true })
      .click();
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
      if (
        url.includes('/api/geo/geonext/wms') &&
        url.includes('geonext%3Alabels')
      ) {
        labelUrls.push(decodeURIComponent(url));
      } else if (
        url.includes('/api/geo/geonext/wms') &&
        url.includes('geonext:labels')
      ) {
        labelUrls.push(url);
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await waitForInitialMigrationLoad(page, '/?lang=en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect
      .poll(() => labelUrls.length, { timeout: 8000 })
      .toBeGreaterThan(0);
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
      expect(sec1280Box.y + sec1280Box.height).toBeLessThanOrEqual(
        leg1280Box.y,
      );
    }
    await page
      .getByRole('button', { name: 'Close more filters', exact: true })
      .click();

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
    await expect(
      page.getByText('Search & Filters', { exact: true }),
    ).toBeHidden();

    await page
      .getByRole('button', { name: 'Top 10 Ranking', exact: true })
      .click();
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
    await expect(
      page.getByText('Search & Filters', { exact: true }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(
      page.getByText('Search & Filters', { exact: true }),
    ).toBeHidden();

    expect(pageErrors).toEqual([]);
  });
});
