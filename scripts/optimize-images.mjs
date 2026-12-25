// Creates the web copies of the logo, trophy photo and track panorama,
// plus a small lighting map and the site fonts.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import { FloatType } from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { ENVIRONMENT_SOURCE, FONTS_OUT, IMAGES_OUT, RESOURCE_SOURCE } from './paths.mjs';

for (const dir of [IMAGES_OUT, FONTS_OUT]) fs.mkdirSync(dir, { recursive: true });
const out = (name) => path.join(IMAGES_OUT, name);
const report = (file) => console.log(`${path.basename(file)}: ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);

/** Official logo: transparent margin trimmed and resized. The artwork is not altered. */
async function logo() {
  const source = path.join(RESOURCE_SOURCE, 'LuasKart LOGO/LuasKart LOGO.png');
  const trimmed = await sharp(source).trim({ threshold: 8 }).png().toBuffer();
  await Promise.all([900, 280].map(async (width) => {
    const file = out(`luaskart-logo-${width}.webp`);
    await sharp(trimmed).resize({ width }).webp({ quality: 88, alphaQuality: 95 }).toFile(file);
    report(file);
  }));
  const pad = { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } };
  await sharp(trimmed).resize(180, 180, { ...pad, background: '#0A0A0B' }).png().toFile('public/apple-touch-icon.png');
  await sharp(trimmed).resize(96, 96, pad).png().toFile('public/favicon.png');
}

/** Trophy photo: warm light on the trophies, the room and its signs pushed into darkness. */
async function trophies() {
  const source = path.join(RESOURCE_SOURCE, 'Achievements/Won Tropies image.jpeg');
  const { data, info } = await sharp(source).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const soft = await sharp(source).removeAlpha().blur(9).raw().toBuffer();
  const shape = `<svg width="${w}" height="${h}"><rect width="100%" height="100%"/><path fill="#fff" d="
    M72 590 180 525 285 560 290 470 345 440 385 480 430 445 480 460 520 500 545 420 590 415 625 470 660 520 655 335 700 290 735 205 770 240 780 300 815 330 830 490
    850 440 870 360 900 440 925 500 940 440 975 412 1012 450 1020 500 1050 475 1085 510 1110 470 1140 430 1172 480 1185 530 1210 490 1280 475 1340 515 1385 515 1400 740
    1500 770V840H0V760L85 735Z"/></svg>`;
  const mask = await sharp(Buffer.from(shape)).blur(14).extractChannel(0).raw().toBuffer();
  for (let p = 0, i = 0; p < w * h; p++, i += 3) {
    const m = mask[p] / 255;
    const rgb = [0, 1, 2].map((c) => soft[i + c] * (1 - m) + data[i + c] * m);
    const luma = 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2];
    const green = Math.max(0, Math.min(1, (rgb[1] - Math.max(rgb[0], rgb[2])) / 30));
    // Pale walls and floor inside the lit area stay dark, so no halo forms around the metal.
    // Judged on the blurred copy to keep the metal free of speckle.
    const near = [soft[i], soft[i + 1], soft[i + 2]];
    const max = Math.max(...near), chroma = max ? (max - Math.min(...near)) / max : 0;
    const pale = Math.max(0, Math.min(1, (0.36 - chroma) / 0.2)) * Math.max(0, Math.min(1, (max - 110) / 70));
    // The cream wall also shows as a thin line around the metal: bright, with a little colour.
    const top = Math.max(...rgb), tone = top ? (top - Math.min(...rgb)) / top : 0;
    const wall = Math.max(0, Math.min(1, (luma - 140) / 45)) * Math.max(0, Math.min(1, (0.4 - tone) / 0.08)) * Math.max(0, Math.min(1, (tone - 0.05) / 0.05));
    const lit = m * m * (1 - Math.max(0.7 * pale, 0.82 * wall));
    const saturation = (0.08 + 0.84 * m) * (1 - green);
    const light = 0.1 + 0.86 * lit;
    const tint = [1, 0.95, 0.88];
    for (let c = 0; c < 3; c++) data[i + c] = (luma + (rgb[c] - luma) * saturation) * light * tint[c];
  }
  await Promise.all([1600, 900].map(async (width) => {
    const file = out(`trophies-${width}.webp`);
    await sharp(data, { raw: { width: w, height: h, channels: 3 } }).resize({ width }).webp({ quality: 80 }).toFile(file);
    report(file);
  }));
}

