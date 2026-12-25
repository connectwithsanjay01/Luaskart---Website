// Renders the still images used while 3D loads and on devices without 3D.
// Run the site first (npm run dev), then: node scripts/capture-stills.mjs [hero] [karts] [above]
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const base = process.env.BASE_URL ?? 'http://localhost:4321';
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const quiet = '.hero-copy,.site-nav,#home a,h2,h3,p,.kart-bar,.kart-facts,.kart-name,.kart-still,.road-text,astro-dev-toolbar{visibility:hidden!important} html{scroll-behavior:auto!important}';

async function open(viewport, scale, { block, hash = '', moving = false, routes = {}, without = [] } = {}) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale, reducedMotion: moving ? 'no-preference' : 'reduce' });
  if (block) await page.route('**/models/**', (route) => route.abort());
  for (const id of without) await page.route(`**/models/**${id}**`, (route) => route.abort());
  for (const [url, body] of Object.entries(routes)) await page.route(url, (route) => route.fulfill({ body, contentType: 'image/png' }));
  if (moving) await page.addInitScript(() => sessionStorage.setItem('intro', 'seen'));
  await page.goto(`${base}/?quality=detail${hash}`);
  await page.waitForSelector('html[data-stage="live"]', { timeout: 30000 });
  await page.addStyleTag({ content: quiet });
  return page;
}
const save = async (image, file, quality = 78) => {
  const info = await sharp(image).webp({ quality, alphaQuality: 90 }).toFile(`public/images/${file}.webp`);
  console.log(`${file}: ${(info.size / 1024).toFixed(0)} KB`);
};
const flat = (level) => sharp({ create: { width: 8, height: 8, channels: 3, background: { r: level, g: level, b: level } } }).png().toBuffer();

/** The opening view, with and without the kart. */
async function hero() {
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
}

/** Each showcase kart alone in the garage, seen by the same camera as in the overview. The picture is 2.7 m across, so that the light on the floor can fade out around the kart. */
async function karts() {
  const ids = ['double-seater', 'junior', 'performance'];
  await Promise.all(ids.map(async (id) => {
    const page = await open({ width: 1440, height: 900 }, 1.5, { hash: '#karts', without: ids.filter((other) => other !== id) });
    await page.waitForSelector(`[data-slot="${id}"] .kart-still[data-ready="true"]`, { state: 'attached', timeout: 30000 });
    await page.addStyleTag({ content: `[data-slot="${id}"]{position:fixed!important;inset:24vh 25vw 12vh!important}` });
    await page.waitForTimeout(3500);
    const box = await page.locator(`[data-slot="${id}"]`).boundingBox();
    const metre = Math.min(box.width / 1.98, box.height / 1.42);
    const clip = { x: box.x + box.width / 2 - metre * 1.35, y: box.y + box.height / 2 - metre * 0.968, width: metre * 2.7, height: metre * 1.936 };
    const { data, info } = await sharp(await page.screenshot({ clip })).resize({ width: 1364 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    // The light fades out in a soft rounded pool, so the picture has no visible edge.
    for (let p = 0; p < info.width * info.height; p++) {
      const x = Math.abs(((p % info.width) / info.width) * 2 - 1), y = Math.abs((((p / info.width) | 0) / info.height) * 2 - 1);
      const t = Math.max(0, Math.min(1, (0.98 - Math.cbrt(x ** 3 + y ** 3)) / 0.2));
      data[p * 4 + 3] = Math.round(255 * t * t * (3 - 2 * t));
    }
    await save(await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer(), `kart-${id}`);
    await page.close();
  }));
}

/**
 * The hero kart from straight above with its starting box, cut out so that it can lie on any piece of road.
 * The same view is drawn on a black road, on a white road, and on a white road without the kart.
 * Comparing the three gives the exact transparency, including the soft shadow.
 */
async function above() {
  const view = { width: 420, height: 900 };
  const [black, white, grey] = await Promise.all([flat(0), flat(255), flat(128)]);
  const [onBlack, onWhite, empty] = await Promise.all([[black, false], [white, false], [white, true]].map(async ([road, block]) => {
    const page = await open(view, 2.5, { moving: true, block, routes: { '**/road.webp': road, '**/road-grain.webp': grey } });
    await page.waitForTimeout(block ? 4000 : 8000);
    const clip = await page.evaluate(() => {
      const slot = document.querySelector('[data-road-slot]').getBoundingClientRect();
      const middle = slot.top + scrollY + slot.height / 2;
      scrollTo(0, middle - innerHeight / 2);
      const metre = Math.min(slot.height / (1.95 * 1.14), slot.width / (1.3 * 1.2));
      return { x: slot.left + slot.width / 2 - metre * 0.86, y: innerHeight / 2 - metre * 1.2, width: metre * 1.72, height: metre * 2.52 };
    });
    await page.waitForTimeout(1500);
    const shot = await sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    await page.close();
    return shot;
  }));
  const { width, height } = onBlack.info;
  const cut = Buffer.alloc(width * height * 4);
  for (let p = 0; p < width * height; p++) {
    const sum = ({ data }) => data[p * 3] + data[p * 3 + 1] + data[p * 3 + 2];
    const room = sum(empty) - sum(onBlack);
    let alpha = room > 24 ? 1 - (sum(onWhite) - sum(onBlack)) / Math.max(1, sum(empty)) : 1;
    alpha = Math.max(0, Math.min(1, (alpha - 0.03) / 0.95));
    const end = Math.min(1, (height - 1 - ((p / width) | 0)) / (height * 0.09));
    for (let c = 0; c < 3; c++) cut[p * 4 + c] = Math.min(255, onBlack.data[p * 3 + c] / Math.max(alpha, 0.25));
    cut[p * 4 + 3] = Math.round(255 * alpha * end);
  }
  await save(await sharp(cut, { raw: { width, height, channels: 4 } }).resize({ height: 1100 }).png().toBuffer(), 'kart-above');
}

const steps = { hero, karts, above };
const wanted = process.argv.slice(2);
for (const [name, run] of Object.entries(steps)) if (!wanted.length || wanted.includes(name)) await run();
await browser.close();
