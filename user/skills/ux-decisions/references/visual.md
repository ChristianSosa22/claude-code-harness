# Visual decisions

Use the tokens of the project. If it has none, choose a small set and write it in the design, so
each new screen does not invent its own values.

## A small system

- **Type:** four or five sizes and two or three weights, from the table below. Make adjacent levels
  clearly different, because a difference of 1 px looks like an error. Body text is usually 16 px
  with a line height near 1.5, and a line of 45 to 75 characters. Large titles need a smaller line
  height.
- **Numbers:** use tabular figures where values change or align in a column.
- **Space:** one scale: 4, 8, 12, 16, 24, 32, 48. Each padding, margin, and gap is a step of it, with
  no arbitrary values, because the eye sees 14 next to 16 as an error. Larger layout space continues
  in steps of 16. Sizes, such as the height of a control, are multiples of 4. The only exceptions are
  border widths, the focus ring, and an optical correction of 1 or 2 px with its reason. The
  space inside a group is smaller than the space between groups. This shows what belongs together
  without a border.
- **Shape and depth:** one or two radii, and a full radius for pills and avatars. When a rounded
  element is inside another, the inner radius is smaller. Use a shadow for what floats, not for
  each card.
- **Icons:** one family in one style, with a text label unless the icon is universal, such as search
  or close. If the style is outline, a filled icon means only "selected". Use 16 px
  next to small text, 20 px in controls, and 24 px alone, with the same line width at each size.

Start from these values if the project has none. The line heights stay on the 4 px grid.

| Role | Size / line height | Weight |
|---|---|---|
| Page title | 32 / 40 | 600 |
| Section title | 24 / 32 | 600 |
| Group title | 20 / 28 | 600 |
| Body, inputs | 16 / 24 | 400 |
| Labels, secondary text | 14 / 20 | 400, or 500 for a label |

Write the sizes in `rem`. A dense tool can use 14 / 20 as its body text on desktop.

| Elevation | Use | Look |
|---|---|---|
| 0 | Page, cards, table | No shadow; a border or a surface color only if space is not enough |
| 1 | Menu, popover, sticky bar over content | Small shadow |
| 2 | Dialog, drawer | Large soft shadow, with a layer that darkens the page |

## States of a component

Define these once in the system, so that all the controls answer in the same way.

| State | Default |
|---|---|
| Hover | One step of surface or tone; never the only sign that it is interactive |
| Pressed | One more step in the same direction |
| Focus | Ring of 2 px with an offset of 2 px, visible on each surface; never removed |
| Selected | A sign that stays, different from hover, and not only color |
| Disabled | Quieter, with the reason near it; if the reason is not clear, leave it active and explain |
| Loading | The same size, with the action blocked |
| Error | Border, icon, and text next to the control |

Two or three button variants (primary, secondary, text) and one destructive are usually enough.

## Contrast

Calculate the ratio from the real color values. A visual estimate is wrong most often for yellow,
orange, and light green, where white text looks acceptable and fails.

| Item | Minimum (WCAG 2.2 AA) |
|---|---|
| Text | 4.5:1 |
| Large text: 24 px, or 18.7 px bold | 3:1 |
| Borders of inputs, icons with meaning, focus indicator | 3:1 |

Examine the text on a button in each of its states, and the secondary gray text: these fail most.

## Dark mode

Dark mode is a second set of decisions, not an inversion of the first.

- Use a very dark gray for the background, and a lighter gray for each surface that is nearer.
  Shadows are almost invisible on dark, so lightness shows the depth.
- Keep near-white for the main text, and a softer gray for the secondary text. If both are pure
  white, the hierarchy disappears.
- Reduce the saturation of accent colors, because a strong color seems to glow on dark. A light
  accent needs dark text on it.
- Calculate the contrast again. A pair that passes in light mode proves nothing here.

## Signs of a generic screen

Each of these is acceptable with a reason. Together and without a reason, they show that nobody
decided:

- a purple or blue gradient on buttons, titles, or backgrounds that the brand does not use;
- every element centered;
- three equal cards with an icon, a title, and two lines of text;
- emoji or sparkles as icons, and a badge on everything;
- colored glow shadows, and a card inside a card;
- text that fits any product.

Do not replace one fashion with another. Go back to the task: what does the person compare, decide,
or do here? Give that item the space, and use the real content and the real data of the project.
