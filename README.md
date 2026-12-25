# LuasKart website

An interactive 3D motorsport website. A go-kart drives out of the sunset on a real race track. Scrolling lifts the camera and drives it along the tarmac, then the lights come on over three more designs in the garage. Everything still works on devices that cannot run 3D.

![The LuasKart single seater on the track](public/social-preview.jpg)

## Highlights

- **One WebGL canvas for every scene.** The page slides over a fixed stage, so the hero and the showcase never need a second renderer.
- **A photograph you can drive on.** A 360° circuit photo is projected onto the ground, so the kart sits in it with matching light, reflections and shadows. The track image is about 100 KB.
- **Scrolling drives the kart.** The page layout decides where the road, the starting boxes and the garage bays are, so text and 3D line up on every screen shape.
- **Details point to the kart.** Choosing a fact turns the kart and draws a line to the part it describes.
- **Models load only when needed.** The hero kart comes first, the showcase karts when you scroll towards them, and full-detail models only on capable devices.
- **Compressed models.** Meshopt and WebP cut each file by 66 to 75% without removing a triangle.
- **Graceful fallbacks.** Still images replace the 3D scene when WebGL is missing, a model fails to load, or the graphics context is lost.
- **Accessible.** Keyboard operation, visible focus, reduced motion support and automated WCAG 2.2 AA checks.

## Stack

Astro, TypeScript, React, React Three Fiber, Drei, Three.js, GSAP and Tailwind CSS. The output is fully static.

## Getting started

Requires Node.js 22.23.4 or newer.

```bash
npm install
npm run dev       # http://localhost:4321
```

| Command | Purpose |
| --- | --- |
| `npm run check` | Type checks |
| `npm run build` | Production build in `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Browser tests (content, 3D loading, fallbacks, accessibility) |
| `npm run assets` | Recreate web assets from the source files |

Add `?quality=static`, `?quality=light` or `?quality=detail` to the address to try each quality level.

## Structure

```text
src/
  components/   Page sections
  data/         Text, karts and achievements (edit content here)
  stage/        The 3D scene: loading, lighting, track, road, garage and karts
  lib/          Scroll reveals, navigation and icons
scripts/        Asset optimisation and still-image capture
public/         Optimised models, images and fonts
tests/          Playwright tests
docs/           Design, asset and deployment guides
```

To add a result, edit `src/data/achievements.ts`. To add kart information, edit `src/data/karts.ts`.

## More

- [Design system](docs/DESIGN-SYSTEM.md)
- [Typography](docs/TYPOGRAPHY.md)
- [Assets and naming](docs/ASSETS.md)
- [Deployment](docs/DEPLOYMENT.md)

## Credits

- Track panorama: [Zwartkops Straight Sunset](https://polyhaven.com/a/zwartkops_straight_sunset) by Dimitrios Savva and Jarod Guest, Poly Haven, CC0
- Font: [Anek Latin](https://github.com/EkType/Anek) by Ek Type, SIL Open Font License
- Social icons: Simple Icons

The LuasKart name, logo, kart designs and photographs are not covered by an open-source licence.

Website crafted by Sanjay.
