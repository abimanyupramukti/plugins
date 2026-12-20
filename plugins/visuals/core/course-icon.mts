import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { type DocumentHeader, documentHeaderOrNull } from "./document.mts";
import { runTool, type ToolRunner } from "./thumbnails.mts";

export const ICON_CELLS = 24;
export const ICON_IMAGE_NAMES = ["icon.png", "icon.jpg", "icon.jpeg", "icon.webp", "icon.gif", "icon.heic"] as const;
export const DRAWN_GRID_SIZE = { min: 12, max: 48 } as const;
export const CELL_COLOURS: Record<string, string> = {
  "#": "var(--ink)",
  o: "var(--ochre)",
  r: "var(--rust)",
  g: "var(--green)",
  b: "var(--blue)",
  p: "var(--plum)",
  s: "var(--grey)",
};

const ICON_GRID_FIELD = "icon";
const EMPTY_CELL = ".";

const VIEWBOX = 16;
const DRAWING_AREA = 14;
const OPAQUE_ALPHA = 128;
const BACKGROUND_LIGHTNESS = 0.85;
const GREY_SATURATION = 0.15;
const GREY_LINE_LIGHTNESS = 0.5;
const GRID_LINE_DARKEST = 0.2;
const GRID_SCAN_STEP = 4;
const GRID_LINE_SHARE = 0.5;
const MIN_GRID_LINES = 8;
const MIN_CELL_PIXELS = 4;
const GRID_GAP_TOLERANCE = 0.1;
const EVEN_GRID_SHARE = 0.8;
const CROP_MARGIN = 0.05;
const MAX_FAINT_GRID_CELLS = 24;

export class IconError extends Error {}

type Cells = (string | null)[][];

export async function readCourseIcon(sourcePath: string, root: string, run: ToolRunner = runTool): Promise<string | null> {
  const courseMap = await nearestCourseMap(sourcePath, root);
  if (!courseMap) {
    return null;
  }
  const image = ICON_IMAGE_NAMES.map((name) => join(courseMap.directory, name)).find((path) => existsSync(path));
  if (image) {
    return pixelIconSvg(cellsFromImage(image, run));
  }
  const drawn = courseMap.header.meta[ICON_GRID_FIELD];
  if (drawn === undefined || drawn === "") {
    return null;
  }
  try {
    return pixelIconSvg(cellsFromRows(drawn));
  } catch (error) {
    if (error instanceof IconError) {
      throw new IconError(`${courseMap.file} icon: ${error.message}. See references/documents/icon.md`);
    }
    throw error;
  }
}

interface CourseMap {
  directory: string;
  file: string;
  header: DocumentHeader;
}

async function nearestCourseMap(sourcePath: string, root: string): Promise<CourseMap | null> {
  for (const directory of foldersUpTo(dirname(sourcePath), root)) {
    const courseMap = await courseMapIn(directory);
    if (courseMap) {
      return courseMap;
    }
  }
  return null;
}

async function courseMapIn(directory: string): Promise<CourseMap | null> {
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (entry.isFile() && entry.name.endsWith(".md")) {
      const file = join(directory, entry.name);
      const header = documentHeaderOrNull(await readFile(file, "utf8"));
      if (header?.kind === "index") {
        return { directory, file, header };
      }
    }
  }
  return null;
}

function foldersUpTo(start: string, root: string): string[] {
  const folders: string[] = [];
  let directory = start;
  while (isInside(directory, root)) {
    folders.push(directory);
    if (directory === root || dirname(directory) === directory) {
      break;
    }
    directory = dirname(directory);
  }
  return folders;
}

function isInside(directory: string, root: string): boolean {
  const fromRoot = relative(root, directory);
  return fromRoot !== ".." && !fromRoot.startsWith(`..${sep}`) && !isAbsolute(fromRoot);
}

export function cellsFromRows(rows: string | string[]): Cells {
  const lines = (Array.isArray(rows) ? rows : [rows]).map((row) => row.trim());
  const size = lines.length;
  if (size < DRAWN_GRID_SIZE.min || size > DRAWN_GRID_SIZE.max) {
    throw new IconError(`the grid has ${size} rows; draw ${DRAWN_GRID_SIZE.min} to ${DRAWN_GRID_SIZE.max}`);
  }
  const cells = lines.map((line, index) => {
    if (line.length !== size) {
      throw new IconError(`row ${index + 1} has ${line.length} cells; every row needs ${size}, so the grid is square`);
    }
    return [...line].map((cell) => {
      if (cell === EMPTY_CELL) {
        return null;
      }
      const colour = CELL_COLOURS[cell];
      if (!Object.hasOwn(CELL_COLOURS, cell)) {
        throw new IconError(`row ${index + 1} has "${cell}"; use . for empty and one of ${Object.keys(CELL_COLOURS).join(" ")} for a colour`);
      }
      return colour;
    });
  });
  if (cells.every((row) => row.every((cell) => cell === null))) {
    throw new IconError("the grid has no filled cells");
  }
  return cells;
}

