import { expect, test } from '@playwright/test';

test.describe('PopFlow Thailand smoke & layout checks', () => {
  test('loads without page errors and opens Data Dictionary modal', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await expect(page.getByText('PopFlow Thailand')).toBeVisible();
    await expect(page.getByText('ค้นหาและตัวกรอง')).toBeVisible();

    await page.getByRole('button', { name: 'เกี่ยวกับข้อมูลและแหล่งที่มา' }).click();
    await expect(
      page.getByRole('dialog', { name: 'แหล่งที่มาและคำอธิบายข้อมูล' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'ปิดหน้าต่างข้อมูล' }).click();
    await expect(
      page.getByRole('dialog', { name: 'แหล่งที่มาและคำอธิบายข้อมูล' }),
    ).toBeHidden();

    expect(pageErrors).toEqual([]);
  });

  test('switches tabs, switches scoped province, and resets filters', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await expect(page.getByText('ประชากรในพื้นที่ (คน)')).toBeVisible();
    await expect(page.getByText('ประเภทการย้ายถิ่น')).toBeHidden();

    await page.getByRole('button', { name: /3\. เข้า-ออกเขต/ }).click();
    await expect(
      page.getByText('สุทธิย้ายเข้า (+) / ย้ายออก (–) (คน)'),
    ).toBeVisible();
    await expect(page.getByText('ประเภทการย้ายถิ่น')).toBeVisible();

    await page.getByRole('button', { name: /2\. การเดินทาง/ }).click();
    await expect(
      page.getByText('ความหนาแน่นการเดินทาง (เที่ยว/ชม.)'),
    ).toBeVisible();
    await expect(page.getByText('ปริมาณเดินทางขั้นต่ำ')).toBeVisible();

    const lamphunBtn = page.getByRole('button', { name: 'ลำพูน', exact: true });
    await lamphunBtn.click();
    const resetBtn = page.getByRole('button', { name: 'รีเซ็ต' });
    await expect(resetBtn).toBeHidden();
    const searchInput = page.getByPlaceholder(/ค้นหา/);
    await searchInput.fill('เมือง');
    await expect(resetBtn).toBeVisible();
    await expect(resetBtn).toBeEnabled();
    await resetBtn.click();
    await expect(resetBtn).toBeHidden();
    await expect(searchInput).toHaveValue('');
    await expect(lamphunBtn).toHaveAttribute('aria-pressed', 'true');
  });

  test('avoids FilterPanel & MapLegend overlap on Fold Landscape (860x744)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 860, height: 744 });
    await page.goto('/');
    await page.getByRole('button', { name: /2\. การเดินทาง/ }).click();

    const filterBox = await page
      .getByText('ค้นหาและตัวกรอง')
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
      .boundingBox();
    const legendBox = await page
      .getByText('ความหนาแน่นการเดินทาง (เที่ยว/ชม.)')
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
      .boundingBox();

    expect(filterBox).not.toBeNull();
    expect(legendBox).not.toBeNull();
    if (filterBox && legendBox) {
      expect(filterBox.x + filterBox.width).toBeLessThanOrEqual(legendBox.x + 1);
    }
  });

  test('keeps FilterPanel compact in portrait mode (744x860)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 744, height: 860 });
    await page.goto('/');

    await page.getByRole('button', { name: /ตัวกรอง/ }).click();
    const sheet = page.locator('[data-slot="mobile-bottom-sheet"]');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText('ค้นหาและตัวกรอง')).toBeVisible();
    const sheetBox = await sheet.boundingBox();
    const tabBarBox = await page
      .locator('[data-slot="mobile-bottom-tab-bar"]')
      .boundingBox();

    expect(sheetBox).not.toBeNull();
    expect(tabBarBox).not.toBeNull();
    if (sheetBox && tabBarBox) {
      expect(sheetBox.width).toBeLessThanOrEqual(744);
      expect(sheetBox.height).toBeLessThanOrEqual(480);
      expect(sheetBox.y + sheetBox.height).toBeLessThanOrEqual(tabBarBox.y + 2);
    }
  });

  test('checks Mobile (390x844) layout for FilterPanel, RankingPanel, Legend & ScaleControl', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const legendBox = await page
      .locator('[data-slot="mobile-legend-bar"]')
      .boundingBox();
    const tabBarBox = await page
      .locator('[data-slot="mobile-bottom-tab-bar"]')
      .boundingBox();
    const scaleBox = await page.locator('.maplibregl-ctrl-scale').boundingBox();

    expect(legendBox).not.toBeNull();
    expect(tabBarBox).not.toBeNull();
    expect(scaleBox).not.toBeNull();
    if (legendBox && tabBarBox && scaleBox) {
      expect(scaleBox.y + scaleBox.height).toBeLessThanOrEqual(legendBox.y + 1);
      expect(legendBox.y + legendBox.height).toBeLessThanOrEqual(
        tabBarBox.y + 1,
      );
    }

    await page.getByRole('button', { name: /ตัวกรอง/ }).click();
    const filterSheet = page.locator('[data-slot="mobile-bottom-sheet"]');
    await expect(filterSheet.getByText('ค้นหาและตัวกรอง')).toBeVisible();
    const filterBox = await filterSheet.boundingBox();
    expect(filterBox).not.toBeNull();
    if (filterBox && tabBarBox) {
      expect(filterBox.x + filterBox.width).toBeLessThanOrEqual(390);
      expect(filterBox.height).toBeLessThanOrEqual(480);
      expect(filterBox.y + filterBox.height).toBeLessThanOrEqual(
        tabBarBox.y + 2,
      );
    }

    await page.getByRole('button', { name: 'ปิดตัวกรอง' }).click();
    await page.getByRole('button', { name: 'Top 10 อันดับ' }).click();
    const rankingSheet = page.locator('[data-slot="mobile-bottom-sheet"]');
    await expect(rankingSheet.getByText('Top 10 ตำบลยอดสูงสุด')).toBeVisible();
    const rankingBox = await rankingSheet.boundingBox();
    expect(rankingBox).not.toBeNull();
    if (rankingBox && tabBarBox) {
      expect(rankingBox.x).toBeGreaterThanOrEqual(0);
      expect(rankingBox.x + rankingBox.width).toBeLessThanOrEqual(390);
      expect(rankingBox.y + rankingBox.height).toBeLessThanOrEqual(
        tabBarBox.y + 2,
      );
    }
  });

  test('checks Laptop (1024x768) layout for FilterPanel, ScaleControl, Legend & RankingPanel', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/');
    await page.getByRole('button', { name: /2\. การเดินทาง/ }).click();

    const filterBox = await page
      .getByText('ค้นหาและตัวกรอง')
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
      .boundingBox();
    const legendBox = await page
      .getByText('ความหนาแน่นการเดินทาง (เที่ยว/ชม.)')
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
      .boundingBox();
    const scaleBox = await page.locator('.maplibregl-ctrl-scale').boundingBox();

    expect(filterBox).not.toBeNull();
    expect(legendBox).not.toBeNull();
    expect(scaleBox).not.toBeNull();
    if (filterBox && legendBox && scaleBox) {
      expect(filterBox.x + filterBox.width).toBeLessThanOrEqual(legendBox.x + 1);
      expect(filterBox.y + filterBox.height).toBeLessThanOrEqual(scaleBox.y + 1);
    }

    await page.getByRole('button', { name: 'Top 10 อันดับ' }).click();
    const rankingBox = await page
      .getByText('Top 10 เส้นทางหนาแน่นสุด')
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
      .boundingBox();
    expect(rankingBox).not.toBeNull();
    if (rankingBox && filterBox) {
      expect(filterBox.x + filterBox.width).toBeLessThanOrEqual(rankingBox.x + 1);
      expect(rankingBox.x + rankingBox.width).toBeLessThanOrEqual(1024);
    }
  });

  test('updates DistrictDetailCard demographics and month when filters change', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const searchInput = page.getByPlaceholder(/ค้นหา/);
    await searchInput.click();
    await searchInput.fill('สุเทพ');
    await page.getByRole('option', { name: /ต\.สุเทพ/ }).first().click();

    const detailCard = page
      .getByRole('heading', { name: 'ต.สุเทพ' })
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await expect(detailCard).toBeVisible();
    await expect(detailCard.getByText(/ที่มา:.*ต\.ค\. 68/)).toBeVisible();

    await page
      .getByRole('button', { name: 'ตัวกรองเพิ่มเติม', exact: true })
      .click();
    await page.locator('label', { hasText: 'หญิง' }).click();

    await expect(detailCard.getByText('จำนวนตามตัวกรอง')).toBeVisible();
    await expect(detailCard.getByText('100.0%', { exact: true })).toBeVisible();
    await expect(detailCard.getByText('0.0%', { exact: true })).toBeVisible();
    await expect(detailCard.getByText('0', { exact: true }).first()).toBeVisible();

    await page.locator('#filter-migration-month').click();
    await page.getByRole('option', { name: 'ก.ย. 68' }).click();
    await expect(detailCard.getByText(/ก\.ย\. 68/)).toBeVisible();
  });

  for (const vp of [
    { width: 844, height: 390 },
    { width: 667, height: 375 },
  ]) {
    test(`keeps Mobile Landscape (${vp.width}x${vp.height}) compact without clipping or overlap`, async ({
      page,
    }) => {
      await page.setViewportSize(vp);
      await page.goto('/');

      const filterToggle = page.getByRole('button', { name: /ตัวกรอง/ });
      await expect(filterToggle).toBeVisible();
      await expect(page.getByText('ค้นหาและตัวกรอง')).toBeHidden();

      const legendBox = await page
        .locator('[data-slot="mobile-legend-bar"]')
        .boundingBox();
      expect(legendBox).not.toBeNull();
      if (legendBox) {
        expect(legendBox.y + legendBox.height).toBeLessThanOrEqual(vp.height);
      }

      await filterToggle.click();
      const filterSheet = page.locator('[data-slot="mobile-bottom-sheet"]');
      await expect(filterSheet.getByText('ค้นหาและตัวกรอง')).toBeVisible();
      const filterScrollBox = await filterSheet.boundingBox();
      expect(filterScrollBox).not.toBeNull();
      if (filterScrollBox && legendBox) {
        expect(filterScrollBox.y + filterScrollBox.height).toBeLessThanOrEqual(
          vp.height,
        );
        expect(filterScrollBox.x + filterScrollBox.width).toBeLessThanOrEqual(
          legendBox.x + 1,
        );
      }

      await page.getByRole('button', { name: 'Top 10 อันดับ' }).click();
      const rankingSheet = page.locator('[data-slot="mobile-bottom-sheet"]');
      await expect(
        rankingSheet.getByRole('heading', { name: /Top 10/ }),
      ).toBeVisible();
      const rankingBox = await rankingSheet.boundingBox();
      expect(rankingBox).not.toBeNull();
      if (rankingBox && legendBox) {
        expect(rankingBox.y + rankingBox.height).toBeLessThanOrEqual(vp.height);
        expect(rankingBox.x + rankingBox.width).toBeLessThanOrEqual(
          legendBox.x + 1,
        );
      }
    });
  }

  test('renders /gate passcode page cleanly in TH/EN on 360x800 and leaves / open when DEMO_ACCESS_CODE is unset', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/gate');

    await expect(
      page.getByRole('heading', { name: 'PopFlow Thailand' }),
    ).toBeVisible();
    await expect(page.locator('#gate-passcode')).toBeVisible();
    await expect(page.getByRole('button', { name: 'เข้าสู่ระบบ' })).toBeVisible();

    // Switch to EN live on /gate
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Unlock Demo' })).toBeVisible();

    // Without DEMO_ACCESS_CODE, root / loads normally without redirecting to /gate
    await page.goto('/');
    await expect(page).not.toHaveURL(/\/gate/);
    await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({
      timeout: 15000,
    });
  });
});
