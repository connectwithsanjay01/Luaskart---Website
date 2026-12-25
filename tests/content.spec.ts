import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { achievements } from '../src/data/achievements';
import { social } from '../src/lib/icons';

const STILL = '/?quality=static';
test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('sections appear in the agreed order with the approved text', async ({ page }) => {
  await page.goto(STILL);
  const ids = await page.locator('[data-section]').evaluateAll((nodes) => nodes.map((node) => node.id));
  expect(ids).toEqual(['home', 'vision', 'karts', 'achievements', 'contact']);
  await expect(page.locator('h1')).toHaveText('Built for Performance. Driven by Passion.');
  await expect(page.getByRole('link', { name: 'Explore Our Karts' })).toHaveAttribute('href', '#karts');
  await expect(page.locator('#vision')).toContainText('To become a leading force in India’s go-karting industry by delivering accessible, high-performance and innovative karting solutions while contributing to the growth of the Indian motorsports ecosystem.');
  await expect(page.locator('#vision')).toContainText('To strengthen India’s motorsports ecosystem by delivering reliable, high-performance karts, making karting accessible, and promoting grassroots racing culture.');
});

test('shows exactly the twelve confirmed results', async ({ page }) => {
  await page.goto(STILL);
  const shown = await page.locator('#achievements li').allTextContents();
  expect(shown).toEqual(achievements.flatMap((group) => group.results));
  expect(shown).toHaveLength(12);
  await expect(page.locator('#achievements h3')).toHaveText(['AIMS 2026', 'GKDC 2026', 'GKDC 2025']);
});

test('contact links are correct and open safely', async ({ page }) => {
  await page.goto(STILL);
  for (const area of ['navigation', 'contentinfo'] as const) {
    await expect(page.getByRole(area).getByRole('link', { name: 'Email Us' })).toHaveAttribute('href', 'mailto:luaskart2015@gmail.com');
  }
  await expect(page.getByRole('link', { name: /crafted by Sanjay/ })).toHaveAttribute('href', 'mailto:connectwithsanjay01@gmail.com');
  for (const { name, href } of social) {
    const link = page.getByRole('link', { name: new RegExp(`^${name}`) });
    await expect(link).toHaveAttribute('href', href);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
  }
});

test('local links and images all resolve', async ({ page, request }) => {
  await page.goto(STILL);
  const targets = await page.evaluate(() => [
    ...[...document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')].map((a) => a.hash).filter((hash) => !document.querySelector(hash)),
  ]);
  expect(targets).toEqual([]);
  const files = await page.evaluate(() => [...document.querySelectorAll('img, link[href^="/"]')].map((n) => n.getAttribute('src') ?? n.getAttribute('href')!));
  for (const file of new Set([...files, '/social-preview.jpg', '/robots.txt', '/sitemap-index.xml'])) {
    expect((await request.get(file)).status(), file).toBe(200);
  }
  expect((await request.get('/no-such-page')).status()).toBe(404);
});

for (const width of [320, 390, 768, 1024, 1440, 2560]) {
  test(`nothing overflows sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 700 ? 740 : 900 });
    await page.goto(STILL);
    const overflow = await page.evaluate(() => {
      window.scrollTo(200, 0);
      return { moved: window.scrollX, wide: [...document.querySelectorAll('main h1, main h2, main h3, main p, main li, footer a, nav a')]
        .filter((n) => { const b = n.getBoundingClientRect(); return b.width > 0 && (b.right > innerWidth + 1 || b.left < -1); }).map((n) => n.textContent?.trim().slice(0, 40)) };
    });
    expect(overflow).toEqual({ moved: 0, wide: [] });
  });
}

test('the hero button stays clear of the navigation on a sideways phone', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await page.goto(STILL);
  const button = (await page.getByRole('link', { name: 'Explore Our Karts' }).boundingBox())!;
  const nav = (await page.getByRole('navigation', { name: 'Page sections' }).boundingBox())!;
  const headline = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
  expect(headline.y).toBeGreaterThanOrEqual(nav.y + nav.height - 1);
  expect(button.y + button.height).toBeLessThanOrEqual(page.viewportSize()!.height);
});

for (const [name, viewport] of Object.entries({ desktop: { width: 1366, height: 768 }, phone: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } })) {
  test(`accessibility check on ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(STILL);
    const scan = () => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect((await scan()).violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
    // Reaching a kart by keyboard must bring it out from under the section above.
    const card = page.getByRole('button', { name: /Junior GoKart/ });
    await card.focus();
    await expect.poll(() => card.evaluate((node) => {
      const box = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    })).toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Junior GoKart' })).toBeVisible();
    await page.waitForTimeout(300);
    expect((await scan()).violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
  });
}

test('the menu on a phone opens, closes and leads to a section', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(STILL);
  const nav = page.getByRole('navigation', { name: 'Page sections' });
  const links = nav.locator('.nav-menu').getByRole('link');
  await expect(links).toHaveCount(0);
  await nav.getByRole('button', { name: 'Menu' }).click();
  const close = nav.getByRole('button', { name: 'Close' });
  await expect(close).toHaveAttribute('aria-expanded', 'true');
  await expect(links).toHaveText(['Home', 'Vision', 'Karts', 'Achievements', 'Contact', 'Email Us']);
  // The page behind the menu cannot be reached, and the next stop for the keyboard is the first link.
  await expect(page.locator('main')).toHaveJSProperty('inert', true);
  await page.keyboard.press('Tab');
  await expect(links.first()).toBeFocused();
  expect((await new AxeBuilder({ page }).include('nav').analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');
  const menu = nav.getByRole('button', { name: 'Menu' });
  await expect(menu).toBeFocused();
  await expect(links).toHaveCount(0);
  await menu.click();
  await links.getByText('Achievements').click();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('main')).toHaveJSProperty('inert', false);
  await expect.poll(() => page.locator('#achievements').evaluate((node) => Math.abs(node.getBoundingClientRect().top))).toBeLessThan(2);
});

test('the bar stays readable over the yellow section', async ({ page }) => {
  // On this window the contact section is taller than the screen, so its content passes under the bar.
  await page.setViewportSize({ width: 740, height: 360 });
  await page.goto(STILL);
  const nav = page.locator('[data-nav]');
  await expect(nav).toHaveCSS('color', 'rgb(242, 239, 232)');
  await page.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' }));
  await expect(nav).toHaveCSS('color', 'rgb(10, 10, 11)');
  await expect.poll(() => nav.evaluate((node) => getComputedStyle(node, '::after').opacity)).toBe('1');
});
