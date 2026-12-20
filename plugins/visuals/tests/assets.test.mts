import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createResolvers, documentPagePath, findContextRoot, inlinedSizeWarning, visualsDirOf } from "../core/assets.mts";
import { type ToolRunner, makeThumbnail, parseImageInfo, runTool } from "../core/thumbnails.mts";

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "documents");
const MACOS_ONLY = { skip: process.platform !== "darwin" && "needs sips and qlmanage" };

const PNG_PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64");

async function workspace(): Promise<string> {
  return realpath(await mkdtemp(join(tmpdir(), "assets-")));
}

async function touch(path: string, content: string | Buffer = ""): Promise<void> {
  await mkdir(join(path, ".."), { recursive: true });
  await writeFile(path, content);
}

test("pages go to the nearest .context above the source", async () => {
  const root = await workspace();
  await mkdir(join(root, ".context"), { recursive: true });
  await mkdir(join(root, "packages", "app", ".context"), { recursive: true });
  await touch(join(root, "docs", "deep", "a.md"));
  await touch(join(root, "packages", "app", "notes", "b.md"));
  assert.equal(findContextRoot(join(root, "docs", "deep", "a.md")), root);
  assert.equal(findContextRoot(join(root, "packages", "app", "notes", "b.md")), join(root, "packages", "app"));
  assert.equal(findContextRoot(join(root, ".context", "plans", "p.md")), root);
  assert.equal(visualsDirOf(root), join(root, ".context", "visuals"));
});

test("with no .context above, the nearest vault or repo root is used", async () => {
  const vault = await workspace();
  await mkdir(join(vault, ".obsidian"), { recursive: true });
  await touch(join(vault, "Learning", "course", "lessons", "a.md"));
  assert.equal(findContextRoot(join(vault, "Learning", "course", "lessons", "a.md")), vault);

  const repo = await workspace();
  await mkdir(join(repo, ".git"), { recursive: true });
  await touch(join(repo, "docs", "a.md"));
  assert.equal(findContextRoot(join(repo, "docs", "a.md")), repo);
});

test("a vault keeps its pages in a visible Visuals folder, even with a .context", async () => {
  const vault = await workspace();
  await mkdir(join(vault, ".obsidian"), { recursive: true });
  await mkdir(join(vault, ".context"), { recursive: true });
  await touch(join(vault, "Learning", "a.md"));
  const root = findContextRoot(join(vault, "Learning", "a.md"));
  assert.equal(root, vault);
  assert.equal(visualsDirOf(root), join(vault, "Visuals"));
});

test("a source with no .context, vault or repo above it has nowhere to go", async () => {
  const bare = await workspace();
  await touch(join(bare, "a.md"));
  assert.throws(() => findContextRoot(join(bare, "a.md")), /nowhere to write the page/);
});

test("document pages sit under the course or kind, plans stay at the top", () => {
  const visuals = "/r/.context/visuals";
  assert.equal(documentPagePath(visuals, "/r/Learning/App Intents/lessons/0001-Intents.md", { kind: "lesson", course: "App Intents" }), "/r/.context/visuals/app-intents/0001-intents.html");
  assert.equal(documentPagePath(visuals, "/r/notes/Why Pele.md", { kind: "note", course: null }), "/r/.context/visuals/note/why-pele.html");
  assert.equal(documentPagePath(visuals, "/r/.context/plans/2026-11-13-x.md", null), "/r/.context/visuals/2026-11-13-x.html");
});

const MISSING_TOOLS: ToolRunner = (command) => {
  throw Object.assign(new Error(`spawn ${command} ENOENT`), { code: "ENOENT" });
};

function pageIn(root: string): { source: string; page: string } {
  return { source: join(root, "a.md"), page: join(root, ".context", "visuals", "note", "a.html") };
}

function imageSizeOf(dataUri: string): { width: number; height: number } {
  const file = join(tmpdir(), `thumbnail-size-${process.pid}.${dataUri.startsWith("data:image/png") ? "png" : "jpg"}`);
  writeFileSync(file, Buffer.from(dataUri.split(",")[1] ?? "", "base64"));
  const { width, height } = parseImageInfo(runTool("sips", ["-g", "pixelWidth", "-g", "pixelHeight", "-g", "hasAlpha", file]));
  return { width, height };
}

