import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

const live = (page: Page) => page.waitForSelector('html[data-stage="live"]', { timeout: 30_000 });
const jump = (page: Page, selector: string) => page.evaluate((s) => {
  document.documentElement.style.scrollBehavior = 'auto';
  document.querySelector(s)!.scrollIntoView();
}, selector);
function watchModels(page: Page) {
  const seen: string[] = [];
  page.on('request', (request) => { const name = request.url().match(/models\/(.+)\.glb/)?.[1]; if (name) seen.push(name); });
  return seen;
}

test('introduction plays once, then hands over to the hero', async ({ page }) => {
  await page.goto('/?quality=static');
  await expect(page.getByRole('dialog', { name: /introduction/ })).toBeVisible();
  await expect(page.locator('h1')).toBeVisible({ timeout: 6000 });
  await expect(page.locator('[data-intro]')).toHaveCount(0);
  await expect(page.locator('[data-home-logo]')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('dialog', { name: /introduction/ })).toBeHidden();
});

test('introduction can be skipped', async ({ page }) => {
  await page.goto('/?quality=static');
  await page.getByRole('button', { name: 'Skip intro' }).click();
  await expect(page.locator('h1')).toBeVisible({ timeout: 1500 });
});

test('works without 3D and downloads no models', async ({ page }) => {
  const models = watchModels(page);
  await page.goto('/?quality=static#karts');
  await expect(page.locator('html')).toHaveAttribute('data-stage', 'static');
  await expect(page.locator('.kart-still').first()).toBeVisible();
  await page.getByRole('button', { name: /Performance GoKart/ }).click();
  await expect(page.getByRole('heading', { name: 'Performance GoKart' })).toBeVisible();
  expect(models).toEqual([]);
});

test('models load only when needed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const models = watchModels(page);
  await page.goto('/?quality=detail');
  await live(page);
  await expect.poll(() => models, { timeout: 15_000 }).toContain('single-seater.detail');
  expect(models.filter((name) => !name.startsWith('single-seater'))).toEqual([]);
  expect(models[0]).toBe('single-seater.light');

  await jump(page, '#vision');
  await expect.poll(() => models.filter((name) => /^(double|junior|performance).*light$/.test(name)).length).toBe(3);
  expect(models.filter((name) => /^(double|junior|performance).*detail$/.test(name))).toEqual([]);

  await jump(page, '#karts');
  await page.getByRole('button', { name: /Junior GoKart/ }).click();
  await expect.poll(() => models).toContain('junior.detail');
  expect(models).not.toContain('performance.detail');
});

test('kart details open and close by button, Escape and browser Back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?quality=light#karts');
  const card = page.getByRole('button', { name: /Standard Double Seater/ });
  const back = page.getByRole('button', { name: 'All karts' });
  for (const close of [() => back.click(), () => page.keyboard.press('Escape'), () => page.goBack()]) {
    await card.click();
    await expect(back).toBeFocused();
    await close();
    await expect(card).toBeFocused();
  }
});

