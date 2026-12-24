# Make the video

## Write the script

`script.json` holds one line per sentence or pair of sentences, with an id of one letter for the scene
and one digit for the line:

```json
{
  "voice": "en_US-ryan-high",
  "lines": [
    { "id": "a1", "text": "The library lends tools now, not only books." },
    { "id": "a2", "text": "Say Lucía wants a drill.", "say": "Say Loosee-ah wants a drill.", "gap": 0.7 }
  ]
}
```

- `text` is the caption. `say` replaces it for the voice when the voice reads a word badly, such as a
  name in another language. `gap` is the silence after the line, in seconds (0.32 if you leave it out).
- 150 to 240 words make 60 to 90 seconds. Above 120 seconds, cut an idea.
- Order: what the product is and what changed (2 or 3 lines), the ideas, what was left out (one
  line), and a recap with one short phrase per idea.
- Each idea: a person with a name and a problem, the obvious solution, why it fails, what we do.
- At most one big line per idea, of 3 to 8 words, alone on the screen. When every line is punchy,
  none is.
- No name of a file, table, or function. Say "a mark on each request", not "`notified_at`".
- For Spanish, use the voice `es_MX-claude-high`. The list of voices is in the documentation of Piper.

## Draw the scenes

Copy `assets/video.html` and `assets/scenes.js` to a folder in the scratchpad, beside `script.json`.
The page is 1280 by 720. A cue is the id of a line, plus or minus seconds: `b2`, `b2+0.4`, `end`.

| Attribute | Effect |
|---|---|
| `data-from`, `data-to` on `.scene` or `.punch` | When the scene is visible |
| `data-in`, `data-out` | The element appears, or disappears |
| `data-p`, `data-q` | The CSS variable `--p` or `--q` goes from 0 to 1, for example to remove a cover |

- Use the colors and the fonts of the project, so that the video looks like the product.
- Show the mechanism and not only words: the thing that moves, breaks, or gets a mark. Show the
  failure of the obvious solution.
- An element appears when the voice names it, 0.1 to 0.4 seconds after.
- Text of 24 px or more. The captions occupy the lowest 92 px.
- Use only the cue attributes for motion. CSS transitions and animations do not work, because each
  frame is a separate picture.

## Make it

```bash
V=~/.claude/skills/explain-change/scripts/video.mjs
node "$V" setup                        # once per machine: a Python environment and the encoder
node "$V" voice <folder>               # script.json -> voice.wav and timing.js, prints the times
node "$V" frames <folder> 9 22.5 48    # sample pictures, one per time in seconds
node "$V" render <folder>              # explainer.mp4 and poster.jpg
```

Run them from the project if it has Playwright: the script uses that one. If it has none, `setup`
installs one in the cache folder (`~/.cache/explain-change`, or `EXPLAIN_CHANGE_CACHE`).

`poster.jpg` is the picture at a third of the video. For another moment, put its time in seconds on the
`body`: `<body data-poster="27.5">`.

Look at one sample of each scene before `render`: text that touches a cover, an empty half of the
screen, a label that is cut. `render` takes one to three minutes. A cue with an id that is not in the
script stops the command with its name.
