import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { type DocumentKind, documentHeaderOrNull, type ImageAsset, lacksKind, type Resolvers } from "./document.mts";
import { decodedUrlPart, sectionAnchor } from "./markdown.mts";
import { ASSET_TYPES, type ToolRunner, assetTypeOf, inlineOriginal, makeThumbnail, runTool } from "./thumbnails.mts";

export const INLINED_LIMIT_BYTES = 1.5 * 1024 * 1024;

const CONTEXT_DIR = ".context";
const VAULT_MARKER = ".obsidian";
const VAULT_VISUALS_DIR = "Visuals";
const ROOT_MARKERS = [VAULT_MARKER, ".git"];

export interface PageIdentity {
  kind: DocumentKind;
  course: string | null;
}

export function findContextRoot(sourcePath: string): string {
  const directories = ancestors(resolve(sourcePath));
  const withContext = directories.find((directory) => isDirectory(join(directory, CONTEXT_DIR)));
  const root = withContext ?? directories.find((directory) => ROOT_MARKERS.some((marker) => existsSync(join(directory, marker))));
  if (!root) {
    throw new Error(`No ${CONTEXT_DIR}/, ${ROOT_MARKERS.join("/ or ")}/ above ${sourcePath}, so there is nowhere to write the page`);
  }
  return root;
}

export function visualsDirOf(root: string): string {
  return isDirectory(join(root, VAULT_MARKER)) ? join(root, VAULT_VISUALS_DIR) : join(root, CONTEXT_DIR, "visuals");
}

export function documentPagePath(visualsDir: string, sourcePath: string, identity: PageIdentity | null): string {
  if (!identity) {
    return join(visualsDir, `${basename(sourcePath, extname(sourcePath))}.html`);
  }
  return join(visualsDir, slugify(identity.course ?? identity.kind), `${slugify(basename(sourcePath, extname(sourcePath)))}.html`);
}

export interface AssetReport {
  warnings: string[];
  inlinedBytes: number;
}

export interface ResolverOptions {
  run?: ToolRunner;
  report?: AssetReport;
}

export function createResolvers(sourcePath: string, pagePath: string, options: ResolverOptions = {}): Resolvers {
  const sourceDirectory = dirname(sourcePath);
  const run = options.run ?? runTool;
  const report = options.report ?? { warnings: [], inlinedBytes: 0 };
  const prepared = new Map<string, ImageAsset>();
  return {
    image(source) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(source)) {
        throw new Error(`Image ${source} is remote; pages work offline, so use a file next to the document`);
      }
      const file = resolve(sourceDirectory, source);
      const type = assetTypeOf(file);
      if (!type) {
        throw new Error(`Image ${file} is not one of ${Object.keys(ASSET_TYPES).join(", ")}`);
      }
      if (!existsSync(file)) {
        throw new Error(`Image not found: ${file}`);
      }
      const asset: ImageAsset = prepared.get(file) ?? {
        original: copyOriginal(file, pagePath),
        thumb: thumbnailOrFallback(file, type, run, report),
        type,
      };
      prepared.set(file, asset);
      return asset;
    },
    documentLink(href) {
      const [file = "", fragment] = href.split("#");
      const target = resolve(sourceDirectory, decodedUrlPart(file));
      if (!existsSync(target)) {
        throw new Error(`Linked document not found: ${target}`);
      }
      const text = readFileSync(target, "utf8");
      const targetPage = documentPagePath(visualsDirOf(findContextRoot(target)), target, documentHeaderOrNull(text));
      if (lacksKind(text) && !isPlanFile(target) && !existsSync(targetPage)) {
        return null;
      }
      return `${relative(dirname(pagePath), targetPage)}${fragment === undefined ? "" : sectionAnchor(fragment)}`;
    },
    scene(source) {
      const file = resolve(sourceDirectory, source);
      if (extname(file) !== ".js" || !existsSync(file)) {
        throw new Error(`Scene not found: ${file}; a scene is a .js file next to the document`);
      }
      return readFileSync(file, "utf8");
    },
  };
}

function isPlanFile(path: string): boolean {
  const folder = dirname(path);
  return basename(folder) === "plans" && basename(dirname(folder)) === CONTEXT_DIR;
}

export function assetsDirOf(pagePath: string): string {
  return join(dirname(pagePath), `${basename(pagePath, extname(pagePath))}.assets`);
}

export function copyOriginal(file: string, pagePath: string): string {
  const hash = createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 16);
  const target = join(assetsDirOf(pagePath), `${hash}${extname(file).toLowerCase()}`);
  if (!existsSync(target)) {
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(file, target);
  }
  return relative(dirname(pagePath), target);
}

export function inlinedSizeWarning(bytes: number): string | null {
  if (bytes <= INLINED_LIMIT_BYTES) {
    return null;
  }
  return `The page inlines ${(bytes / 1024 / 1024).toFixed(1)} MB of thumbnails, over the ${(INLINED_LIMIT_BYTES / 1024 / 1024).toFixed(1)} MB limit. Use fewer or smaller images.`;
}

function thumbnailOrFallback(file: string, type: ImageAsset["type"], run: ToolRunner, report: AssetReport): string | null {
  try {
    const thumb = makeThumbnail(file, type, run);
    report.inlinedBytes += thumb.length;
    return thumb;
  } catch (error) {
    const reason = (error instanceof Error ? error.message : String(error)).split("\n")[0];
    if (type === "video") {
      report.warnings.push(`No poster for ${file} (${reason}); the video shows a plain play tile`);
      return null;
    }
    const thumb = inlineOriginal(file);
    report.inlinedBytes += thumb.length;
    report.warnings.push(`No thumbnail for ${file} (${reason}); inlined the original`);
    return thumb;
  }
}

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function ancestors(path: string): string[] {
  const directories: string[] = [];
  for (let directory = dirname(path); ; directory = dirname(directory)) {
    directories.push(directory);
    if (dirname(directory) === directory) {
      return directories;
    }
  }
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}