test('a failed model download leaves a still image in place', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/models/**', (route) => route.abort());
  await page.goto('/?quality=light#karts');
  await live(page);
  await expect(page.locator('.kart-still').first()).toHaveCSS('opacity', '1');
  await expect(page.getByRole('button', { name: /Junior GoKart/ })).toBeVisible();
});

test('scrolling drives the kart past Vision and Mission into the garage', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('intro', 'seen'));
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.goto('/?quality=light');
  await live(page);
  const html = page.locator('html');
  const nav = page.getByRole('navigation', { name: 'Page sections' });
  await expect(html).toHaveClass(/drive/);
  await expect(page.locator('#vision .road-still').first()).toBeHidden();

  // The text must stay readable over the moving road and must never touch the kart.
  for (const lane of [0, 1]) {
    await page.evaluate((index) => {
      document.documentElement.style.scrollBehavior = 'auto';
      document.querySelectorAll('[data-road-text]')[index].scrollIntoView({ block: 'center' });
    }, lane);
    await expect(nav.locator('[aria-current]')).toHaveText('Vision');
    await expect(page.locator('[data-road-text] p').nth(lane)).toBeVisible();
    await page.waitForTimeout(1800);
    const box = (await page.locator('[data-road-text]').nth(lane).boundingBox())!;
    const style = await page.addStyleTag({ content: '[data-road-text] { opacity: 0 !important; }' });
    const { data } = await sharp(await page.screenshot({ clip: box })).greyscale().raw().toBuffer({ resolveWithObject: true });
    await style.evaluate((node) => (node as HTMLElement).remove());
    expect([...data].sort((a, b) => a - b)[Math.floor(data.length * 0.99)]).toBeLessThan(110);
  }

  await jump(page, '#karts');
  await expect(page.locator('[data-karts]')).toHaveAttribute('data-lit', '');
  await expect(nav.locator('[aria-current]')).toHaveText('Karts');
});

test('a detail in the text points to that part of the kart', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.goto('/?quality=light#karts');
  await expect(page.locator('.kart-still[data-ready="true"]')).toHaveCount(3, { timeout: 20_000 });
  await page.getByRole('button', { name: /Standard Double Seater/ }).click();
  const wheels = page.getByRole('button', { name: /^Wheels/ });
  await wheels.click();
  await expect(wheels).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.leader')).toHaveAttribute('data-on', 'true');
  await expect(page.locator('[data-leader]')).toHaveAttribute('d', /^M/);
  await wheels.press('Enter');
  await expect(page.locator('.leader')).not.toHaveAttribute('data-on', 'true');
});

test('the next and previous controls and arrow keys move between karts', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?quality=light#karts');
  await page.getByRole('button', { name: /Standard Double Seater/ }).click();
  const title = page.locator('.kart-detail h3');
  const previous = page.getByRole('button', { name: /^Previous kart/ });
  const next = page.getByRole('button', { name: /^Next kart/ });
  await expect(previous).toHaveAttribute('aria-disabled', 'true');
  await next.click();
  await expect(title).toHaveText('Junior GoKart');
  // Focus stays on the control, so it can be used again straight away.
  await expect(next).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(title).toHaveText('Performance GoKart');
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await next.press('Enter');
  await expect(title).toHaveText('Performance GoKart');
  await page.keyboard.press('ArrowLeft');
  await expect(title).toHaveText('Junior GoKart');
  // One step back always returns to all three, however many karts were looked at.
  await page.goBack();
  await expect(page.getByRole('button', { name: /Junior GoKart/ })).toBeFocused();
});

test('the garage steps back as one while the results slide over it', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('intro', 'seen'));
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.goto('/?quality=light');
  await live(page);
  await jump(page, '#karts');
  await expect(page.locator('[data-karts]')).toHaveAttribute('data-lit', '');
  await page.evaluate(() => scrollTo(0, document.querySelector('#achievements')!.getBoundingClientRect().top + scrollY - innerHeight / 2));
  const scale = (selector: string) => page.locator(selector).evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).a);
  await expect.poll(() => scale('.stage')).toBeCloseTo(0.965, 2);
  // Names are page text and karts are 3D. Different scales would pull them apart.
  expect(await scale('[data-kart-stage]')).toBeCloseTo(await scale('.stage'), 4);
  // The 3D picture must not be resized while it shrinks, which would make scrolling stutter.
  expect(await page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.style.width)).toBe('1280px');
  await jump(page, '#karts');
  await expect.poll(() => scale('.stage')).toBe(1);
});

test('losing the graphics context falls back, and recovery resumes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?quality=light');
  await live(page);
  await page.evaluate(() => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!;
    const extension = gl.getExtension('WEBGL_lose_context')!;
    extension.loseContext();
    setTimeout(() => extension.restoreContext(), 1500);
  });
  await expect(page.locator('html')).toHaveAttribute('data-stage', 'static');
  await expect(page.locator('html')).toHaveAttribute('data-stage', 'live', { timeout: 8000 });
});

test('runs cleanly under the production security headers', async ({ page }) => {
  const policy = fs.readFileSync('public/_headers', 'utf8').match(/Content-Security-Policy: (.+)/)![1];
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': policy } });
  });
  const problems: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
  page.on('pageerror', (error) => problems.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?quality=light');
  await live(page);
  await jump(page, '#karts');
  await expect(page.locator('.kart-still[data-ready="true"]')).toHaveCount(3, { timeout: 20_000 });
  expect(problems).toEqual([]);
});

test('navigation marks the current section', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?quality=static');
  const nav = page.getByRole('navigation', { name: 'Page sections' });
  for (const name of ['Karts', 'Achievements', 'Contact', 'Vision', 'Home']) {
    await nav.getByRole('link', { name, exact: true }).click();
    await expect(nav.locator('[aria-current]')).toHaveText(name);
  }
});
