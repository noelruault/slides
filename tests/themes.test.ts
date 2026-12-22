// Checks every theme, light and dark, for WCAG AA text contrast (4.5:1) on each pair of colors the layouts actually put together.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const REPOSITORY_ROOT = resolve(import.meta.dir, "..");
const MINIMUM_CONTRAST = 4.5;

// [text, background]
const PAIRS: [string, string][] = [
  ["ink", "paper"],
  ["ink", "surface"],
  ["ink", "accent-soft"],
  ["muted", "paper"],
  ["muted", "surface"],
  ["accent", "paper"],
  ["accent", "surface"],
  ["accent-ink", "accent"],
  ["good", "paper"],
  ["good", "surface"],
  ["bad", "paper"],
  ["bad", "surface"],
  ["code-ink", "code-paper"],
  ["code-keyword", "code-paper"],
  ["code-string", "code-paper"],
  ["code-comment", "code-paper"],
  ["code-number", "code-paper"],
];

type Variables = Record<string, string>;
/** `dark` is the light theme with the dark block's values laid over it, which is what the browser computes. */
type ThemeFile = { light: Variables; dark: Variables; darkOverrides: Variables };

function variablesIn(block: string): Variables {
  const variables: Variables = {};
  for (const match of block.matchAll(/--deck-([a-z-]+):\s*([^;]+);/g)) variables[match[1]] = match[2].trim();
  return variables;
}

export function readTheme(css: string): ThemeFile {
  const light = css.match(/:root\s*\{([^}]*)\}/);
  const dark = css.match(/:root\[data-theme="dark"\]\s*\{([^}]*)\}/);
  if (!light) throw new Error("no :root block");
  const lightVariables = variablesIn(light[1]);
  const darkOverrides = variablesIn(dark?.[1] ?? "");
  return { light: lightVariables, dark: { ...lightVariables, ...darkOverrides }, darkOverrides };
}

function luminance(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`"${hex}" is not a six-digit hex color`);
  const [red, green, blue] = [0, 2, 4].map((offset) => {
    const channel = parseInt(match[1].slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrast(first: string, second: string): number {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

test("the contrast formula matches the WCAG reference values", () => {
  expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
  expect(contrast("#ffffff", "#ffffff")).toBe(1);
  // #767676 on white is the well-known lightest grey that passes AA.
  expect(contrast("#767676", "#ffffff")).toBeGreaterThanOrEqual(4.5);
  expect(contrast("#777777", "#ffffff")).toBeLessThan(4.5);
  expect(() => contrast("red", "#ffffff")).toThrow(/not a six-digit hex/);
});

// The engine's own fallback theme is what the gallery page and a deck without a theme.css use.
const fallbackTheme = readTheme(readFileSync(join(REPOSITORY_ROOT, "engine", "deck.input.css"), "utf8"));
const fallback = fallbackTheme.light;
const themes: [string, ThemeFile][] = [
  ["engine fallback", fallbackTheme],
  ...readdirSync(join(REPOSITORY_ROOT, "templates"))
    .sort()
    .map((name): [string, ThemeFile] => [name, readTheme(readFileSync(join(REPOSITORY_ROOT, "templates", name, "theme.css"), "utf8"))]),
];

test("a dark block only overrides what it names", () => {
  const theme = readTheme(':root { --deck-ink: #000000; --deck-paper: #ffffff; }\n:root[data-theme="dark"] { --deck-paper: #111111; }');
  expect(theme.light).toEqual({ ink: "#000000", paper: "#ffffff" });
  expect(theme.dark).toEqual({ ink: "#000000", paper: "#111111" });
  expect(theme.darkOverrides).toEqual({ paper: "#111111" });
  expect(() => readTheme("body { color: red; }")).toThrow(/no :root block/);
});

for (const [name, theme] of themes) {
  test(`${name}: the theme sets every variable the engine knows`, () => {
    expect(Object.keys(theme.light).sort()).toEqual(Object.keys(fallback).sort());
    // A color the engine's dark fallback sets but the theme's dark block leaves out would keep the fallback's value, not the theme's.
    for (const name of Object.keys(fallbackTheme.darkOverrides)) expect(Object.keys(theme.darkOverrides)).toContain(name);
  });

  for (const mode of ["light", "dark"] as const) {
    test(`${name} (${mode}): text contrast is at least ${MINIMUM_CONTRAST}:1`, () => {
      const failures = PAIRS.map(([text, background]) => ({ pair: `${text} on ${background}`, ratio: contrast(theme[mode][text], theme[mode][background]) }))
        .filter(({ ratio }) => ratio < MINIMUM_CONTRAST)
        .map(({ pair, ratio }) => `${pair} is ${ratio.toFixed(2)}:1`);
      expect(failures).toEqual([]);
    });
  }
}
