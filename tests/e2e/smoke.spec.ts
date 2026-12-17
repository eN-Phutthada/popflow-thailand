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

  test('switches tabs and resets travel filters', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.getByRole('button', { name: /2\. การเดินทาง/ }).click();
    await expect(page.getByText('ความหนาแน่นการเดินทาง (คน/วัน)')).toBeVisible();
    await expect(page.getByText('ช่วงเวลาเร่งด่วน')).toBeVisible();

    await page.getByRole('button', { name: 'เช้า', exact: true }).click();
    const resetBtn = page.getByRole('button', { name: 'รีเซ็ต' });
    await expect(resetBtn).toBeEnabled();
    await resetBtn.click();
    await expect(resetBtn).toBeDisabled();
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
      .getByText('ความหนาแน่นการเดินทาง (คน/วัน)')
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
    const filterBox = await page
      .getByText('ค้นหาและตัวกรอง')
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
      .boundingBox();

    expect(filterBox).not.toBeNull();
    if (filterBox) {
      expect(filterBox.width).toBeLessThanOrEqual(400);
      expect(filterBox.height).toBeLessThanOrEqual(460);
    }
  });

  test('supports keyboard shortcuts (1/2/3, /, Escape)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.getByRole('button', { name: /1\. จำนวนประชากร/ }).click();

    await page.keyboard.press('2');
    await expect(page.getByText('ความหนาแน่นการเดินทาง (คน/วัน)')).toBeVisible();

    await page.keyboard.press('3');
    await expect(
      page.getByText('สุทธิเข้า (+) / ออก (–) เขต (คน/วัน)'),
    ).toBeVisible();

    await page.keyboard.press('1');
    await expect(page.getByText('จำนวนประชากร (คน)')).toBeVisible();

    await page.keyboard.press('/');
    const searchInput = page.getByPlaceholder('ค้นหาจังหวัด / เขต / อำเภอ...');
    await expect(searchInput).toBeFocused();
  });

  test('checks Mobile (390x844) layout for FilterPanel, RankingPanel, Legend & ScaleControl', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const legendBox = await page
      .getByText('จำนวนประชากร (คน)')
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
      .boundingBox();
    const scaleBox = await page.locator('.maplibregl-ctrl-scale').boundingBox();

    expect(legendBox).not.toBeNull();
    expect(scaleBox).not.toBeNull();
    if (legendBox && scaleBox) {
      expect(scaleBox.y + scaleBox.height).toBeLessThanOrEqual(legendBox.y + 1);
    }

    await page.getByRole('button', { name: /ตัวกรอง/ }).click();
    const filterBox = await page
      .getByText('ค้นหาและตัวกรอง')
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
      .boundingBox();
    expect(filterBox).not.toBeNull();
    if (filterBox) {
      expect(filterBox.x + filterBox.width).toBeLessThanOrEqual(390);
      expect(filterBox.height).toBeLessThanOrEqual(465);
    }

    await page.getByRole('button', { name: 'ปิดตัวกรอง' }).click();
    await page.getByRole('button', { name: 'Top 10 อันดับ' }).click();
    const rankingBox = await page
      .getByText('Top 10 ประชากรสูงสุด')
      .locator('xpath=ancestor::div[contains(@class,"rounded-t-2xl")][1]')
      .boundingBox();
    expect(rankingBox).not.toBeNull();
    if (rankingBox) {
      expect(rankingBox.x).toBeGreaterThanOrEqual(0);
      expect(rankingBox.x + rankingBox.width).toBeLessThanOrEqual(390);
      expect(rankingBox.y + rankingBox.height).toBeLessThanOrEqual(844);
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
      .getByText('ความหนาแน่นการเดินทาง (คน/วัน)')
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
      .locator('xpath=ancestor::div[contains(@class,"md:rounded-2xl")][1]')
      .boundingBox();
    expect(rankingBox).not.toBeNull();
    if (rankingBox && filterBox) {
      expect(filterBox.x + filterBox.width).toBeLessThanOrEqual(rankingBox.x + 1);
      expect(rankingBox.x + rankingBox.width).toBeLessThanOrEqual(1024);
    }
  });
});
