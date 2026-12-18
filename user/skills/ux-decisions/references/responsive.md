# Decisions for each screen size

A small screen shows less at one time. Decide what comes first; do not only put the columns in one
stack. Say in the design what changes at each size, and why.

## Layout

- Put a breakpoint where the content stops working, not at the width of a device.
- The page never scrolls horizontally. WCAG asks for this at 320 px. A wide table or a code block
  can scroll inside its own container, with a visible sign that there is more.
- Use fluid sizes (`clamp()`, `minmax()`, container queries) before you add more breakpoints. Keep a
  `rem` part in a fluid font size, so browser zoom continues to work.

## Navigation

| Case | Pattern |
|---|---|
| Three to five main destinations, frequent changes | Bar at the bottom on phones, side or top bar on desktop |
| Many destinations, or rare ones | Drawer or menu, with the frequent ones still visible |
| Two to four views of the same object | Tabs |

Always show the text of the main destinations, and which one is active.

## Touch

- Make targets 44 px or more (Apple: 44 pt, Android: 48 dp). WCAG 2.2 AA accepts 24 px as the
  minimum. The target can be larger than the visible icon.
- Put the main action where the thumb arrives, and a destructive action away from it.
- Hover does not exist on touch. Nothing necessary can depend on it.

## Forms

- Use the correct input type and `autocomplete`, so the phone shows the correct keyboard and fills
  the data.
- Use 16 px or more in inputs. With less, iOS zooms the page on focus.
- Make sure that the keyboard does not cover the active field or the main action.

## Tables and charts

- First ask what the person does with the table. To find one row: show a list with the two or three
  fields that identify it, and open a detail. To compare columns: keep the table, fix the first
  column, and let the rest scroll.
- For a chart on a phone, show fewer series and fewer labels, and write the conclusion as text. A
  smaller copy of the desktop chart is not readable.

## Examine

Widths of 320, 360, 768, and 1280 px; zoom of 200 %; keyboard open; landscape; safe areas; the
longest text of the project.
