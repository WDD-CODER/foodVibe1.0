# Marketing site — design handoff

`look-v3.html` is the look the Human approved on 2026-12-02 for the public marketing site (plans 810-814). Open it
in a browser. It is one self-contained file: the page markup, its CSS and its behaviour script.

What it fixes:

- **Palette and type:** the `:root` tokens at the top of its `<style>` (deep green-black, sage, one brass accent,
  one stone section) and the font pairing the Human chose: the third one ("נוטו שחור"), Noto Sans Hebrew black for headings and
  Assistant for text. The file opens with that pairing selected.
- **Sections, in order:** top bar and hero with the live costing card, moving ticker, before/after slider, feature
  carousel, three-rooms switcher, facts grid, closing call, footer.
- **Behaviour:** the script at the bottom (costing maths, slider, carousel focus, room switcher, pointer effects).

What is not part of the site:

- The review bar at the top (`.review`, the three font buttons) and the other two font pairings.
- The publish-time details of the preview host (the `claude:viewport-fit-sides` meta, the safe-area paddings).

Every number, name and dish in the file is invented demo data.

## Where it is built

The site is its own project, not a folder of this repository (Human, 2026-12-02). `standalone/` holds the five
plans written for that project, with this design file and a copy of the terms; start at `standalone/START-HERE.md`.