test("a missing image fails with its path and an unknown type is refused", async () => {
  const root = await workspace();
  const { source, page } = pageIn(root);
  const { image } = createResolvers(source, page, { run: MISSING_TOOLS });
  assert.throws(() => image("gone.png"), new RegExp(`Image not found: ${join(root, "gone.png").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  assert.throws(() => image("notes.txt"), /is not one of/);
});

test("every original is copied once under <page>.assets, named by its content hash, and the path is relative to the page", async () => {
  const root = await workspace();
  await touch(join(root, "shot.png"), PNG_PIXEL);
  await touch(join(root, "again.png"), PNG_PIXEL);
  const { source, page } = pageIn(root);
  const first = createResolvers(source, page, { run: MISSING_TOOLS }).image("shot.png");
  assert.match(first.original, /^a\.assets\/[0-9a-f]{16}\.png$/);
  assert.deepEqual(await readFile(join(dirname(page), first.original)), PNG_PIXEL);
  const rebuilt = createResolvers(source, page, { run: MISSING_TOOLS });
  assert.equal(rebuilt.image("shot.png").original, first.original);
  assert.equal(rebuilt.image("again.png").original, first.original);
  assert.deepEqual(await readdir(join(dirname(page), "a.assets")), [first.original.split("/")[1]]);
});

test("an image's thumbnail is a JPEG with a longest edge of at most 640px", MACOS_ONLY, async () => {
  const root = await workspace();
  await touch(join(root, "small.png"), await readFile(join(FIXTURES, "capture-rc.png")));
  execFileSync("sips", ["-z", "1000", "1600", join(root, "small.png"), "--out", join(root, "wide.png")], { stdio: "ignore" });
  const { source, page } = pageIn(root);
  const { image } = createResolvers(source, page);
  const wide = image("wide.png");
  assert.equal(wide.type, "image");
  assert.ok(wide.thumb?.startsWith("data:image/jpeg;base64,"));
  assert.deepEqual(imageSizeOf(wide.thumb ?? ""), { width: 640, height: 400 });
  const small = image("small.png");
  assert.deepEqual(imageSizeOf(small.thumb ?? ""), { width: 160, height: 100 });
});

test("a GIF's thumbnail is a still of its first frame, and its original stays the GIF", MACOS_ONLY, async () => {
  const root = await workspace();
  await touch(join(root, "demo.gif"), await readFile(join(FIXTURES, "capture-demo.gif")));
  const { source, page } = pageIn(root);
  const gif = createResolvers(source, page).image("demo.gif");
  assert.equal(gif.type, "gif");
  assert.ok(gif.thumb?.startsWith("data:image/jpeg;base64,"));
  assert.deepEqual(imageSizeOf(gif.thumb ?? ""), { width: 320, height: 200 });
  assert.match(gif.original, /\.gif$/);
});

test("a video's thumbnail is a poster frame, and its original stays the video", MACOS_ONLY, async () => {
  const root = await workspace();
  await touch(join(root, "demo.mp4"), await readFile(join(FIXTURES, "capture-demo.mp4")));
  const { source, page } = pageIn(root);
  const video = createResolvers(source, page).image("demo.mp4");
  assert.equal(video.type, "video");
  assert.ok(video.thumb?.startsWith("data:image/jpeg;base64,"));
  assert.deepEqual(imageSizeOf(video.thumb ?? ""), { width: 480, height: 270 });
  assert.match(video.original, /\.mp4$/);
});

test("without the tools an image inlines its original and a video gets no poster, each with one warning", async () => {
  const root = await workspace();
  await touch(join(root, "shot.png"), PNG_PIXEL);
  await touch(join(root, "demo.mp4"), "not really a video");
  const { source, page } = pageIn(root);
  const report = { warnings: [] as string[], inlinedBytes: 0 };
  const { image } = createResolvers(source, page, { run: MISSING_TOOLS, report });
  assert.equal(image("shot.png").thumb, `data:image/png;base64,${PNG_PIXEL.toString("base64")}`);
  assert.equal(image("demo.mp4").thumb, null);
  assert.equal(report.warnings.length, 2);
  assert.match(report.warnings[0] ?? "", /No thumbnail for .*shot\.png.*ENOENT.*inlined the original/);
  assert.match(report.warnings[1] ?? "", /No poster for .*demo\.mp4.*ENOENT.*plain play tile/);
  assert.equal(report.inlinedBytes, `data:image/png;base64,${PNG_PIXEL.toString("base64")}`.length);
});

test("sips shrinks only what is over 640px and keeps alpha as PNG", async () => {
  const root = await workspace();
  await touch(join(root, "shot.png"), PNG_PIXEL);
  const lastSipsCall = (info: string): string[] => {
    const calls: string[][] = [];
    makeThumbnail(join(root, "shot.png"), "image", (_command, args) => {
      calls.push(args);
      if (args.includes("--out")) {
        writeFileSync(args[args.indexOf("--out") + 1] ?? "", "x");
      }
      return info;
    });
    return calls.at(-1) ?? [];
  };
  const info = (width: number, height: number, alpha: "yes" | "no") => `pixelWidth: ${width}\npixelHeight: ${height}\nhasAlpha: ${alpha}`;
  assert.deepEqual(lastSipsCall(info(1600, 900, "no")).slice(0, 5), ["-Z", "640", "-s", "format", "jpeg"]);
  assert.deepEqual(lastSipsCall(info(600, 900, "no")).slice(0, 2), ["-Z", "640"]);
  assert.deepEqual(lastSipsCall(info(300, 200, "no")).slice(0, 3), ["-s", "format", "jpeg"]);
  assert.deepEqual(lastSipsCall(info(300, 200, "yes")).slice(0, 3), ["-s", "format", "png"]);
  assert.deepEqual(parseImageInfo("  pixelWidth: 160\n  pixelHeight: 100\n  hasAlpha: yes"), { width: 160, height: 100, alpha: true });
  assert.throws(() => parseImageInfo("no size here"), /no image size/);
});

test("remote images are refused because pages work offline", async () => {
  const root = await workspace();
  const { image } = createResolvers(join(root, "a.md"), join(root, ".context", "visuals", "note", "a.html"));
  assert.throws(() => image("https://example.com/a.png"), /remote; pages work offline/);
});

test("links to other documents point at their built page inside visuals", async () => {
  const root = await workspace();
  await mkdir(join(root, ".context"), { recursive: true });
  const header = (kind: string, course = "") => `---\nkind: ${kind}\nid: x\ntitle: X\n${course ? `course: ${course}\n` : ""}---\n`;
  await touch(join(root, "Learning", "lessons", "one.md"), header("lesson", "App Intents"));
  await touch(join(root, "Learning", "reference", "sheet.md"), header("reference", "App Intents"));
  await touch(join(root, "Learning", "notes", "idea.md"), header("note"));
  await touch(join(root, ".context", "plans", "plan.md"), "# A plan\n");
  const sourcePath = join(root, "Learning", "lessons", "one.md");
  const { documentLink } = createResolvers(sourcePath, join(root, ".context", "visuals", "app-intents", "one.html"));
  assert.equal(documentLink("../reference/sheet.md"), "sheet.html");
  assert.equal(documentLink("../reference/sheet.md#traps"), "sheet.html#traps");
  assert.equal(documentLink("../notes/idea.md"), "../note/idea.html");
  assert.equal(documentLink("../../.context/plans/plan.md"), "../plan.html");
  assert.throws(() => documentLink("../missing.md"), new RegExp(`Linked document not found: ${join(root, "Learning", "missing.md").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
});

test("a link may encode spaces as %20, and a linked note with a kind the build does not know links like a plain note", async () => {
  const root = await workspace();
  await mkdir(join(root, ".context"), { recursive: true });
  await touch(join(root, "Learning", "lessons", "one.md"), "---\nkind: lesson\nid: x\ntitle: X\ncourse: App Intents\n---\n");
  await touch(join(root, "Learning", "reference", "Values and Memory.md"), "---\nkind: reference\nid: y\ntitle: Y\ncourse: App Intents\n---\n");
  await touch(join(root, "Learning", "Progress.md"), "---\nkind: checklist\n---\n\n- [ ] 0001\n");
  const { documentLink } = createResolvers(join(root, "Learning", "lessons", "one.md"), join(root, ".context", "visuals", "app-intents", "one.html"));
  assert.equal(documentLink("../reference/Values%20and%20Memory.md"), "values-and-memory.html");
  assert.equal(documentLink("../reference/Values and Memory.md#traps"), "values-and-memory.html#traps");
  assert.equal(documentLink("../Progress.md"), "../Progress.html");
  assert.throws(() => documentLink("../100%.md"), /Linked document not found/);
});

test("the build warns when the inlined thumbnails total over 1.5 MB", () => {
  assert.equal(inlinedSizeWarning(1_000_000), null);
  assert.match(inlinedSizeWarning(2 * 1024 * 1024) ?? "", /2\.0 MB of thumbnails, over the 1\.5 MB limit/);
});

test("a heading fragment becomes the id its section has on the built page", async () => {
  const root = await workspace();
  await mkdir(join(root, ".context"), { recursive: true });
  await touch(join(root, "Learning", "other.md"), "---\nkind: note\nid: n\ntitle: N\n---\n");
  const { documentLink } = createResolvers(join(root, "Learning", "one.md"), join(root, ".context", "visuals", "note", "one.html"));
  assert.equal(documentLink("other.md#Some%20Heading"), "other.html#some-heading");
  assert.equal(documentLink("other.md#some-heading"), "other.html#some-heading");
  assert.equal(documentLink("other.md#The%20%60weak%60%20rule%20(again)%20%7C%20a%20label"), "other.html#the-weak-rule-again");
  assert.equal(documentLink("other.md#%E6%A6%82%E8%A6%81"), "other.html#%E6%A6%82%E8%A6%81");
});

test("a link to a note with no kind has no page, unless it is a plan or its page is already built", async () => {
  const root = await workspace();
  await touch(join(root, ".context", "visuals", "rendered.html"), "");
  await touch(join(root, "Learning", "plain.md"), "# Plain\n");
  await touch(join(root, "Learning", "rendered.md"), "# Rendered by hand\n");
  const { documentLink } = createResolvers(join(root, "Learning", "one.md"), join(root, ".context", "visuals", "note", "one.html"));
  assert.equal(documentLink("plain.md"), null);
  assert.equal(documentLink("plain.md#Plain"), null);
  assert.equal(documentLink("rendered.md"), "../rendered.html");
});
