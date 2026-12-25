// Creates compressed web copies of the kart models. Originals are only read.
// Triangle counts, node names and pivots are preserved.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, join, meshopt, palette, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { MODEL_SOURCE, MODELS_OUT } from './paths.mjs';

const MODELS = {
  'single-seater': ['Standard GoKart ( Single Seat )', 'Standard GoKart'],
  'double-seater': ['Standard GoKart ( Double Seat )', 'Standard GoKart-double seater'],
  junior: ['Junior GoKart', 'Junior GoKart'],
  performance: ['Performance GoKart', 'Performance GoKart'],
};
const VARIANTS = { light: 'mobile', detail: 'Desktop' };

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
fs.mkdirSync(MODELS_OUT, { recursive: true });

const triangles = (doc) =>
  doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
    .reduce((sum, p) => sum + p.getIndices().getCount() / 3, 0);

async function optimize(name, [folder, file], variant, suffix) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const source = path.join(MODEL_SOURCE, folder, `${file}-${suffix}.glb`);
  const doc = await io.read(source);
  const before = triangles(doc);

  await doc.transform(dedup());
  if (doc.getRoot().listMaterials().length > 4) await doc.transform(palette({ min: 2 }));
  await doc.transform(join({ keepMeshes: true, keepNamed: true }), weld(), prune({ keepAttributes: false }));

  for (const texture of doc.getRoot().listTextures()) {
    // Small palette textures must stay lossless.
    if ((texture.getSize()?.[0] ?? 0) < 1024) continue;
    const image = await sharp(Buffer.from(texture.getImage())).webp({ quality: 90 }).toBuffer();
    texture.setImage(new Uint8Array(image)).setMimeType('image/webp');
  }
  doc.createExtension(EXTTextureWebP).setRequired(true);
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));

  const out = path.join(MODELS_OUT, `${name}.${variant}.glb`);
  await io.write(out, doc);
  const after = triangles(doc);
  if (after !== before) throw new Error(`${name}: triangle count changed (${before} to ${after})`);
  const mb = (f) => (fs.statSync(f).size / 1e6).toFixed(2);
  console.log(`${name}.${variant}: ${mb(source)} MB -> ${mb(out)} MB, ${after} triangles`);
}

await Promise.all(Object.entries(MODELS).flatMap(([name, source]) =>
  Object.entries(VARIANTS).map(([variant, suffix]) => optimize(name, source, variant, suffix))));
