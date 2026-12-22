// Redraws the screenshots used by the gallery page and the README: `bun run thumbnails`.
// The gallery (index.html) is the list: every assets/thumbnails/<template>-<slide>-<theme>.png it references is rendered from the real slide.
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openDeck, openPage, REPOSITORY_ROOT, showSlide, TEMPLATES_DIRECTORY, type Theme } from "./render.ts";

const THUMBNAILS_DIRECTORY = join(REPOSITORY_ROOT, "assets", "thumbnails");
// Half the slide size: sharp enough for a card in the gallery, small enough to keep the repository light.
const THUMBNAIL_SCALE = 0.5;
const HIDE_CONTROLS = ".deck-theme-toggle, .reveal .controls, .reveal .progress, .reveal .slide-number { display: none !important; }";

type Thumbnail = { file: string; template: string; slide: number; theme: Theme };

export function thumbnailsInGallery(html: string): Thumbnail[] {
  const found = new Map<string, Thumbnail>();
  for (const match of html.matchAll(/assets\/thumbnails\/(([a-z0-9-]+)-(\d{2})-(light|dark)\.png)/g)) {
    found.set(match[1], { file: match[1], template: match[2], slide: Number(match[3]), theme: match[4] as Theme });
  }
  return Array.from(found.values());
}

if (import.meta.main) {
  const thumbnails = thumbnailsInGallery(readFileSync(join(REPOSITORY_ROOT, "index.html"), "utf8"));
  mkdirSync(THUMBNAILS_DIRECTORY, { recursive: true });
  const browser = await chromium.launch();
  try {
    const decks = new Set(thumbnails.map((thumbnail) => `${thumbnail.template} ${thumbnail.theme}`));
    for (const deck of decks) {
      const [template, theme] = deck.split(" ") as [string, Theme];
      const { page, close } = await openDeck(browser, join(TEMPLATES_DIRECTORY, template, "index.html"), theme, THUMBNAIL_SCALE);
      await page.addStyleTag({ content: HIDE_CONTROLS });
      for (const thumbnail of thumbnails.filter((candidate) => candidate.template === template && candidate.theme === theme)) {
        await showSlide(page, thumbnail.slide - 1);
        await page.screenshot({ path: join(THUMBNAILS_DIRECTORY, thumbnail.file) });
      }
      await close();
    }
    console.log(`Drew ${thumbnails.length} thumbnails in ${THUMBNAILS_DIRECTORY}`);

    const gallery = await openPage(browser, join(REPOSITORY_ROOT, "index.html"), "light");
    await gallery.page.waitForLoadState("load");
    await gallery.page.screenshot({ path: join(REPOSITORY_ROOT, "assets", "preview.png"), fullPage: true });
    await gallery.close();
    console.log("Drew assets/preview.png from the gallery page");
  } finally {
    await browser.close();
  }
}
