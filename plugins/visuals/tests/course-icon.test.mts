import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { cellsFromImage, cellsFromRows, ICON_CELLS, IconError, pixelIconSvg, readBitmap } from "../core/course-icon.mts";
import { writeDocumentPage } from "../core/document-page.mts";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(HERE, "fixtures", "documents");
const HAS_SIPS = process.platform === "darwin";
const ICON_GUIDE = join(HERE, "..", "references", "documents", "icon.md");
const SQUARE = ["............", ...Array.from({ length: 10 }, () => ".oooooorrrr."), "............"];

type Pixel = [number, number, number, number];

const WHITE: Pixel = [255, 255, 255, 255];
const GRID_GREY: Pixel = [170, 170, 170, 255];
const ORANGE: Pixel = [255, 102, 0, 255];
const CLEAR: Pixel = [255, 102, 0, 0];

function bitmap(width: number, height: number, pixelAt: (x: number, y: number) => Pixel): Buffer {
  const header = Buffer.alloc(54);
  header.write("BM", 0, "latin1");
  header.writeUInt32LE(54 + width * height * 4, 2);
  header.writeUInt32LE(54, 10);
  header.writeUInt32LE(40, 14);
  header.writeInt32LE(width, 18);
  header.writeInt32LE(-height, 22);
  header.writeUInt16LE(1, 26);
  header.writeUInt16LE(32, 28);
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [red, green, blue, alpha] = pixelAt(x, y);
      pixels.set([blue, green, red, alpha], (y * width + x) * 4);
    }
  }
  return Buffer.concat([header, pixels]);
}

async function course(): Promise<string> {
  const root = await realpath(await mkdtemp(join(tmpdir(), "course-icon-")));
  await mkdir(join(root, ".context"), { recursive: true });
  await cp(FIXTURES, join(root, "course"), { recursive: true });
  return root;
}

async function iconOf(root: string, relativePath: string): Promise<string | null> {
  const { path } = await writeDocumentPage(join(root, relativePath));
  const html = await readFile(path, "utf8");
  const json = /<script type="application\/json" id="doc-data">([\s\S]*?)<\/script>/.exec(html)?.[1];
  assert.ok(json);
  return (JSON.parse(json) as { icon: string | null }).icon;
}

async function addGrid(root: string, rows: string[]): Promise<void> {
  const indexPath = join(root, "course", "index.md");
  const text = await readFile(indexPath, "utf8");
  await writeFile(indexPath, text.replace(/^kind: index$/m, `kind: index\nicon:\n${rows.map((row) => `  - "${row}"`).join("\n")}`));
}

async function savePng(root: string, name: string, width: number, height: number, pixelAt: (x: number, y: number) => Pixel): Promise<string> {
  const source = join(root, `${name}.bmp`);
  const target = join(root, "course", "icon.png");
  await writeFile(source, bitmap(width, height, pixelAt));
  execFileSync("sips", ["-s", "format", "png", source, "--out", target], { stdio: "ignore" });
  return target;
}

test("the example grid in icon.md builds", async () => {
  const guide = await readFile(ICON_GUIDE, "utf8");
  const rows = [...guide.matchAll(/^ {2}- "([^"]+)"$/gm)].map((match) => match[1]);
  assert.equal(rows.length, 12);
  assert.doesNotThrow(() => pixelIconSvg(cellsFromRows(rows)));
});

test("a drawn grid maps each character to a page colour and refuses a grid it cannot draw", () => {
  const cells = cellsFromRows(SQUARE);
  assert.equal(cells[1][1], "var(--ochre)");
  assert.equal(cells[1][7], "var(--rust)");
  assert.equal(cells[0][0], null);
  assert.equal(cellsFromRows(Array(48).fill("#".repeat(48))).length, 48);
  const refused = (rows: string[], reason: RegExp) =>
    assert.throws(() => cellsFromRows(rows), (error: unknown) => error instanceof IconError && reason.test(error.message));
  refused(SQUARE.slice(0, 11), /11 rows; draw 12 to 48/);
  refused(Array(49).fill("#".repeat(49)), /49 rows/);
  refused([...SQUARE.slice(0, 11), "....."], /row 12 has 5 cells/);
  refused([...SQUARE.slice(0, 11), "...x........"], /row 12 has "x"/);
  refused([...SQUARE.slice(0, 11), "...constructor"], /row 12 has 14 cells/);
  refused(Array(12).fill("............"), /no filled cells/);
});

test("pages of a course show the grid drawn in its course map", async () => {
  const root = await course();
  await addGrid(root, SQUARE);
  const expected = pixelIconSvg(cellsFromRows(SQUARE));
  assert.equal(await iconOf(root, "course/index.md"), expected);
  assert.equal(await iconOf(root, "course/lesson-0001.md"), expected);
  assert.equal(await iconOf(root, "course/note-research.md"), null);
});

