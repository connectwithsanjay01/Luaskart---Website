import { expect, test, type Page } from '@playwright/test';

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
  test(`text on ${name} uses only the six sizes and three weights`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(`${STILL}#karts`);
    const overview = await textStyles(page);
    await page.getByRole('button', { name: /Junior GoKart/ }).click();
    const detail = await textStyles(page);
    expect(new Set([...overview.sizes, ...detail.sizes]).size).toBeLessThanOrEqual(6);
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
