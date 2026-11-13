import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createResolvers, documentPagePath, findContextRoot, imageDataUri, pageSizeWarning, visualsDirOf } from "../core/assets.mts";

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

test("images become data URIs and a missing image fails with its path", async () => {
  const root = await workspace();
  await touch(join(root, "shot.png"), PNG_PIXEL);
  assert.equal(imageDataUri(join(root, "shot.png")), `data:image/png;base64,${PNG_PIXEL.toString("base64")}`);
  assert.throws(() => imageDataUri(join(root, "gone.png")), new RegExp(`Image not found: ${join(root, "gone.png").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  assert.throws(() => imageDataUri(join(root, "notes.txt")), /is not one of/);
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
  await touch(join(root, "Learning", "plan.md"), "# A plan\n");
  const sourcePath = join(root, "Learning", "lessons", "one.md");
  const { documentLink } = createResolvers(sourcePath, join(root, ".context", "visuals", "app-intents", "one.html"));
  assert.equal(documentLink("../reference/sheet.md"), "sheet.html");
  assert.equal(documentLink("../reference/sheet.md#traps"), "sheet.html#traps");
  assert.equal(documentLink("../notes/idea.md"), "../note/idea.html");
  assert.equal(documentLink("../plan.md"), "../plan.html");
  assert.throws(() => documentLink("../missing.md"), new RegExp(`Linked document not found: ${join(root, "Learning", "missing.md").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
});

test("the build warns when a page is over 1.5 MB", () => {
  assert.equal(pageSizeWarning("x".repeat(1_000_000)), null);
  assert.match(pageSizeWarning("x".repeat(2 * 1024 * 1024)) ?? "", /2\.0 MB, over the 1\.5 MB limit/);
});
