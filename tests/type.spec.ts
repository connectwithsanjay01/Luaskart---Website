import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

test.use({ contextOptions: { reducedMotion: 'reduce' } });
const STILL = '/?quality=static';

/** Font family, size and weight of every element that directly holds visible text. */
const textStyles = (page: Page) => page.evaluate(() => {
  const styles = [...document.querySelectorAll<HTMLElement>('body *')]
    .filter((node) => !['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(node.tagName) && [...node.childNodes].some((child) => child.nodeType === 3 && child.textContent!.trim()))
    .map((node) => getComputedStyle(node));
  const unique = (values: string[]) => [...new Set(values)].sort();
  return {
    sizes: unique(styles.map((style) => style.fontSize)),
    families: unique(styles.map((style) => style.fontFamily.split(',')[0].replaceAll('"', ''))),
    weights: unique(styles.map((style) => style.fontWeight)),
  };
});

for (const [name, viewport] of Object.entries({ desktop: { width: 1440, height: 860 }, tablet: { width: 820, height: 1180 }, phone: { width: 390, height: 844 } })) {
  test(`text on ${name} uses only the seven sizes and three weights`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(`${STILL}#karts`);
    const overview = await textStyles(page);
    await page.getByRole('button', { name: /Junior GoKart/ }).click();
    const detail = await textStyles(page);
    expect(new Set([...overview.sizes, ...detail.sizes]).size).toBeLessThanOrEqual(7);
    expect(overview.families).toEqual(['Anek Display', 'Anek Text']);
    expect(overview.weights).toEqual(['400', '600', '800']);
    // Nothing on the page is too small to read comfortably.
    expect(Math.min(...overview.sizes.map(parseFloat))).toBeGreaterThanOrEqual(13);
  });
}

test('only the two main font files download, and both are used', async ({ page }) => {
  const fonts: string[] = [];
  page.on('request', (request) => { if (request.resourceType() === 'font') fonts.push(request.url().split('/').pop()!); });
  await page.goto(STILL);
  await page.evaluate(() => document.fonts.ready);
  expect([...new Set(fonts)].sort()).toEqual(['anek-display.woff2', 'anek-text.woff2']);
  expect(await page.evaluate(() => ['800 40px "Anek Display"', '400 16px "Anek Text"', '600 16px "Anek Text"'].every((font) => document.fonts.check(font)))).toBe(true);
});

test('accented names and the rupee sign use the same typeface', async ({ page }) => {
  await page.goto(STILL);
  const loaded = await page.evaluate(async () => (await document.fonts.load('400 16px "Anek Text"', '₹ ā')).length);
  expect(loaded).toBeGreaterThan(0);
});

test('layout survives a doubled browser text size', async ({ page }) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    // The same setting a reader changes in the browser's own preferences.
    const session = await page.context().newCDPSession(page);
    await session.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
    await page.goto(STILL);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('32px');
    const cut = await page.evaluate(() => [...document.querySelectorAll('main h1, main h2, main h3, main p, main li, footer a, nav a')]
      .filter((node) => { const box = node.getBoundingClientRect(); return box.width > 0 && (box.right > innerWidth + 1 || node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).display === 'block'); }).map((node) => node.textContent!.trim().slice(0, 40)));
    expect(cut, `${width}px`).toEqual([]);
    // The longest headline word stays whole: each line is at least one word, so there are at most four lines.
    const lines = await page.locator('h1').evaluate((node) => Math.round(node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).lineHeight)));
    expect(lines).toBeLessThanOrEqual(4);
  }
});

const channel = (value: number) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
const luminance = (r: number, g: number, b: number) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

// Automated accessibility checks skip text over pictures, so the brightest pixels behind it are measured here.
for (const [width, height] of [[390, 844], [820, 1180], [730, 674], [1000, 810], [1024, 700], [1440, 860], [740, 360]]) {
  test(`hero text is readable over the picture at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(STILL);
    const boxes = await page.evaluate(() => [...document.querySelectorAll('[data-hero-title] span, [data-hero-text]')].flatMap((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return [...range.getClientRects()].map((box) => ({ left: Math.floor(box.x), top: Math.floor(box.y), width: Math.floor(box.width), height: Math.floor(box.height), large: node.matches('span') }));
    }));
    if (width >= 600) expect(boxes.filter((box) => box.large)).toHaveLength(2);
    await page.addStyleTag({ content: '.hero-copy > * { color: transparent !important; text-shadow: none !important; }' });
    const picture = sharp(await page.screenshot());
    const chalk = luminance(242, 239, 232);
    for (const { large, ...area } of boxes) {
      const { data, info } = await picture.clone().extract(area).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const values: number[] = [];
      for (let i = 0; i < data.length; i += info.channels * 3) values.push(luminance(data[i], data[i + 1], data[i + 2]));
      const brightest = values.sort((a, b) => a - b)[Math.floor(values.length * 0.95)];
      expect((chalk + 0.05) / (brightest + 0.05)).toBeGreaterThanOrEqual(large ? 3 : 4.5);
    }
  });
}
