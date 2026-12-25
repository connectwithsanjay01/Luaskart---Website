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

/**
 * The same track seen from straight above, for the road under Vision and Mission.
 * Every point of the ground is looked up in the panorama, so the tarmac and kerb are the real ones from the hero.
 * road.webp repeats down the page (two kerb blocks of each colour); road-grain.webp adds close-up sharpness.
 */
async function road() {
  const source = path.join(ENVIRONMENT_SOURCE, 'zwartkops_straight_sunset.jpg');
  const { width: W, height: H } = await sharp(source).metadata();
  const top = H / 2;
  const { data: photo } = await sharp(source).extract({ left: 0, top, width: W, height: H - top }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const TRIPOD = 1.6;
  const turn = (29.5 * Math.PI) / 180; // The track's direction, turned upright.

  /** Colour of the ground, in metres across and along the track from the tripod. */
  const ground = (across, along, into, at) => {
    const x = across * Math.cos(turn) + along * Math.sin(turn);
    const z = -across * Math.sin(turn) + along * Math.cos(turn);
    const u = (((SUN_U + Math.atan2(x, -z) / (2 * Math.PI)) % 1) + 1) % 1;
    const fx = u * W - 0.5, fy = Math.min(H - top - 2, (0.5 + Math.atan2(TRIPOD, Math.hypot(x, z)) / Math.PI) * H - top - 0.5);
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const p = (px, py, c) => photo[(py * W + ((px + W) % W)) * 3 + c];
    for (let c = 0; c < 3; c++) {
      into[at + c] = (p(x0, y0, c) * (1 - tx) + p(x0 + 1, y0, c) * tx) * (1 - ty) + (p(x0, y0 + 1, c) * (1 - tx) + p(x0 + 1, y0 + 1, c) * tx) * ty;
    }
  };
  /** Divides out the broad light and shade, leaving only the surface itself. */
  const flatten = async (pixels, w, h, sigma, from, to) => {
    const soft = await sharp(Buffer.from(pixels.map((v) => Math.min(255, v))), { raw: { width: w, height: h, channels: 3 } })
      .extract({ left: from, top: 0, width: to - from, height: h }).blur(sigma).raw().toBuffer();
    for (let y = 0; y < h; y++) for (let x = from; x < to; x++) for (let c = 0; c < 3; c++) {
      pixels[(y * w + x) * 3 + c] *= 100 / Math.max(8, soft[(y * (to - from) + x - from) * 3 + c]);
    }
  };

  // The strip: 9 m across, one kerb pattern long, with its end blended into its start.
  const SCALE = 140, ACROSS = [-2.5, 6.5], ALONG = [-4.45, 3.88], BLEND = 1.4;
  const w = Math.round((ACROSS[1] - ACROSS[0]) * SCALE), h = Math.round((ALONG[1] - ALONG[0]) * SCALE), extra = Math.round(BLEND * SCALE);
  const tall = new Float32Array(w * (h + extra) * 3);
  const bend = (b) => -0.03 * Math.max(0, b + 0.2) ** 1.4 / 3; // Straightens the slight curve of the kerb.
  for (let j = 0; j < h + extra; j++) for (let i = 0; i < w; i++) {
    const b = ALONG[0] - BLEND + j / SCALE;
    ground(ACROSS[0] + i / SCALE + bend(b), b, tall, (j * w + i) * 3);
  }
  const kerb = Math.round((5.44 - ACROSS[0]) * SCALE);
  await flatten(tall, w, h + extra, 70, 0, kerb);
  const strip = Buffer.alloc(w * h * 3);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let c = 0; c < 3; c++) {
    const main = tall[((j + extra) * w + i) * 3 + c];
    const before = tall[((j + extra - h) * w + i) * 3 + c];
    const mix = Math.max(0, Math.min(1, (j - (h - extra)) / extra));
    let v = mix ? main * (1 - mix) + before * mix : main;
    if (i < kerb) v = 100 + (v - 100) * 1.25;
    strip[(j * w + i) * 3 + c] = Math.max(0, Math.min(255, v));
  }
  // The kerb reflects the pale evening sky. Taking that haze off brings back its painted yellow and red.
  for (let j = 0; j < h; j++) for (let i = Math.round((5.62 - ACROSS[0]) * SCALE); i < w; i++) {
    const k = (j * w + i) * 3;
    const haze = Math.min(strip[k], strip[k + 1], strip[k + 2]) * 0.82;
    const reach = 150 / Math.max(60, Math.max(strip[k], strip[k + 1], strip[k + 2]) - haze) * 0.55 + 0.75;
    for (let c = 0; c < 3; c++) strip[k + c] = Math.max(0, Math.min(255, (strip[k + c] - haze) * reach + 14));
  }
  await sharp(strip, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 58 }).toFile(out('road.webp'));
  report(out('road.webp'));

  // The grain: a square cut near the tripod, where the photo is sharpest, blended on both axes to repeat.
  const N = 512, B = 96, M = N + B, STEP = 0.0016;
  const cut = new Float32Array(M * M * 3);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) ground(0.35 + i * STEP, -1.25 + j * STEP, cut, (j * M + i) * 3);
  await flatten(cut, M, M, 14, 0, M);
  const weight = (k) => (k < B ? k / B : 1);
  const tile = Buffer.alloc(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const at = (x, y) => { const k = (y * M + x) * 3; return (cut[k] + cut[k + 1] + cut[k + 2]) / 3; };
    const a = weight(i), b = weight(j);
    const v = (at(i, j) * a + (a < 1 ? at(i + N, j) * (1 - a) : 0)) * b + (b < 1 ? (at(i, j + N) * a + (a < 1 ? at(i + N, j + N) * (1 - a) : 0)) * (1 - b) : 0);
    tile[j * N + i] = Math.max(0, Math.min(255, 128 + (v - 100) * 1.6));
  }
  await sharp(tile, { raw: { width: N, height: N, channels: 1 } }).webp({ quality: 55 }).toFile(out('road-grain.webp'));
  report(out('road-grain.webp'));
}

