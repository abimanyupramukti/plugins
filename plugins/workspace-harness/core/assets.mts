import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { type DocumentKind, type Resolvers, readDocumentHeader } from "./document.mts";

export const PAGE_SIZE_LIMIT_BYTES = 1.5 * 1024 * 1024;

const CONTEXT_DIR = ".context";
const ROOT_MARKERS = [".obsidian", ".git"];
const IMAGE_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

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
  return join(root, CONTEXT_DIR, "visuals");
}

export function documentPagePath(visualsDir: string, sourcePath: string, identity: PageIdentity | null): string {
  if (!identity) {
    return join(visualsDir, `${basename(sourcePath, extname(sourcePath))}.html`);
  }
  return join(visualsDir, slugify(identity.course ?? identity.kind), `${slugify(basename(sourcePath, extname(sourcePath)))}.html`);
}

export function imageDataUri(path: string): string {
  const type = IMAGE_TYPES[extname(path).toLowerCase()];
  if (!type) {
    throw new Error(`Image ${path} is not one of ${Object.keys(IMAGE_TYPES).join(", ")}`);
  }
  if (!existsSync(path)) {
    throw new Error(`Image not found: ${path}`);
  }
  return `data:${type};base64,${readFileSync(path).toString("base64")}`;
}

export function createResolvers(sourcePath: string, pagePath: string): Resolvers {
  const sourceDirectory = dirname(sourcePath);
  return {
    image(source) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(source)) {
        throw new Error(`Image ${source} is remote; pages work offline, so use a file next to the document`);
      }
      return imageDataUri(resolve(sourceDirectory, source));
    },
    documentLink(href) {
      const [file = "", fragment] = href.split("#");
      const target = resolve(sourceDirectory, file);
      if (!existsSync(target)) {
        throw new Error(`Linked document not found: ${target}`);
      }
      const header = readDocumentHeader(readFileSync(target, "utf8"));
      const targetPage = documentPagePath(visualsDirOf(findContextRoot(target)), target, header);
      return `${relative(dirname(pagePath), targetPage)}${fragment === undefined ? "" : `#${fragment}`}`;
    },
  };
}

export function pageSizeWarning(html: string): string | null {
  const bytes = Buffer.byteLength(html);
  if (bytes <= PAGE_SIZE_LIMIT_BYTES) {
    return null;
  }
  return `The page is ${(bytes / 1024 / 1024).toFixed(1)} MB, over the ${(PAGE_SIZE_LIMIT_BYTES / 1024 / 1024).toFixed(1)} MB limit. Shrink or crop its images.`;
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
