# Typography

One family, [Anek Latin](https://github.com/EkType/Anek) by Ek Type (SIL Open Font License), in two widths:

- **Anek Display**: width 125, weight 800. Headings only. Its wide, squared letters relate to the LUASKART lettering on the emblem and karts.
- **Anek Text**: width 110, weights 400 and 600. Everything else.

All styles live in `src/styles/type.css`. Tailwind's own text sizes, weights and families are switched off, so use the classes below.

| Class | Use | Phone (390) | Tablet (820) | Desktop (1440) | Line height | Letter spacing |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `type-display` | Hero headline, Vision, Mission, Contact, 404 | 41 | 56 | 56 | 1.06 | -0.016em |
| `type-title` | Section titles, opened kart, AIR 1 | 30 | 39 | 51 | 1.08 | -0.012em |
| `type-heading` | Kart names, events, social links | 20 | 22 | 25 | 1.2 | -0.004em |
| `type-statement` | Vision, Mission | 21 | 26 | 33 | 1.36 | 0 |
| `type-lead` | Hero text, awards, email address | 19 | 21 | 24 | 1.5 | 0 |
| `type-body` | Descriptions, detail list | 17 | 17 | 18 | 1.55 | 0 |
| `type-label` | Buttons, links, detail labels (body size, weight 600) | 17 | 17 | 18 | 1.25 | 0 |
| `type-caption` | Navigation, credit | 14 | 15 | 15 | 1.35 | 0.005em |

Sizes are in pixels at the default browser text size. They change smoothly between these windows and stop growing on very large ones. Phones held sideways and very small phones have their own values.

## Rules

- Space around text comes from `--gap-text` (heading to text), `--gap-action` (text to button) and `--gap-group` (between groups).
- Headings are upright and in sentence case. Do not add italics, outlines, gradients or all capitals.
- Section titles are chalk. Yellow marks first places, the detail in focus and actions.
- Text over the hero picture needs at least 4.5:1 contrast (headline 3:1). `--shade` in `global.css` sets the shading behind it, and the tests measure it.
- Keep lines under about 60 characters.

## Loading

Two files (51 KB together) are preloaded. Accented letters and the rupee sign are in two extra files that download only when a page uses them. Until the fonts arrive, a system font is shown at the same proportions so that the layout stays still.

Run `npm run assets` to rebuild the files. The characters and widths are listed in `scripts/optimize-images.mjs`.