test("notes beside the course map with kinds the build does not know are skipped by the icon lookup and the course map", async () => {
  const root = await course();
  await addGrid(root, SQUARE);
  await writeFile(join(root, "course", "Progress.md"), "---\nkind: checklist\n---\n\n- [ ] 0001\n");
  await writeFile(join(root, "course", "Field Notes.md"), "---\nkind: log\n---\n\nA note.\n");
  assert.equal(await iconOf(root, "course/lesson-0001.md"), pixelIconSvg(cellsFromRows(SQUARE)));
  assert.equal(await iconOf(root, "course/index.md"), pixelIconSvg(cellsFromRows(SQUARE)));
});

test("a bad grid stops the build and names the course map and the guide", async () => {
  const root = await course();
  await addGrid(root, SQUARE.slice(0, 11));
  await assert.rejects(writeDocumentPage(join(root, "course", "lesson-0001.md")), (error: Error) =>
    error.message.includes(join(root, "course", "index.md")) && error.message.includes("11 rows") && error.message.includes("icon.md"),
  );
});

test("a bitmap keeps coloured cells and drops transparent, white and grey-grid pixels", () => {
  const colours = [WHITE, GRID_GREY, ORANGE, CLEAR];
  const read = readBitmap(bitmap(4, 1, (x) => colours[x]));
  assert.deepEqual([0, 1, 2, 3].map((x) => read.colourAt(x, 0)), [null, null, "#ff6600", null]);
});

test("the icon svg merges runs of one colour and draws the box and grid", () => {
  const orange = "#ff6600";
  const svg = pixelIconSvg([[null, orange, orange], [orange, null, "#000000"], [null, null, null]]);
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"'));
  assert.ok(svg.includes('<rect x="5.667" y="1" width="9.333" height="4.667" fill="#ff6600"/>'));
  assert.ok(svg.includes('<rect x="10.333" y="5.667" width="4.667" height="4.667" fill="#000000"/>'));
  assert.ok(svg.includes('stroke-width=".06"'));
  assert.ok(svg.includes('stroke-width=".5" opacity=".6"'));
});

test("a course without an image keeps the plain box, and an image outside the course map's folder is ignored", async () => {
  const root = await course();
  assert.equal(await iconOf(root, "course/lesson-0001.md"), null);
  await writeFile(join(root, "icon.png"), "not used");
  assert.equal(await iconOf(root, "course/lesson-0001.md"), null);
});

test("pixel art drawn on a grid is read cell by cell and cropped to its shape", { skip: !HAS_SIPS && "needs sips" }, async () => {
  const root = await course();
  const cell = 8;
  const isBlock = (x: number, y: number) => x >= 3 * cell && x < 7 * cell && y >= 4 * cell && y < 6 * cell;
  const image = await savePng(root, "gridded", 10 * cell, 10 * cell, (x, y) => (x % cell === 0 || y % cell === 0 ? GRID_GREY : isBlock(x, y) ? ORANGE : WHITE));
  const cells = cellsFromImage(image);
  assert.equal(cells.length, 6);
  assert.deepEqual(cells[2], [null, "#ff6600", "#ff6600", "#ff6600", "#ff6600", null]);
  assert.ok(cells[0].every((value) => value === null));
});

test("a picture without a grid is shrunk to 24 cells, wins over a drawn grid and shows on every page of its course", { skip: !HAS_SIPS && "needs sips" }, async () => {
  const root = await course();
  await addGrid(root, SQUARE);
  const image = await savePng(root, "plain", 48, 48, (x, y) => (x >= 12 && x < 36 && y >= 12 && y < 36 ? ORANGE : WHITE));
  const cells = cellsFromImage(image);
  assert.ok(cells.length >= 14 && cells.length <= ICON_CELLS, String(cells.length));
  const middle = Math.floor(cells.length / 2);
  assert.equal(cells[middle][middle], "#ff6600");
  assert.equal(cells[0][0], null);
  const expected = pixelIconSvg(cells);
  assert.equal(await iconOf(root, "course/index.md"), expected);
  assert.equal(await iconOf(root, "course/lesson-0001.md"), expected);
  assert.equal(await iconOf(root, "course/note-research.md"), null);
  await mkdir(join(root, "course", "lessons"));
  await cp(join(root, "course", "lesson-0002.md"), join(root, "course", "lessons", "lesson-0002.md"));
  assert.equal(await iconOf(root, "course/lessons/lesson-0002.md"), expected);
});

test("an image that cannot be read stops the build with its path", { skip: !HAS_SIPS && "needs sips" }, async () => {
  const root = await course();
  await writeFile(join(root, "course", "icon.png"), "not an image");
  await assert.rejects(writeDocumentPage(join(root, "course", "lesson-0001.md")), (error: Error) =>
    error.message.includes(join(root, "course", "icon.png")) && error.message.includes("could not be read as an image"),
  );
});
