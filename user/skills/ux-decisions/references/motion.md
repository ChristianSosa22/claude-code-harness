# Motion decisions

Motion is useful when it answers a question of the person: did it receive my action, where did this
come from, what changed? If it answers none, leave it out. It costs time in each use.

## What to show for a wait

| Wait | Show |
|---|---|
| Less than 0.1 s | Only the result |
| 0.1 to 1 s | A change in the control, such as the pressed state. No spinner, because it only flashes |
| 1 to 10 s | A loading state in the place of the content, with its shape if you know it |
| More than 10 s | Real progress, a way to cancel, and permission to leave the screen |

- Never invent a percentage. If you do not know the progress, show the current step.
- Keep the size of a button while it loads, and prevent a second send.
- Use an optimistic update only when failure is rare and you can revert it clearly. Do not use it
  for a payment or a delete.

## Values

Start from these, and put them in tokens, so that all the screens move in the same way.

| Use | Duration |
|---|---|
| Press, hover, toggle | 100 to 150 ms |
| Menu, tooltip, small panel | 150 to 250 ms |
| Dialog, drawer, change of layout | 250 to 350 ms |

- Use ease-out for what enters and ease-in for what leaves. The exit is faster than the entry.
- Animate `transform` and `opacity`. Width, height, and position make the browser calculate the
  layout on each frame.
- The person can act during the animation. A new action interrupts it.
- A frequent action has less motion than a rare one.

## Data

- Animate a number or a chart when the value changes, so that the person sees the change. Do not
  count from zero on each visit: it delays the reading.
- Keep the place of list items. If a new item arrives while the person reads, offer it; do not push
  the content.

## Accessibility

- With `prefers-reduced-motion`, remove movement and scale, and keep a short fade or an immediate
  change. The information of the animation stays available.
- Announce a result that appears without a change of focus with a live region.
- No flash more than three times in one second. Motion that starts alone and lasts more than 5 s
  needs a way to pause it.
