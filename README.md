# Slide templates

Three complete slide decks to start from, built on [reveal.js](https://revealjs.com). A deck is one HTML file. It opens straight from disk with a double click: no build step, no server, no network.

![The gallery page: a technical talk, a project update and a teaching session, each with four slide thumbnails](assets/preview.png)

| Template | Use it for | What is in it |
|---|---|---|
| `technical-talk` | Explaining how something works to engineers | Highlighted code, a diagram written as text, before and after, a chart image |
| `project-update` | Reporting to the people who decide | Conclusion first, big numbers, a bar chart, a timeline, a decisions table, risks |
| `teaching-session` | A class or a workshop | Goals, a worked example, code, a timed exercise, common mistakes, a recap |

Every template works in light and dark, respects the "reduce motion" system setting, shows a visible focus ring for keyboard users, and prints to PDF.

## Look at the templates

Clone the repository and open `index.html` in a browser. It is a gallery of the three templates; click one to open it.

## Start a deck

You need [Bun](https://bun.sh) for this one command. Viewing and presenting need nothing but a browser.

```bash
bun run new technical-talk decks/my-talk
```

This copies the template into `decks/my-talk`. Open `decks/my-talk/index.html` in a browser, then edit the file: each `<section>` is one slide, and the comment above it names its layout. Reload the browser to see a change.

The folder can be anywhere. Inside this repository the new deck shares the engine with the templates. Outside it (`bun run new project-update ~/talks/q3`) the deck gets its own copy of the engine, so you can move, zip or publish that folder on its own.

## Write slides

All three templates use the same layouts. Copy a `<section>` from any template into your deck.

| Layout | Markup |
|---|---|
| Title | `<section class="title">` with `.eyebrow`, `<h1>`, `.lead`, `.byline` |
| Section divider | `<section class="section">` |
| Statement | `<section class="statement">`, one `<h2>`, `<em>` for the accent color |
| Two columns | `<div class="columns">` with two children; add `wide-left`, `wide-right`, `three` or `middle` |
| Card, tag, callout | `.card`, `.tag` (`good` or `bad`), `.callout` |
| Code | `<pre><code class="language-python">` |
| Image | `<figure>` with `<img>` and `<figcaption>` |
| Numbers | `<div class="stats">` with `.stat` children (`.value`, `.label`, `.note`) |
| Bar chart | `<ul class="bars">`, one `<li style="--value: 72">` per bar |
| Timeline | `<ol class="timeline">`, `<li class="done">` or `<li class="now">` |
| Numbered steps | `<ol class="steps">` |
| Table | a plain `<table>` |
| Diagram | `<pre class="mermaid">` with a [mermaid](https://mermaid.js.org) graph |
| Quote | `<section class="quote">` with `<blockquote>` and `<cite>` |
| Closing | `<section class="closing">` with `<ul class="links">` |

Speaker notes go in `<aside class="notes">` inside the slide.

The slide is a fixed 1280 by 720 canvas that scales to the window. If you put too much on a slide it runs off the bottom; `bun test` tells you which slide (see [Check a deck](#check-a-deck)).

## Change the theme

Each deck has a `theme.css` next to its `index.html`. It is a short list of variables: colors, three font stacks, the heading weight and the corner radius, once for light and once for dark.

```css
:root {
  --deck-paper: #ffffff;   /* slide background */
  --deck-ink: #0e1326;     /* text */
  --deck-accent: #2a3fd0;  /* eyebrows, links, bars, section slides */
  --deck-radius: 14px;
  /* ... */
}

:root[data-theme="dark"] {
  --deck-paper: #0d1020;
  /* ... */
}
```

Change the values and reload. To use another template's look, copy its `theme.css` over yours.

Fonts are system fonts on purpose, so nothing is downloaded. To use your own, put the font files in the deck folder, add an `@font-face` rule to `theme.css`, and name the family in `--deck-font-heading` or `--deck-font-body`.

The engine styles live in `engine/deck.input.css` and are built with [Tailwind CSS](https://tailwindcss.com) into `engine/deck.css`, which is committed. You only rebuild if you edit that file or use a Tailwind utility class that no template uses yet:

```bash
bun install
bun run css
```

## Present

Open the deck's `index.html` in a browser.

| Key | Action |
|---|---|
| Right arrow, Space | Next slide |
| Left arrow | Previous slide |
| `F` | Full screen |
| `S` | Speaker view with notes and a timer |
| `T` | Switch between light and dark |
| `Esc` | Overview of all slides |
| `B` | Black out the screen |

The deck starts in the light or dark theme of your system and remembers what you pick with `T`. Add `?theme=dark` or `?theme=light` to the address to force one.

## Export to PDF

1. Open the deck in Chrome, Edge or another Chromium browser and add `?print-pdf` to the address, for example `index.html?print-pdf`.
2. Print (Ctrl+P or Cmd+P), choose "Save as PDF", and set margins to "None".

You get one page per slide. The PDF uses the light theme; use `?print-pdf&theme=dark` for the dark one.

## Check a deck

```bash
bun install
bun test
```

The tests open every template in headless Chromium and fail if a slide's content leaves the slide or is cut off, if a page requests anything that is not a local file, or if a theme's text colors fall below a 4.5:1 contrast ratio. Chromium comes from Playwright; if it is missing, run `bunx playwright install chromium` once.

After changing a template, `bun run thumbnails` redraws the screenshots used by the gallery and by this README.

## What is in the repository

```
index.html        gallery of the templates (also the GitHub Pages home page)
templates/        the three decks, each with its theme.css and assets
engine/           the shared styles and the script that starts reveal.js
vendor/           reveal.js, highlight.js and mermaid, with their licenses
scripts/          the "new deck" command and the screenshot tools
tests/            overflow, local-only and contrast checks
```

To publish the gallery with GitHub Pages, serve the repository root from the default branch; there is nothing to build.

## License

[MIT](LICENSE), copyright 2026 Noël Ruault.

The bundled libraries keep their own licenses, which are stored next to them: reveal.js (MIT, `vendor/reveal.js/LICENSE`), highlight.js (BSD 3-Clause, `vendor/highlight.js/LICENSE`) and mermaid (MIT, `vendor/mermaid/LICENSE`).