/** Outlines of the trophies in the original 1600 x 900 photo, traced by hand. */
const TROPHIES = `
  78,579 100,580 122,587 142,599 158,605 184,606 176,650 173,705 206,705 206,716 188,727 93,727 93,720 114,706 100,655
  181,524 197,526 218,538 236,556 251,562 267,563 262,610 261,672 289,671 289,681 272,690 183,690 183,682 203,673 196,630
  326,585 349,585 350,605 352,628 361,645 360,660 352,672 352,680 378,683 378,710 392,706 391,713 370,726 340,732 312,732 284,726 283,721 296,713 296,690 310,680 324,680 324,672 313,665 310,650 316,632 326,622
  325,462 340,464 348,444 358,461 381,461 375,480 380,500 340,520 325,480
  349,585 361,583 358,607 368,620 373,632 384,630 384,668 395,671 395,676 380,685 352,678
  398,541 418,541 447,537 470,541 492,540 502,546 505,560 504,575 508,595 509,622 505,640 508,662 500,678 501,684 505,706 518,708 518,714 506,732 393,732 393,719 404,714 404,688 412,684 403,676 402,652 396,628 398,602 394,580 398,566 395,552
  457,452 464,455 468,464 465,475 461,478 463,482 475,487 481,495 489,500 487,520 481,545 435,545 429,522 427,504 440,494 451,484 453,478 448,470 449,458
  524,475 533,481 535,490 529,500 529,505 538,510 547,522 549,527 550,520 555,518 557,524 554,540 552,546 556,560 558,590 557,632 552,628 549,600 547,565 542,590 534,612 531,622 542,635 556,637 556,666 559,673 559,686 551,692 499,691 498,680 504,676 507,641 512,634 523,622 519,605 514,632 509,620 507,580 504,545 500,535 495,526 496,518 500,519 503,527 505,520 512,510 521,505 521,500 515,492 516,480
  579,449 594,449 595,458 608,462 609,468 612,458 619,455 624,459 623,475 614,492 610,498 607,508 598,516 593,522 594,531 606,541 607,568 568,568 568,543 578,531 580,523 570,514 562,506 562,500 563,494 555,482 549,470 548,464 552,457 558,456 563,464 566,464 579,458
  561,573 567,566 585,566 606,562 625,566 645,564 652,570 653,590 650,602 649,618 654,630 650,640 654,655 653,672 646,690 664,690 664,730 658,733 549,732 549,703 562,691 560,684 559,665 564,640 560,625 563,605 559,590
  683,610 700,610 700,696 671,694 671,677 682,662
  740,208 747,213 753,222 753,235 746,242 750,250 758,262 764,276 759,290 760,300 766,309 778,318 784,330 789,332 792,340 790,350 787,385 783,400 782,420 777,440 768,465 757,485 752,497 758,505 760,515 752,523 752,540 757,555 764,575 711,575 719,556 724,540 722,522 716,512 724,497 716,485 705,465 697,440 693,420 693,400 688,370 687,345 688,332 694,330 700,318 712,309 720,300 720,290 715,276 722,262 728,252 733,242 727,235 727,222 733,213
  661,338 659,328 665,320 675,319 682,325 682,338 688,343 688,350 680,350 686,370 690,400 693,440 699,480 704,520 706,553 700,550 696,556 695,535 687,500 688,549 684,545 678,550 679,510 678,480 674,450 668,410 664,375 663,345
  790,342 798,341 796,332 799,322 806,319 815,321 819,328 817,340 822,352 827,385 833,425 838,455 840,500 839,530 834,528 830,529 827,532 820,534 818,515 817,470 814,440 811,400 807,370 801,400 799,440 800,470 802,502 799,498 794,505 795,460 793,420 795,380 800,352 790,350
  693,585 698,574 712,570 745,569 790,573 808,571 820,576 825,590 823,608 821,625 824,645 821,665 825,690 825,716 821,729 812,735 706,735 694,731 689,718 692,700 697,682 693,660 693,640 697,620 696,605
  875,363 881,373 880,384 878,388 887,394 888,401 883,407 882,413 890,421 904,434 908,440 912,442 918,438 924,442 923,454 916,470 905,487 899,500 897,520 890,560 884,580 881,600 884,640 884,696 829,695 829,672 836,667 837,640 846,633 847,622 858,608 857,600 853,612 849,594 851,560 848,525 843,500 833,478 823,458 820,445 825,438 833,441 839,446 838,437 848,427 864,414 865,406 860,400 862,393 871,386 868,374
  884,560 886,551 900,547 920,547 955,543 985,547 1010,547 1022,553 1026,565 1026,580 1030,600 1026,625 1024,640 1026,665 1030,690 1028,715 1020,733 1005,737 905,737 890,732 882,720 881,695 887,670 885,640 884,620 887,600 883,580
  967,444 982,444 984,454 995,456 996,468 1000,456 1006,450 1011,455 1010,470 1003,485 996,497 994,505 984,512 981,520 985,530 993,538 993,550 954,550 955,538 965,528 967,520 960,510 952,502 952,495 945,485 940,470 939,455 944,450 949,452 952,465 953,455 966,454
  1054,475 1062,483 1063,494 1057,504 1059,508 1071,515 1078,528 1080,521 1085,521 1085,531 1081,548 1078,575 1072,600 1075,637 1070,632 1067,605 1059,620 1069,636 1079,641 1079,677 1085,683 1085,698 1024,697 1024,682 1027,676 1027,645 1038,640 1036,612 1030,575 1026,545 1021,533 1021,520 1026,518 1029,528 1036,517 1050,508 1050,504 1044,495 1045,482
  1127,464 1147,464 1144,477 1152,490 1160,500 1168,504 1166,520 1162,545 1112,545 1107,520 1105,502 1114,498 1124,488 1131,478
  1084,560 1085,548 1095,540 1115,540 1132,541 1141,537 1152,541 1180,540 1195,546 1199,560 1195,590 1194,620 1195,640 1205,652 1206,670 1201,690 1195,704 1205,706 1205,727 1213,733 1213,741 1083,741 1072,725 1072,717 1081,717 1082,698 1088,690 1083,678 1081,655 1087,640 1086,610
  1188,540 1200,512 1212,498 1228,492 1240,482 1256,478 1272,473 1290,477 1310,486 1328,497 1336,513 1262,516 1262,702 1204,702 1201,698 1206,665 1200,640 1196,600 1198,560
  1261,514 1380,513 1382,515 1382,710 1388,712 1388,732 1397,739 1397,742 1251,741 1242,728 1243,723 1251,722 1251,706 1262,705`;