export function cellsFromImage(imagePath: string, run: ToolRunner = runTool): Cells {
  const workDirectory = mkdtempSync(join(tmpdir(), "course-icon-"));
  try {
    const fullSize = join(workDirectory, "full.bmp");
    run("sips", ["-s", "format", "bmp", imagePath, "--out", fullSize]);
    const lattice = pixelGridOf(readBitmap(readFileSync(fullSize)));
    if (lattice) {
      return croppedToShape(lattice);
    }
    const shrunk = join(workDirectory, "shrunk.bmp");
    run("sips", ["-Z", String(ICON_CELLS), "-s", "format", "bmp", imagePath, "--out", shrunk]);
    return croppedToShape(cellsOf(readBitmap(readFileSync(shrunk))));
  } catch (error) {
    throw new IconError(`${imagePath} could not be read as an image (${error instanceof Error ? error.message.trim() : String(error)})`);
  } finally {
    rmSync(workDirectory, { recursive: true, force: true });
  }
}

interface Pixel {
  red: number;
  green: number;
  blue: number;
  alpha: number;
}

interface Bitmap {
  width: number;
  height: number;
  pixelAt: (x: number, y: number) => Pixel;
  colourAt: (x: number, y: number) => string | null;
}

export function readBitmap(bytes: Buffer): Bitmap {
  if (bytes.toString("latin1", 0, 2) !== "BM") {
    throw new Error("not a BMP file");
  }
  const pixelOffset = bytes.readUInt32LE(10);
  const width = bytes.readInt32LE(18);
  const signedHeight = bytes.readInt32LE(22);
  const bitsPerPixel = bytes.readUInt16LE(28);
  if (bitsPerPixel !== 24 && bitsPerPixel !== 32) {
    throw new Error(`${bitsPerPixel}-bit BMP is not supported`);
  }
  const height = Math.abs(signedHeight);
  const bytesPerPixel = bitsPerPixel / 8;
  const rowBytes = Math.ceil((width * bytesPerPixel) / 4) * 4;
  const pixelAt = (x: number, y: number): Pixel => {
    const row = signedHeight < 0 ? y : height - 1 - y;
    const at = pixelOffset + row * rowBytes + x * bytesPerPixel;
    return { blue: bytes[at], green: bytes[at + 1], red: bytes[at + 2], alpha: bytesPerPixel === 4 ? bytes[at + 3] : 255 };
  };
  const colourAt = (x: number, y: number) => {
    const pixel = pixelAt(x, y);
    return isFilled(pixel) ? hex(pixel) : null;
  };
  return { width, height, pixelAt, colourAt };
}

function tone({ red, green, blue }: Pixel): { lightness: number; saturation: number } {
  const max = Math.max(red, green, blue) / 255;
  const min = Math.min(red, green, blue) / 255;
  const lightness = (max + min) / 2;
  const saturation = max === min ? 0 : (max - min) / (1 - Math.abs(2 * lightness - 1));
  return { lightness, saturation };
}

function isFilled(pixel: Pixel): boolean {
  if (pixel.alpha < OPAQUE_ALPHA) {
    return false;
  }
  const { lightness, saturation } = tone(pixel);
  const isBackground = lightness > BACKGROUND_LIGHTNESS;
  const isGreyGridLine = saturation < GREY_SATURATION && lightness > GREY_LINE_LIGHTNESS;
  return !isBackground && !isGreyGridLine;
}

function isGridLinePixel(pixel: Pixel): boolean {
  const { lightness, saturation } = tone(pixel);
  return pixel.alpha >= OPAQUE_ALPHA && saturation < GREY_SATURATION && lightness > GRID_LINE_DARKEST && lightness < BACKGROUND_LIGHTNESS;
}

