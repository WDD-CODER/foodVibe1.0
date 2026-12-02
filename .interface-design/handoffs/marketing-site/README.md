# Marketing site — design handoff

`standalone/design/look-v4.html` is the current look of the public marketing site (preview v4, 2026-12-02). It was
built phone first after the Human found v3 too crowded and too large on a phone. Open it in a browser and use the
switcher at the top to see it at phone (390px), tablet (820px), desktop (1280px) and large-screen (1600px) widths.

It uses the app's screen sizes (phone up to 767px, tablet 768-1023px, desktop from 1024px, narrow phones up to 419px)
plus one site-only step for large screens from 1440px. In the preview they are container queries so the switcher
works; the site writes them as media queries. Every number, name and dish in it is invented demo data.

## Where it is built

The site is its own project, not a folder of this repository (Human, 2026-12-02). `standalone/` holds the five
plans written for that project, with this design file and a copy of the terms; start at `standalone/START-HERE.md`.
