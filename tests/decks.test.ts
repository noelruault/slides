// Opens every template from disk in headless Chromium and fails when a slide overflows or the page asks for anything that is not a local file.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser } from "playwright";
import {
  findOverflow,
  isLocalRequest,
  openDeck,
  openPage,
  REPOSITORY_ROOT,
  showSlide,
  slideCount,
  templateNames,
  TEMPLATES_DIRECTORY,
  THEMES,
} from "../scripts/render.ts";

const TIMEOUT = 60_000;
let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

test("there are templates to check", () => {
  expect(templateNames().length).toBeGreaterThanOrEqual(3);
});

for (const template of templateNames()) {
  for (const theme of THEMES) {
    test(
      `${template} (${theme}): every slide fits and every request is local`,
      async () => {
        const { page, requests, close } = await openDeck(browser, join(TEMPLATES_DIRECTORY, template, "index.html"), theme);
        const pageErrors: string[] = [];
        page.on("pageerror", (error) => pageErrors.push(String(error)));
        try {
          expect(await page.evaluate(() => document.documentElement.getAttribute("data-theme"))).toBe(theme);
          const total = await slideCount(page);
          expect(total).toBeGreaterThanOrEqual(8);
          expect(total).toBeLessThanOrEqual(12);

          const problems: string[] = [];
          for (let index = 0; index < total; index++) {
            await showSlide(page, index);
            for (const problem of await findOverflow(page)) problems.push(`slide ${index + 1}: ${problem}`);
          }
          expect(problems).toEqual([]);
          expect(pageErrors).toEqual([]);
          // An empty request log would mean the listener saw nothing, not that the deck is clean.
          expect(requests.length).toBeGreaterThan(3);
          expect(requests.filter((url) => !isLocalRequest(url))).toEqual([]);
        } finally {
          await close();
        }
      },
      TIMEOUT,
    );
  }
}

for (const theme of THEMES) {
  test(
    `the gallery page (${theme}) requests only local files and draws every thumbnail it shows`,
    async () => {
      const { page, requests, close } = await openPage(browser, join(REPOSITORY_ROOT, "index.html"), theme);
      try {
        await page.waitForLoadState("load");
        const thumbnails = await page.evaluate(() =>
          Promise.all(
            Array.from(document.querySelectorAll<HTMLImageElement>("img"))
              .filter((image) => image.offsetParent !== null)
              .map(async (image) => {
                // Images below the fold load lazily; this asks for them now so a missing file cannot hide there.
                image.loading = "eager";
                await image.decode().catch(() => {});
                return { source: image.getAttribute("src"), drawn: image.naturalWidth > 0 };
              }),
          ),
        );
        // One title slide and three more per template.
        expect(thumbnails.length).toBe(templateNames().length * 4);
        expect(thumbnails.filter((thumbnail) => !thumbnail.source?.endsWith(`-${theme}.png`))).toEqual([]);
        expect(thumbnails.filter((thumbnail) => !thumbnail.drawn)).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect(requests.filter((url) => !isLocalRequest(url))).toEqual([]);
      } finally {
        await close();
      }
    },
    TIMEOUT,
  );
}

describe("the checks themselves", () => {
  let directory: string;
  const root = pathToFileURL(REPOSITORY_ROOT).href;

  beforeAll(() => {
    directory = mkdtempSync(join(tmpdir(), "slide-templates-"));
  });

  afterAll(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  // A deck built to be wrong: without these two tests a broken detector would pass every template silently.
  function brokenDeck(slide: string, head = ""): string {
    const path = join(directory, `${Math.random().toString(36).slice(2)}.html`);
    writeFileSync(
      path,
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Broken</title>
<link rel="stylesheet" href="${root}/vendor/reveal.js/dist/reset.css"><link rel="stylesheet" href="${root}/vendor/reveal.js/dist/reveal.css">
<link rel="stylesheet" href="${root}/engine/deck.css">${head}<script src="${root}/engine/theme.js"></script></head>
<body><div class="reveal"><div class="slides">${slide}</div></div>
<script src="${root}/vendor/reveal.js/dist/reveal.js"></script><script src="${root}/engine/deck.js"></script></body></html>`,
    );
    return path;
  }

  test(
    "a slide with too much content is reported",
    async () => {
      const lines = Array.from({ length: 30 }, (_, index) => `<li>Line ${index + 1}</li>`).join("");
      const { page, close } = await openDeck(browser, brokenDeck(`<section><h2>Too long</h2><ul>${lines}</ul></section>`), "light");
      try {
        await showSlide(page, 0);
        expect((await findOverflow(page)).length).toBeGreaterThan(0);
      } finally {
        await close();
      }
    },
    TIMEOUT,
  );

  test(
    "a line of code wider than the slide is reported",
    async () => {
      const { page, close } = await openDeck(browser, brokenDeck(`<section><pre><code>${"wide ".repeat(80)}</code></pre></section>`), "light");
      try {
        await showSlide(page, 0);
        expect((await findOverflow(page)).length).toBeGreaterThan(0);
      } finally {
        await close();
      }
    },
    TIMEOUT,
  );

  test(
    "a request to another host is seen",
    async () => {
      const path = brokenDeck("<section><h2>Remote</h2></section>", `<link rel="stylesheet" href="https://example.com/font.css">`);
      const { requests, close } = await openDeck(browser, path, "light");
      try {
        expect(requests.filter((url) => !isLocalRequest(url))).toEqual(["https://example.com/font.css"]);
      } finally {
        await close();
      }
    },
    TIMEOUT,
  );
});