/** Gaps inside the handles and between the ribbons, where the wall shows through. */
const GAPS = `
  903,452 915,449 914,466 904,484 896,498 898,474
  829,449 838,450 846,486 847,502 838,482
  687,492 689,500 694,549 688,549
  803,372 808,372 806,385 800,385
  835,478 841,486 844,510 839,510`;
const ROUND = [[334, 531, 57], [586, 435, 16.5], [975, 430, 15], [1138, 450, 17]];

/** Trophy photo: the trophies keep their colour under a warm light and the workshop behind them falls into darkness. */
async function trophies() {
  const source = path.join(RESOURCE_SOURCE, 'Achievements/Won Tropies image.jpeg');
  const { data, info } = await sharp(source).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const raw = { raw: { width: w, height: h, channels: 3 } };
  const draw = (shapes, blur) => sharp(Buffer.from(`<svg width="${w}" height="${h}"><rect width="100%" height="100%"/><g fill="#fff">${shapes}</g></svg>`)).blur(blur).extractChannel(0).raw().toBuffer();
  const outlines = TROPHIES.trim().split('\n').map((points) => `<polygon points="${points.trim()}"/>`).join('') + ROUND.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')
    + GAPS.trim().split('\n').map((points) => `<polygon fill="#000" points="${points.trim()}"/>`).join('');
  const table = '<polygon points="20,742 190,640 1290,640 1480,752 1480,776 20,776"/>';
  const [traced, bench] = await Promise.all([draw(outlines, 1.8), draw(table, 9)]);

  // Average colour just inside and just outside every outline, from the pixels that are certain.
  const sure = (inside) => traced.map((v) => (inside ? v > 228 : v < 8) ? 255 : 0);
  const spread = async (keep, sigma) => {
    const masked = Buffer.from(data.map((v, i) => (keep[(i / 3) | 0] ? v : 0)));
    const [colour, amount] = await Promise.all([
      sharp(masked, raw).blur(sigma).raw().toBuffer(),
      sharp(Buffer.from(keep), { raw: { width: w, height: h, channels: 1 } }).blur(sigma).extractChannel(0).raw().toBuffer(),
    ]);
    return (p, c) => (colour[p * 3 + c] * 255) / Math.max(1, amount[p]);
  };
  const [metal, room] = await Promise.all([spread(sure(true), 4), spread(sure(false), 5)]);
  const dim = await sharp(source).removeAlpha().blur(7).raw().toBuffer();

  const result = Buffer.alloc(w * h * 3);
  for (let p = 0; p < w * h; p++) {
    const i = p * 3, y = (p / w) | 0;
    let alpha = traced[p] / 255;
    const pixel = [data[i], data[i + 1], data[i + 2]];
    if (traced[p] >= 8 && traced[p] <= 228) {
      // On the outline itself: how much of this pixel is trophy and how much is wall?
      let along = 0, length = 0;
      for (let c = 0; c < 3; c++) { const d = metal(p, c) - room(p, c); along += (pixel[c] - room(p, c)) * d; length += d * d; }
      const certain = Math.max(0, Math.min(1, (Math.sqrt(length) - 18) / 40));
      const solved = Math.max(0, Math.min(1, along / Math.max(1, length)));
      alpha = alpha * (1 - certain) + Math.max(solved, (alpha - 0.55) * 2.2) * certain * Math.min(1, alpha * 2.2);
      // Take the wall's share of the colour back out, so that no pale rim is left.
      if (alpha > 0.02) for (let c = 0; c < 3; c++) pixel[c] = Math.max(0, Math.min(255, (pixel[c] - (1 - alpha) * room(p, c)) / alpha));
    } else alpha = traced[p] > 228 ? 1 : 0;

    // Green machines show through the slots of the gear-shaped trophy. Only the wall behind is green, never a trophy.
    const green = pixel[1] - Math.max(pixel[0], pixel[2]);
    if (green > 6) for (let c = 0; c < 3; c++) pixel[c] *= Math.max(0.12, 1 - green / 40);

    // Light falls from above: bright on the cups, softer on the plaques and their lettering.
    const fall = 1 - 0.5 * Math.max(0, Math.min(1, (y - 500) / 150));
    const luma = 0.3 * pixel[0] + 0.59 * pixel[1] + 0.11 * pixel[2];
    // White certificates are toned down. Highlights on metal are white too, but their surroundings are not.
    const near = [dim[i], dim[i + 1], dim[i + 2]];
    const paper = Math.max(0, Math.min(1, (luma - 150) / 60)) * Math.max(0, 1 - (Math.max(...near) - Math.min(...near)) / 45);
    const wood = bench[p] / 255;
    const tint = [1.03, 0.95, 0.82];
    for (let c = 0; c < 3; c++) {
      const lit = 255 * (Math.max(0, pixel[c]) / 255) ** 1.32 * fall * tint[c] * (1 - 0.45 * paper);
      const behind = (0.3 * dim[i] + 0.59 * dim[i + 1] + 0.11 * dim[i + 2]) * 0.028 * [0.95, 0.95, 1.05][c];
      const surface = 255 * (data[i + c] / 255) ** 1.6 * 0.3 * tint[c];
      result[i + c] = Math.max(10, Math.min(255, lit * alpha + (behind * (1 - wood) + surface * wood) * (1 - alpha)));
    }
  }
  // A strip that fades from the page colour to nothing. The first CSS gradient on a page costs a tenth of a second on
  // Windows, right when this section scrolls in. A picture does not.
  const fade = Buffer.alloc(128 * 4 * 4);
  for (let p = 0; p < 128 * 4; p++) {
    const t = 1 - (p % 128) / 127;
    fade.set([10, 10, 11, Math.round(255 * t * t * (3 - 2 * t))], p * 4);
  }
  await sharp(fade, { raw: { width: 128, height: 4, channels: 4 } }).webp({ lossless: true, exact: true }).toFile(out('fade.webp'));
  await Promise.all([1600, 900].map(async (width) => {
    const file = out(`trophies-${width}.webp`);
    await sharp(result, raw).resize({ width }).webp({ quality: 80 }).toFile(file);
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

// Name steps to run only those: node scripts/optimize-images.mjs road trophies
const steps = { logo, road, trophies, track, fonts, lighting };
const wanted = process.argv.slice(2);
await Promise.all(Object.entries(steps).filter(([name]) => !wanted.length || wanted.includes(name)).map(([, run]) => run()));
