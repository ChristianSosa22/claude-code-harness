# Visual decisions

Use the tokens of the project. If it has none, choose a small set and write it in the design, so
each new screen does not invent its own values.

## A small system

- **Type:** four or five sizes and two or three weights. Make adjacent levels clearly different,
  because a difference of 1 px looks like an error. Body text is usually 16 px with a line height
  near 1.5, and a line of 45 to 75 characters. Large titles need a smaller line height.
- **Numbers:** use tabular figures where values change or align in a column.
- **Space:** one scale, for example 4, 8, 12, 16, 24, 32, 48. The space inside a group is smaller
  than the space between groups. This shows what belongs together without a border.
- **Shape and depth:** one or two radii. When a rounded element is inside another, the inner radius
  is smaller. Use a shadow for what floats, not for each card.
- **Icons:** one family, with a text label unless the icon is universal, such as search or close.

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
