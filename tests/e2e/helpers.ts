import { expect, type Page } from '@playwright/test';

export async function waitForInitialMigrationLoad(
  page: Page,
  url: string = '/',
) {
  const initialLoadRes = page.waitForResponse(
    (res) =>
      res.url().includes('/api/geo/geonext/ows') &&
      res.url().includes('mobility_migration') &&
      res.ok(),
  );
  await page.goto(url);
  await initialLoadRes;
}

export async function assertSliderTicksAlignedAndSeparated(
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
