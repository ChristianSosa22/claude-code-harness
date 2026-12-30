---
name: ux-decisions
description: Makes the UX and UI decisions of a change before the code exists. Use it when you plan, specify, or improve anything that a person sees or operates - a new feature with a screen, a form, a dashboard, a flow, an empty or error state, a redesign, an audit of a UI or of its design system (spacing, typography, tokens, icons, consistency), or a request such as "make this easier to use" or "this looks generic". Use it also while you write the proposal, design, or specs of an OpenSpec change that has screens, and when you review an existing screen. Do not use it for work with no user interface.
---

# UX decisions

A plan that says only "add a page that lists the invoices" leaves the important choices to the
moment of the code. Then the result is the average screen: all the actions have the same weight, the
data has the order of the database, and only the state with perfect data exists. This skill moves
those choices into the plan, where a change is cheap and the owner can review it.

The result is a short list of decisions with their reasons, not a lecture about design.

## Start from the project

Read what the project already decided: its UX guide, design tokens, component library, and two or
three screens near the change. Those win over the defaults here, because a screen that agrees with
its neighbors is easier to learn than a better screen that does not. If a project rule harms the
user, follow it and report the problem to the owner. If the owner asks for an audit or a redesign,
the system itself is under review: see `references/redesign.md`.

The text of the interface uses the language and the tone of the project, not the language of this
skill or of the chat.

## Answer these before the layout

1. **Who does what here, and how often?** A daily task needs speed and density. A task of once a
   year needs guidance and safe defaults.
2. **What does the person want to know or do first?** That item gets the top of the screen. A
   promotion, a setting, or a company message does not.
3. **What is the one main action?** If you find two, the screen possibly does two jobs. Split it, or
   choose one.
4. **What can go wrong, and what does it cost?** The cost decides between undo, a confirmation, and
   nothing.
5. **What can you remove?** Examine each field, label, and card. If no decision of the person depends
   on it, remove it or move it one level down.

If the request does not answer 1 or 2 and the code does not show it, ask the owner. A guess here
makes every later decision wrong. For the rest, choose, and record the choice.

## Decide

These are defaults with reasons. Leave one when the case is different, and say why.

### Hierarchy and actions

- Give one action per view the primary style. If every button is strong, none shows the next step.
  The other actions are secondary or text. A destructive action does not look like the main one.
- Name a button with its result: "Send invoice", not "Submit" or "OK".
- Show the most important value with size and weight, and its label small and quiet. Equal sizes
  make the person read everything to find one number.
- Put frequent actions on the screen, and rare actions in a menu. A grid of equal tiles makes ten
  different things look equally important: use a few shortcuts and a list that the eye can scan.

### Text and alignment

- Align text to the start edge when it can occupy more than one line, with its title and its
  values. In centered text each line starts at a different place, and the eye must search for it.
  Centered text is good for one short line, such as an empty state or a dialog title.
- Divide a dense sentence into parts that a person can compare: attributes as short labels, the
  price apart from the rating, the old price next to the discount.
- Remove words that fit any product, such as "discover" or "without limits". Write facts.
- Design for the longest real text, and for the languages of the project. If a navigation label
  does not fit, change the word. A cut label is a puzzle.

### Color

- Use color for meaning: action, state, selection. Most of the screen is neutral.
- A brand color is not automatically a good button color. Calculate its contrast. If it fails, use
  a darker tone, another color of the palette, or a neutral for the action, and keep the brand
  color for the logo and small accents.
- Never use color as the only signal. Add text, an icon, or a shape.

### States

The state with perfect data is one of many. For each view and each component that loads, saves, or
accepts input, decide what the person sees and can do in each state that applies:

- empty for the first time, and empty because of a filter: these are different messages;
- loading, saving, and success;
- error, with what happened, what to do now, and the input of the person kept;
- partial data, no permission, no connection;
- one item, very many items, and a very long value.

If an operation makes the person wait, show that the system received the action, how it advances,
and how it ended. A file upload, for example, has: ready, file over the area, progress with cancel,
done with the name of the file and remove, and failed with retry.

### Flow

- Ask for information when it is necessary, not before. Fill in what the system already knows.
- Validate a field when the person leaves it, and put the error next to the field.
- Prefer undo to a confirmation. Persons accept frequent confirmations without reading them. Keep
  the confirmation for what cannot be undone, and name the object in it.
- Keep the place of the person: filters, scroll position, and drafts survive a visit to a detail.

## Read more only when the change needs it

| The change has | Read |
|---|---|
| A new visual style, theme, dark mode, or a screen that looks generic | `references/visual.md` |
| Use on phones, tables, charts, or navigation | `references/responsive.md` |
| Transitions, live values, or waits that the person notices | `references/motion.md` |
| An existing screen to review or improve | `references/review.md` |
| An audit of consistency, a stronger design system, or a full redesign | `references/redesign.md`, with `review.md` and `visual.md` |

## Write the decisions

In an OpenSpec change, put this block in `design.md`. In other work, put it in the plan.

```markdown
## UX decisions

- **Person and task:** <who, what, how often>
- **First on the screen:** <item> - <why>
- **Primary action:** <label> - <what happens after it>
- **Decisions:**
  - <decision> - <reason> - rejected: <alternative>
- **States:** <state>: <what the person sees and can do>
- **Left out:** <what you removed or moved, and why>
- **Open questions:** <only what the owner must answer>
```

Record the choices that another designer could make in a different way. Do not record the obvious
ones: a list of forty items hides the five that the owner must examine.

Then make each decision testable. "Clear feedback" is not a scenario. "WHEN the upload fails, THEN
the row shows the reason and a Retry button, and the file stays selected" is one.

If the project asks for mockups before the specs, make the mockup from this block, and include at
least one state that is not the perfect one.