/** Track panorama (CC0): cropped around the low sun and graded to dusk. Angles are shared with src/stage/track.ts. */
const SUN_U = 0.598;
const AZIMUTH = 62;
const ELEVATION = [-52, 30];
async function track() {
  const source = path.join(ENVIRONMENT_SOURCE, 'zwartkops_straight_sunset.jpg');
  const { width: W, height: H } = await sharp(source).metadata();
  const left = Math.round((SUN_U - AZIMUTH / 360) * W);
  const width = Math.round((AZIMUTH * 2 / 360) * W);
  const top = Math.round((0.5 - ELEVATION[1] / 180) * H);
  const height = Math.round(((ELEVATION[1] - ELEVATION[0]) / 180) * H);
  const { data } = await sharp(source).extract({ left, top, width, height }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const horizon = height * (ELEVATION[1] / (ELEVATION[1] - ELEVATION[0]));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 3;
    const dx = (x - width / 2) / (width * 0.24);
    const up = Math.max(0, (horizon - y) / horizon);
    const down = Math.max(0, (y - horizon) / (height - horizon));
    const glow = Math.exp(-dx * dx) * Math.exp(-up * 3.2) * Math.exp(-down * 4);
    const base = up > 0 ? 0.42 * Math.exp(-up * 2.3) + 0.03 : 0.5;
    const tint = [0.74 + 0.5 * glow, 0.72 + 0.12 * glow, 0.8 - 0.34 * glow];
    for (let c = 0; c < 3; c++) {
      const v = (data[i + c] / 255) ** 1.35;
      data[i + c] = Math.min(255, 255 * v * (base + 0.75 * glow) * tint[c]);
    }
  }
  const graded = sharp(data, { raw: { width, height, channels: 3 } });
  await Promise.all([[width, 'track', 70], [Math.round(width * 0.55), 'track-small', 66]].map(async ([size, name, quality]) => {
    const file = out(`${name}.webp`);
    await graded.clone().resize({ width: size }).webp({ quality }).toFile(file);
    report(file);
  }));
}

/** Lighting map: the 1K HDR averaged down to 160x80 with the sun clamped, kept as plain RGBE. */
function lighting() {
  const file = fs.readFileSync(path.join(ENVIRONMENT_SOURCE, 'zwartkops_straight_sunset_1k.hdr'));
  const hdr = new HDRLoader().setDataType(FloatType)
    .parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const w = 160, h = 80, step = hdr.width / w;
  const pixels = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sum = [0, 0, 0];
    for (let sy = 0; sy < Math.floor(step); sy++) for (let sx = 0; sx < Math.floor(step); sx++) {
      // Shifted so the sun sits straight ahead (-Z) in the 3D scene.
      const column = (Math.floor(x * step) + sx + Math.round((SUN_U - 0.25) * hdr.width)) % hdr.width;
      const i = ((Math.floor(y * hdr.height / h) + sy) * hdr.width + column) * 4;
      for (let c = 0; c < 3; c++) sum[c] += Math.min(hdr.data[i + c], 12);
    }
    const rgb = sum.map((v) => v / Math.floor(step) ** 2);
    const max = Math.max(...rgb);
    if (max < 1e-6) continue;
    const exponent = Math.ceil(Math.log2(max) + 1e-9);
    const scale = 256 / 2 ** exponent;
    pixels.set([...rgb.map((v) => Math.min(255, Math.floor(v * scale))), exponent + 128], (y * w + x) * 4);
  }
  const target = out('track-light.hdr');
  fs.writeFileSync(target, Buffer.concat([Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`), pixels]));
  report(target);
}

/**
 * Anek Latin (Ek Type, SIL Open Font License) cut down to the two widths the site uses.
 * Latin letters load first. Accented letters and the rupee sign are in a file that only downloads if a page needs it.
 */
async function fonts() {
  const read = (range) => fs.readFileSync(`node_modules/@fontsource-variable/anek-latin/files/anek-latin-${range}-wdth-normal.woff2`);
  const text = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i)).join('');
  const latin = text(0x20, 0x7e) + text(0xa0, 0xff) + '\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac';
  const extended = text(0x100, 0x17f) + '\u20b9';
  const files = [
    ['anek-display.woff2', read('latin'), latin, { wdth: 125, wght: 800 }],
    ['anek-text.woff2', read('latin'), latin, { wdth: 110, wght: { min: 400, max: 600 } }],
    ['anek-display-ext.woff2', read('latin-ext'), extended, { wdth: 125, wght: 800 }],
    ['anek-text-ext.woff2', read('latin-ext'), extended, { wdth: 110, wght: { min: 400, max: 600 } }],
  ];
  for (const [name, source, characters, variationAxes] of files) {
    const file = path.join(FONTS_OUT, name);
    fs.writeFileSync(file, await subsetFont(source, characters, { targetFormat: 'woff2', variationAxes }));
    report(file);
  }
  fs.copyFileSync('node_modules/@fontsource-variable/anek-latin/LICENSE', path.join(FONTS_OUT, 'OFL.txt'));
}

await Promise.all([logo(), trophies(), track(), fonts()]);
lighting();
