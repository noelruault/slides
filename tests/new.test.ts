import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createDeck, listTemplates } from "../scripts/new.ts";

const REPOSITORY_ROOT = resolve(import.meta.dir, "..");
let outside: string;
let inside: string;

beforeAll(() => {
  outside = mkdtempSync(join(tmpdir(), "slide-templates-new-"));
  mkdirSync(join(REPOSITORY_ROOT, "decks"), { recursive: true });
  inside = mkdtempSync(join(REPOSITORY_ROOT, "decks", "test-"));
});

afterAll(() => {
  rmSync(outside, { recursive: true, force: true });
  rmSync(inside, { recursive: true, force: true });
  const decks = join(REPOSITORY_ROOT, "decks");
  if (existsSync(decks) && readdirSync(decks).length === 0) rmSync(decks, { recursive: true });
});

/** Every local file the deck's HTML points at, resolved from the deck folder. */
function localReferences(directory: string): string[] {
  const html = readFileSync(join(directory, "index.html"), "utf8");
  return Array.from(html.matchAll(/(?:href|src)="([^"]+)"/g), (match) => match[1])
    .filter((reference) => !/^[a-z]+:/i.test(reference) && !reference.startsWith("#"))
    .map((reference) => resolve(directory, reference));
}

test("the three templates are offered", () => {
  expect(listTemplates()).toEqual(["project-update", "teaching-session", "technical-talk"]);
});

for (const template of listTemplates()) {
  test(`${template}: a deck outside the repository is self-contained`, () => {
    const deck = createDeck(template, join(outside, template));
    expect(deck.selfContained).toBe(true);
    const references = localReferences(deck.directory);
    expect(references.length).toBeGreaterThan(5);
    for (const reference of references) {
      expect(reference.startsWith(deck.directory)).toBe(true);
      expect(existsSync(reference)).toBe(true);
    }
    expect(existsSync(join(deck.directory, "theme.css"))).toBe(true);
    expect(existsSync(join(deck.directory, "vendor", "reveal.js", "LICENSE"))).toBe(true);
    const usesMermaid = readFileSync(join(deck.directory, "index.html"), "utf8").includes("mermaid.min.js");
    expect(existsSync(join(deck.directory, "vendor", "mermaid", "LICENSE"))).toBe(usesMermaid);
  });

  test(`${template}: a deck inside the repository links to the shared engine`, () => {
    const deck = createDeck(template, join(inside, "nested", template));
    expect(deck.selfContained).toBe(false);
    expect(existsSync(join(deck.directory, "engine"))).toBe(false);
    const references = localReferences(deck.directory);
    expect(references).toContain(join(REPOSITORY_ROOT, "engine", "deck.js"));
    for (const reference of references) expect(existsSync(reference)).toBe(true);
  });
}

test("an unknown template is refused and names the choices", () => {
  expect(() => createDeck("keynote", join(outside, "unknown"))).toThrow(/Unknown template "keynote".*technical-talk/);
  expect(existsSync(join(outside, "unknown"))).toBe(false);
});

test("a folder that already has files is left untouched", () => {
  const target = join(outside, "taken");
  mkdirSync(target);
  writeFileSync(join(target, "index.html"), "mine");
  expect(() => createDeck("technical-talk", target)).toThrow(/not empty/);
  expect(readFileSync(join(target, "index.html"), "utf8")).toBe("mine");
});

test("an existing empty folder is accepted", () => {
  const target = join(outside, "empty");
  mkdirSync(target);
  expect(existsSync(join(createDeck("project-update", target).directory, "index.html"))).toBe(true);
});

test("a file in place of the folder is refused", () => {
  const target = join(outside, "file");
  writeFileSync(target, "");
  expect(() => createDeck("technical-talk", target)).toThrow(/not a folder/);
});

test("the engine's own folders are refused as a target", () => {
  expect(() => createDeck("technical-talk", join(REPOSITORY_ROOT, "templates", "mine"))).toThrow(/templates, engine or vendor/);
  expect(existsSync(join(REPOSITORY_ROOT, "templates", "mine"))).toBe(false);
  expect(dirname(inside)).toBe(join(REPOSITORY_ROOT, "decks"));
});
