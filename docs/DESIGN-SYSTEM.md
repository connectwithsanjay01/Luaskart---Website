# Design system

The site is one drive from the track into the garage. The interface around it stays quiet, so the karts and trophies carry the page. Shape, surface and movement are defined once in `src/styles/system.css`. Text styles are in [TYPOGRAPHY.md](TYPOGRAPHY.md).

## Shape

| Token | Use |
| --- | --- |
| `--corner-control` | Buttons, rows, the plate behind a navigation link |
| `--corner-surface` | The list of kart details |
| `--corner-sheet` | Whole sections that slide over the one before |

- A shape inside another one uses the outer corner minus the gap between them (`--inset`), so both curves stay parallel.
- Browsers that support `corner-shape` draw corners that ease into the straight edge. Others draw normal round corners. `--curve` keeps both equally round to the eye.
- The painted bays on the track and in the garage have the same rounded front.

## Surfaces

Colours: near black `pit`, livery yellow, emblem gold, warm white `chalk` and grey `grit`.

- `--raised` is a surface above the page, `--raised-high` marks the active or hovered part of it.
- `--edge` is the light caught by the top edge. `--shadow-near` is for small controls.
- Yellow is for actions, first places and what is being pointed at. Gold is for special awards.
- No blurred glass, no gradients as decoration, no cards around content that does not need one.

## Movement

| Token | Use |
| --- | --- |
| `--time-press` (0.1 s) | The answer to a press |
| `--time-state` (0.22 s) | Colour changes |
| `--time-move` (0.55 s) with `--spring` | A part that travels, such as the line under the current section |

- The control itself never moves. The plate behind its label does, so the area that reacts stays still.
- The 3D scene uses `src/stage/spring.ts`. A movement that is interrupted keeps its speed and turns smoothly towards the new place.
- With reduced motion, parts change place at once and only colours fade.

Every control has a hover, focus, pressed and, where it applies, disabled state. Pointing at a kart with a mouse, a finger or the keyboard dims the lights over the others.

## Navigation

A clear bar across the top: emblem and name, the sections beside them, and Contact with an outlined Email Us pill at the far end. Its height is `--nav`, and every section starts its content below that.

- Over the opening view the bar has no background. Further down, the page fades out before it reaches the bar, so a line of text is never cut in half by it.
- Over the yellow section the bar turns black on yellow.
- Below 56rem of width the links move behind a Menu button into a full panel. The limit follows the text size, so readers with large text get the menu as well.
- After the introduction the emblem lands in the bar and the rest appears around it.

## Keeping it smooth

- `src/stage/WarmUp.tsx` draws every part of the garage once, in one hidden pixel, while the kart is still on the track. Without it the page stalls for about a tenth of a second when the lights come up.
- Do not round or clip a large picture or the 3D picture with `border-radius` and `overflow`. Some browsers stall for up to a third of a second when it first scrolls into view. Paint the corners instead, as `.stage::after` does.
