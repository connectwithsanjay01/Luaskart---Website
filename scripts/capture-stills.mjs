// Renders the still images used while 3D loads and on devices without 3D.
// Run the site first (npm run dev), then: node scripts/capture-stills.mjs
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const base = process.env.BASE_URL ?? 'http://localhost:4321';
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const quiet = '.hero-copy,.site-nav,#home a,h2,.kart-name,.kart-still,astro-dev-toolbar{visibility:hidden!important}';

async function open(viewport, scale, { block, hash = '' } = {}) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale, reducedMotion: 'reduce' });
  if (block) await page.route('**/models/**', (route) => route.abort());
  await page.goto(`${base}/?quality=detail${hash}`);
  await page.waitForSelector('html[data-stage="live"]', { timeout: 30000 });
  await page.addStyleTag({ content: quiet });
  return page;
}
const save = async (buffer, file, quality = 78) => {
  const info = await sharp(buffer).webp({ quality }).toFile(`public/images/${file}.webp`);
  console.log(`${file}: ${(info.size / 1024).toFixed(0)} KB`);
};

const shapes = { wide: [{ width: 1920, height: 1080 }, 1], tall: [{ width: 430, height: 932 }, 2] };
await Promise.all(Object.entries(shapes).flatMap(([name, [viewport, scale]]) => [true, false].map(async (block) => {
  const page = await open(viewport, scale, { block });
  await page.waitForTimeout(block ? 5000 : 9000);
  const shot = await page.screenshot();
  await save(shot, block ? `hero-track-${name}` : `hero-${name}`, block ? 70 : 80);
  if (!block && name === 'wide') {
    await sharp(shot).resize(1200, 630, { fit: 'cover', position: 'right' }).jpeg({ quality: 84 }).toFile('public/social-preview.jpg');
  }
  await page.close();
})));

const page = await open({ width: 1440, height: 900 }, 2, { hash: '#karts' });
await page.waitForFunction(() => document.querySelectorAll('.kart-still[data-ready="true"]').length === 3, null, { timeout: 30000 });
await page.waitForTimeout(1500);
for (const id of ['double-seater', 'junior', 'performance']) {
  const box = await page.locator(`[data-slot="${id}"]`).boundingBox();
  await save(await page.screenshot({ clip: box }), `kart-${id}`);
}
await browser.close();
