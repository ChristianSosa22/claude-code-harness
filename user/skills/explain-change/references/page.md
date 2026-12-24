# Make the page

`assets/page.html` has the styles, both themes, one example simulator, the four groups of "left out",
and the question box. Its content is an invented library: replace all of it, also the text of
`NOTES`. Change the colors and the fonts to those of the project.

## Something to try

Each idea gets a small simulator where the person changes one thing and sees the consequence. Good
forms:

- a person in different situations, and what each role sees;
- the inputs of a rule, with the line that decided marked and the rest skipped;
- the obvious solution and ours side by side, with a control that makes something fail.

Write the logic from the code, and start in the state that shows the point. Put one path to the code
under each simulator, for a reader who wants more.

## The question box

It asks Claude with the capability `sample`, so the page answers follow-up questions about tradeoffs.
The model knows only `NOTES`. Put there the decisions, the rejected alternatives, the four groups of
"left out", and the open questions, in at most about 700 words. The box hides when the capability is
not available. The three suggested questions are ones that a careful owner would ask, not ones that
the page already answers.

## Create the artifact

1. Read the guide of the artifact tool for pages and for design first: it has the limits of the frame.
2. Create the page from files: `index.html`, `explainer.mp4`, and `poster.jpg`.
3. Declare the capability `{ "sample": {} }`.
4. To change it later, update the same artifact, so that the link stays valid.