function hex({ red, green, blue }: Pixel): string {
  return `#${[red, green, blue].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function cellsOf(bitmap: Bitmap): Cells {
  return Array.from({ length: bitmap.height }, (_, y) => Array.from({ length: bitmap.width }, (_, x) => bitmap.colourAt(x, y)));
}

function pixelGridOf(bitmap: Bitmap): Cells | null {
  const columns = gridLinesAlong(bitmap.width, bitmap.height, (line, along) => bitmap.pixelAt(line, along));
  const rows = gridLinesAlong(bitmap.height, bitmap.width, (line, along) => bitmap.pixelAt(along, line));
  if (columns.length < MIN_GRID_LINES || rows.length < MIN_GRID_LINES) {
    return null;
  }
  const gaps = [...gapsBetween(columns), ...gapsBetween(rows)];
  const cell = median(gaps);
  const isEvenGrid = gaps.filter((gap) => Math.abs(gap - cell) <= cell * GRID_GAP_TOLERANCE).length >= gaps.length * EVEN_GRID_SHARE;
  if (!isEvenGrid || cell < MIN_CELL_PIXELS) {
    return null;
  }
  const firstColumn = columns[0] % cell;
  const firstRow = rows[0] % cell;
  const across = Math.floor((bitmap.width - firstColumn) / cell);
  const down = Math.floor((bitmap.height - firstRow) / cell);
  return Array.from({ length: down }, (_, y) =>
    Array.from({ length: across }, (_, x) => bitmap.colourAt(Math.floor(firstColumn + (x + 0.5) * cell), Math.floor(firstRow + (y + 0.5) * cell))),
  );
}

function gridLinesAlong(lineCount: number, length: number, pixelAt: (line: number, along: number) => Pixel): number[] {
  const scores = Array.from({ length: lineCount }, (_, line) => {
    let hits = 0;
    for (let along = 0; along < length; along += GRID_SCAN_STEP) {
      hits += isGridLinePixel(pixelAt(line, along)) ? 1 : 0;
    }
    return hits;
  });
  const threshold = Math.max(...scores) * GRID_LINE_SHARE;
  if (threshold === 0) {
    return [];
  }
  const groups: number[][] = [];
  scores.forEach((score, line) => {
    if (score <= threshold) {
      return;
    }
    const last = groups.at(-1);
    if (last && line - (last.at(-1) ?? line) <= 2) {
      last.push(line);
    } else {
      groups.push([line]);
    }
  });
  return groups.map((group) => group.reduce((total, line) => total + line, 0) / group.length);
}

function gapsBetween(lines: number[]): number[] {
  return lines.slice(1).map((line, index) => line - lines[index]);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function croppedToShape(cells: Cells): Cells {
  const filled = cells.flatMap((row, y) => row.flatMap((cell, x) => (cell === null ? [] : [{ x, y }])));
  if (filled.length === 0) {
    throw new Error("every pixel is transparent, white or light grey");
  }
  const left = Math.min(...filled.map((point) => point.x));
  const right = Math.max(...filled.map((point) => point.x));
  const top = Math.min(...filled.map((point) => point.y));
  const bottom = Math.max(...filled.map((point) => point.y));
  const shapeSide = Math.max(right - left, bottom - top) + 1;
  const side = shapeSide + 2 * Math.max(1, Math.round(shapeSide * CROP_MARGIN));
  const startX = left - Math.floor((side - (right - left + 1)) / 2);
  const startY = top - Math.floor((side - (bottom - top + 1)) / 2);
  return Array.from({ length: side }, (_, y) => Array.from({ length: side }, (_, x) => cells[startY + y]?.[startX + x] ?? null));
}

export function pixelIconSvg(cells: Cells): string {
  const count = cells.length;
  const cell = DRAWING_AREA / count;
  const origin = (VIEWBOX - DRAWING_AREA) / 2;
  const at = (index: number) => round(origin + index * cell);
  const gridLines = count > MAX_FAINT_GRID_CELLS ? "" : Array.from({ length: count - 1 }, (_, index) => {
    const line = at(index + 1);
    return `M${line} ${origin}V${origin + DRAWING_AREA}M${origin} ${line}H${origin + DRAWING_AREA}`;
  }).join("");
  const runs = cells.flatMap((row, y) => colourRuns(row).map((run) =>
    `<rect x="${at(run.start)}" y="${at(y)}" width="${round(run.length * cell)}" height="${round(cell)}" fill="${run.colour}"/>`,
  ));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX} ${VIEWBOX}" shape-rendering="crispEdges" aria-hidden="true">` +
    (gridLines ? `<path d="${gridLines}" fill="none" stroke="currentColor" stroke-width=".06" opacity=".25"/>` : "") +
    runs.join("") +
    `<rect x="${origin - 0.25}" y="${origin - 0.25}" width="${DRAWING_AREA + 0.5}" height="${DRAWING_AREA + 0.5}" rx="1" fill="none" stroke="currentColor" stroke-width=".5" opacity=".6"/>` +
    "</svg>"
  );
}

function colourRuns(row: (string | null)[]): { start: number; length: number; colour: string }[] {
  const runs: { start: number; length: number; colour: string }[] = [];
  row.forEach((colour, index) => {
    const previous = runs.at(-1);
    if (colour === null) {
      return;
    }
    if (previous && previous.colour === colour && previous.start + previous.length === index) {
      previous.length += 1;
    } else {
      runs.push({ start: index, length: 1, colour });
    }
  });
  return runs;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
