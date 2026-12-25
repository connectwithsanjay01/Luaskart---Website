# Assets

Source files are kept outside version control. Only optimised web copies are committed. The scripts read the originals and never change them.

## Kart models

`public/models/<kart>.<variant>.glb`

| Kart | `light` | `detail` | Triangles (light / detail) | Draw calls |
| --- | ---: | ---: | ---: | ---: |
| `single-seater` | 0.93 MB | 1.87 MB | 76,106 / 171,090 | 28 |
| `double-seater` | 1.06 MB | 2.27 MB | 94,824 / 230,016 | 33 |
| `junior` | 0.85 MB | 1.69 MB | 83,316 / 183,624 | 29 |
| `performance` | 0.89 MB | 1.80 MB | 81,868 / 185,112 | 32 |

- `light` has a 2048 px texture and is what every device loads first.
- `detail` has a 4096 px texture. It replaces `light` only on capable devices, for the hero and an opened kart.
- Units are metres, +Y is up and +Z is forward. Wheels are separate nodes that roll around their local X axis.
- The models are visual designs. Do not read specifications from them.

## Images

| File | Use |
| --- | --- |
| `luaskart-logo-*.webp` | Official logo, trimmed and resized only |
| `track*.webp`, `track-light.hdr` | Circuit panorama and its lighting |
| `hero-track-*.webp` | Hero background while the 3D scene loads |
| `road.webp`, `road-grain.webp` | The same circuit seen from straight above: 9 m of road and kerb that repeats along its length, and its fine texture |
| `hero-*.webp`, `kart-*.webp` | Still images for devices without 3D |
| `kart-above.webp` | The hero kart from above, cut out with its shadow |
| `trophies-*.webp` | Trophy photo. Each trophy is outlined by hand and keeps its colours, and the room behind falls into darkness |
| `fade.webp` | Dark fade at the sides of the trophy photo |

## Recreating them

1. Put the originals in the folders listed in `scripts/paths.mjs`, or set `MODEL_SOURCE_DIR`, `RESOURCE_SOURCE_DIR` and `ENVIRONMENT_SOURCE_DIR`.
2. Run `npm run assets`. To redo only some images, name them: `node scripts/optimize-images.mjs road trophies`.
3. If the 3D scene changed, run `npm run dev` and then `node scripts/capture-stills.mjs`. It also accepts names: `hero`, `karts`, `above`.

Use lowercase names with hyphens. When replacing a model or image, visitors may see the old one for up to a day because of caching.
