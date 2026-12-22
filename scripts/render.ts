// Opens a deck from disk in headless Chromium, the same way a person double-clicking index.html would, and reports what it requested.
import { readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser, Page } from "playwright";

export const REPOSITORY_ROOT = resolve(import.meta.dir, "..");
export const TEMPLATES_DIRECTORY = join(REPOSITORY_ROOT, "templates");
export const SLIDE_WIDTH = 1280;
export const SLIDE_HEIGHT = 720;
export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export type OpenPage = {
  page: Page;
  /** Every URL the page asked for, local or not. */
  requests: string[];
  close: () => Promise<void>;
};

export function templateNames(): string[] {
  return readdirSync(TEMPLATES_DIRECTORY)
    .filter((name) => statSync(join(TEMPLATES_DIRECTORY, name)).isDirectory())
    .sort();
}

export function isLocalRequest(url: string): boolean {
  return url.startsWith("file://") || url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("about:");
}

export async function openPage(browser: Browser, htmlPath: string, theme: Theme, scale = 1): Promise<OpenPage> {
  const context = await browser.newContext({
    // Reveal scales its fixed-size slide to the window, so a smaller window is how a smaller picture of a slide is taken.
    viewport: { width: SLIDE_WIDTH * scale, height: SLIDE_HEIGHT * scale },
    // Offline proves the claim in the README: a deck needs nothing but its own files.
    offline: true,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto(`${pathToFileURL(htmlPath).href}?theme=${theme}`);
  return { page, requests, close: () => context.close() };
}

export async function openDeck(browser: Browser, htmlPath: string, theme: Theme, scale = 1): Promise<OpenPage> {
  const opened = await openPage(browser, htmlPath, theme, scale);
  await opened.page.waitForFunction(() => (window as any).Reveal?.isReady());
  return opened;
}

export async function slideCount(page: Page): Promise<number> {
  return page.evaluate(() => (window as any).Reveal.getTotalSlides());
}

/** Shows one slide with every fragment revealed and every diagram drawn, so what is measured is the fullest state of the slide. */
export async function showSlide(page: Page, index: number): Promise<void> {
  await page.evaluate((slideIndex) => {
    const reveal = (window as any).Reveal;
    reveal.slide(slideIndex, 0, Number.MAX_SAFE_INTEGER);
  }, index);
  await page.waitForFunction(
    () => !document.querySelector(".reveal .slides section.present pre.mermaid:not([data-drawn-theme])"),
  );
  await page.evaluate(() => document.fonts.ready.then(() => new Promise(requestAnimationFrame)));
}

/** Describes everything on the current slide that leaves the slide or is cut off; an empty list means the slide fits. */
export async function findOverflow(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    // Sub-pixel rounding of text boxes is not overflow.
    const tolerance = 1;
    const slide = (window as any).Reveal.getCurrentSlide() as HTMLElement;
    const frame = slide.getBoundingClientRect();
    const problems: string[] = [];
    const describe = (element: Element) => {
      const text = (element.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
      return `<${element.tagName.toLowerCase()}${element.className ? ` class="${element.getAttribute("class")}"` : ""}> "${text}"`;
    };

    if (frame.left < -tolerance || frame.top < -tolerance || frame.right > innerWidth + tolerance || frame.bottom > innerHeight + tolerance) {
      problems.push(`slide is outside the viewport (${Math.round(frame.width)}x${Math.round(frame.height)})`);
    }
    // Text that runs past its own box (a long line of code) moves no element, so it only shows up in the slide's scroll size.
    if (slide.scrollWidth > slide.clientWidth + tolerance || slide.scrollHeight > slide.clientHeight + tolerance) {
      problems.push(`content is ${slide.scrollWidth}x${slide.scrollHeight} on a ${slide.clientWidth}x${slide.clientHeight} slide`);
    }
    for (const element of slide.querySelectorAll<HTMLElement>("*")) {
      if (element.closest("aside.notes")) continue;
      // Shapes inside a drawing are positioned by the drawing; only the drawing's own box is checked.
      if (element.ownerSVGElement) continue;
      const box = element.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) continue;
      const outside =
        box.left < frame.left - tolerance ||
        box.top < frame.top - tolerance ||
        box.right > frame.right + tolerance ||
        box.bottom > frame.bottom + tolerance;
      if (outside) problems.push(`leaves the slide: ${describe(element)}`);
      const style = getComputedStyle(element);
      const clips = style.overflowX !== "visible" || style.overflowY !== "visible";
      if (clips && (element.scrollWidth > element.clientWidth + tolerance || element.scrollHeight > element.clientHeight + tolerance)) {
        problems.push(`content is cut off: ${describe(element)}`);
      }
    }
    return problems;
  });
}
