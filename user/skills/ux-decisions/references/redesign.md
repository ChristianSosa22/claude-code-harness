# Audit and redesign of an interface

Use this when the owner asks for an audit of the consistency, a stronger design system, or a full
redesign. For one screen with a usability problem, `review.md` is enough. For a redesign, do the
review first: a consistent interface can still fail its task.

Four goals decide each choice, in this order when two of them conflict: the person completes the
task, the interface is consistent, the system gets stronger, and there is less of everything.

## 1. Make the inventory

Count what exists before you judge it. An opinion such as "the spacing feels off" starts a
discussion; "23 different gaps, 14 of them used once" ends it.

| Examine | Look for |
|---|---|
| Spacing | Each padding, margin, and gap outside the scale; equal relations with different gaps |
| Alignment | Edges that almost agree, icons off the center of their text, columns with no shared line |
| Borders | Different widths and colors for the same job; a border and a background that both divide |
| Color | Values outside the tokens, near duplicates, one color with two meanings |
| Type | Sizes, weights, and line heights in use; two levels that look the same |
| Components | Variants that do the same job; the same component made again by hand |
| States | For each component: which of the states in `visual.md` are missing or different |
| Hierarchy | More than one primary action; titles of the same level with different styles |
| Icons | Mixed families, sizes, or line widths; the same icon with two meanings |

Get the numbers from the code. Adapt the pattern to the styles of the project:

```bash
git grep -hoE '(padding|margin|gap)[a-z-]*: *[^;]+' -- '*.css' '*.scss' | sort | uniq -c | sort -rn
git grep -hoE '\b[a-z-]+-\[[^]]+\]' -- '*.tsx' '*.jsx' '*.vue' '*.html' | sort | uniq -c | sort -rn
```

The second one finds the arbitrary values of Tailwind. Then look at the rendered screens: the code
does not show an edge that is 3 px off because of the content.

## 2. Repair the system before the screens

A wrong value on ten screens is usually one missing token. Correct the token, and the screens
follow. `visual.md` has the default values for spacing, type, icons, radius, elevation, and states.

- Map each value outside the scale to the nearest step. If two steps are equally near, use the
  smaller one inside a group and the larger one between groups.
- Join variants that do the same job. Add a variant only for a job that none of them does.
- Name a token for its job (`surface-raised`), not for its look (`gray-100`), so that dark mode and a
  new brand change the value and not each screen.
- In an audit the tokens of the project are also under review. Propose their change as a change of
  the system, with its effect on the other screens. Never repair one screen with a private value.

## 3. Delete before you add

For each element ask what the person would do in a different way without it. If the answer is
"nothing", delete it. Usual candidates:

- a label that repeats its value or the title above it, and an introduction that nobody reads;
- a border, card, or divider where space already shows the group;
- an icon that decorates and does not identify;
- a second path to the same action on the same screen;
- a badge, color, or shadow that every item has, because then it distinguishes none.

Then make what remains stronger: a clearer size for the one important thing, not a new decoration.

Do not delete these to make the screen look clean: the label of an input, the visible focus, the text
of an error, the price or the consequence of an action, legal text, and the sign that more content
exists. If you move something instead, say where it is now.

## 4. Deliver

Give the owner this before the code, with a mockup of the before and after for each major screen.

```markdown
## Audit
<counts from the inventory, then the findings in the format of review.md>

## Major changes
| Before | After | Why it is better for the person | Cost |
|---|---|---|---|

## System
- **Spacing:** <scale, exceptions, and old value -> new value>
- **Type:** <role: size / line height / weight>
- **Icons:** <family, sizes, line width, when they have text>
- **Tokens:** <variants, radius, elevation, and states: added, changed, removed>

## Deleted
- <element> - <why nobody misses it, or where it is now>

## Order of the work
<tokens, then shared components, then screens; what each step can break>
```

Only the changes that another designer could dispute get a row in "Major changes". The rest is in the
mapping of old values to new ones.

## Is it finished?

A good redesign seems obvious: the person sees the content and the next step, and not the design.
Examine it with these questions:

- Can you say the purpose of the screen and its main action after a look of five seconds?
- Does each spacing value come from the scale, and each color, radius, and shadow from a token?
- Can you remove one more element without a loss for the task? Then remove it.
- Does each element have a reason from the task? "It looked empty" is not one.
- Does everything in "what works" from the review still work?
