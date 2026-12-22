// Starts a new deck from a template: `bun run new <template> <folder>`.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

const DEFAULT_REPOSITORY_ROOT = resolve(import.meta.dir, "..");
const ENGINE_RUNTIME_FILES = ["deck.css", "deck.js", "theme.js"];
// Templates sit two folders below the repository root, so this is how they reach the shared engine and libraries.
const SHARED_REFERENCE = /(href|src)="\.\.\/\.\.\/(engine|vendor)\//g;

export type NewDeck = {
  directory: string;
  /** True when the deck carries its own copy of the engine and libraries, false when it links to this repository's. */
  selfContained: boolean;
};

export function listTemplates(repositoryRoot = DEFAULT_REPOSITORY_ROOT): string[] {
  const templates = join(repositoryRoot, "templates");
  return readdirSync(templates)
    .filter((name) => existsSync(join(templates, name, "index.html")))
    .sort();
}

function isInside(directory: string, parent: string): boolean {
  const path = relative(parent, directory);
  return path !== "" && !path.startsWith("..") && !isAbsolute(path);
}

export function createDeck(template: string, folder: string, repositoryRoot = DEFAULT_REPOSITORY_ROOT): NewDeck {
  const templates = listTemplates(repositoryRoot);
  if (!templates.includes(template)) {
    throw new Error(`Unknown template "${template}". Choose one of: ${templates.join(", ")}.`);
  }
  const directory = resolve(folder);
  if (existsSync(directory)) {
    // Copying over an existing deck would silently replace someone's slides.
    if (!statSync(directory).isDirectory()) throw new Error(`${directory} exists and is not a folder.`);
    if (readdirSync(directory).length > 0) throw new Error(`${directory} is not empty. Choose a new folder.`);
  }
  if (isInside(directory, join(repositoryRoot, "templates")) || isInside(directory, join(repositoryRoot, "engine")) || isInside(directory, join(repositoryRoot, "vendor"))) {
    throw new Error(`${directory} is inside the templates, engine or vendor folder. Use another folder, for example decks/<name>.`);
  }

  mkdirSync(directory, { recursive: true });
  cpSync(join(repositoryRoot, "templates", template), directory, { recursive: true });

  const indexPath = join(directory, "index.html");
  const html = readFileSync(indexPath, "utf8");
  const selfContained = !isInside(directory, repositoryRoot);
  let prefix: string;
  if (selfContained) {
    // A relative link from an unrelated folder breaks as soon as either folder moves, so the deck takes its own copy.
    prefix = "";
    mkdirSync(join(directory, "engine"));
    for (const file of ENGINE_RUNTIME_FILES) cpSync(join(repositoryRoot, "engine", file), join(directory, "engine", file));
    const libraries = new Set(Array.from(html.matchAll(/(?:href|src)="\.\.\/\.\.\/vendor\/([^/"]+)\//g), (match) => match[1]));
    for (const library of libraries) {
      // The whole library folder is copied so that its license file travels with it.
      cpSync(join(repositoryRoot, "vendor", library), join(directory, "vendor", library), { recursive: true });
    }
  } else {
    prefix = relative(directory, repositoryRoot).split(sep).join("/") + "/";
  }
  writeFileSync(indexPath, html.replace(SHARED_REFERENCE, `$1="${prefix}$2/`));
  return { directory, selfContained };
}

if (import.meta.main) {
  const [template, folder] = process.argv.slice(2);
  if (!template || !folder) {
    console.error(`Usage: bun run new <template> <folder>\nTemplates: ${listTemplates().join(", ")}\nExample: bun run new technical-talk decks/my-talk`);
    process.exit(1);
  }
  try {
    const deck = createDeck(template, folder);
    console.log(`Created ${deck.directory}`);
    console.log(deck.selfContained ? "It carries its own copy of the engine, so the folder can be moved or shared as it is." : "It uses the engine and libraries of this repository.");
    console.log(`Open ${join(deck.directory, "index.html")} in a browser and edit the <section> elements.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
