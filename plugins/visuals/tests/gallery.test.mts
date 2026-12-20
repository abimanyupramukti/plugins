import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDocument } from "../core/document.mts";
import { loadTemplateScripts } from "./load-template-scripts.mts";

interface CompareState {
  mode: string;
  position: number;
  side: number;
}

interface Image {
  thumb: string | null;
  original: string;
  type: string;
  caption: string;
}

const gallery = await loadTemplateScripts<{
  createCompareState(): CompareState;
  clampPosition(value: unknown): number;
  setComparePosition(state: CompareState, value: unknown): CompareState;
  setCompareMode(state: CompareState, mode: string): CompareState;
  setCompareSide(state: CompareState, side: number): CompareState;
  toggleCompareSide(state: CompareState): CompareState;
  compareAfterKey(state: CompareState, key: string): CompareState;
  renderSegmented(label: string, action: string, segments: { value: string; label: string }[], selected: string): string;
  segmentAfterKey(index: number, key: string, length: number): number;
  assetTile(asset: Image, caption: string, standalone: boolean): string;
  renderGallery(block: { images: Image[] }): string;
  renderDiffImages(block: { images: Image[] }): string;
}>(["core.js", "gallery.js"], ["createCompareState", "clampPosition", "setComparePosition", "setCompareMode", "setCompareSide", "toggleCompareSide", "compareAfterKey", "renderSegmented", "segmentAfterKey", "assetTile", "renderGallery", "renderDiffImages"]);

const IMAGES: Image[] = [
  { thumb: "data:a", original: "p.assets/a.png", type: "image", caption: "rc" },
  { thumb: "data:b", original: "p.assets/b.gif", type: "gif", caption: "tip" },
  { thumb: null, original: "p.assets/c.mp4", type: "video", caption: "<third>" },
];

test("the slider position stays between 0 and 100 and the toggle flips sides", () => {
  assert.equal(gallery.clampPosition(-20), 0);
  assert.equal(gallery.clampPosition(140), 100);
  assert.equal(gallery.clampPosition("37"), 37);
  assert.equal(gallery.clampPosition("abc"), 50);
  const state = gallery.createCompareState();
  assert.deepEqual({ ...state }, { mode: "slider", position: 50, side: 0 });
  assert.equal(gallery.setComparePosition(state, 80).position, 80);
  assert.equal(gallery.setCompareMode(state, "toggle").mode, "toggle");
  assert.equal(gallery.setCompareMode(state, "wipe"), state);
  assert.equal(gallery.toggleCompareSide(state).side, 1);
  assert.equal(gallery.toggleCompareSide(gallery.toggleCompareSide(state)).side, 0);
});

test("each image can be selected, Space flips only in toggle mode, and switching keeps the slider position", () => {
  const toggle = gallery.setCompareMode(gallery.setComparePosition(gallery.createCompareState(), 80), "toggle");
  assert.equal(gallery.setCompareSide(toggle, 1).side, 1);
  assert.equal(gallery.setCompareSide(gallery.setCompareSide(toggle, 1), 0).side, 0);
  assert.equal(gallery.setCompareSide(toggle, 2), toggle);
  const flipped = gallery.compareAfterKey(toggle, " ");
  assert.equal(flipped.side, 1);
  assert.equal(gallery.compareAfterKey(flipped, " ").side, 0);
  assert.equal(gallery.compareAfterKey(toggle, "Enter"), toggle);
  const slider = gallery.createCompareState();
  assert.equal(gallery.compareAfterKey(slider, " "), slider);
  assert.equal(flipped.position, 80);
  assert.equal(gallery.setCompareMode(flipped, "slider").position, 80);
  assert.equal(gallery.setCompareMode(flipped, "slider").side, 1);
});

test("a segmented control is one radio group whose active segment is checked and the only tab stop", () => {
  const html = gallery.renderSegmented("Mode", "mode", [{ value: "slider", label: "Slider" }, { value: "toggle", label: "<Toggle>" }], "toggle");
  assert.ok(html.startsWith('<div class="segmented" role="radiogroup" aria-label="Mode">'));
  assert.ok(html.includes('<button type="button" class="btn" role="radio" aria-checked="false" tabindex="-1" data-action="mode" data-value="slider">Slider</button>'));
  assert.ok(html.includes('<button type="button" class="btn" role="radio" aria-checked="true" tabindex="0" data-action="mode" data-value="toggle">&lt;Toggle&gt;</button>'));
  assert.equal(html.match(/aria-checked="true"/g)?.length, 1);
});

test("the arrow keys move between segments and stop at the ends, and other keys stay put", () => {
  assert.equal(gallery.segmentAfterKey(0, "ArrowRight", 3), 1);
  assert.equal(gallery.segmentAfterKey(2, "ArrowRight", 3), 2);
  assert.equal(gallery.segmentAfterKey(1, "ArrowLeft", 3), 0);
  assert.equal(gallery.segmentAfterKey(0, "ArrowLeft", 3), 0);
  assert.equal(gallery.segmentAfterKey(1, "Enter", 3), 1);
});

test("a tile carries the thumbnail and what the viewer needs, and nothing loads the original", () => {
  const gif = gallery.assetTile(IMAGES[1] as Image, "tip", true);
  assert.equal(gif, '<button type="button" class="zoom" data-asset data-type="gif" data-original="p.assets/b.gif" data-caption="tip" aria-label="Open tip"><img src="data:b" alt="tip"></button>');
  assert.ok(!gif.includes('src="p.assets'));
});

test("a video with no poster becomes a plain play tile, and the caption is escaped", () => {
  const tile = gallery.assetTile(IMAGES[2] as Image, "<third>", true);
  assert.ok(tile.includes('class="zoom plain"') && tile.includes('data-type="video"') && tile.includes("&lt;third&gt;"));
  assert.ok(!tile.includes("<img"));
});

test("a gallery renders one standalone tile per asset, and a diff-images block is one compare asset", () => {
  const html = gallery.renderGallery({ images: IMAGES });
  assert.equal((html.match(/data-asset /g) ?? []).length, 3);
  const pair = [IMAGES[0], IMAGES[1]] as Image[];
  const diff = gallery.renderDiffImages({ images: pair as [Image, Image] } as { images: Image[] });
  assert.ok(diff.startsWith('<div class="diff-block l-stack" data-asset data-type="compare" style="--gap: var(--s3)">'));
  assert.equal((diff.match(/data-original=/g) ?? []).length, 2);
  assert.equal((diff.match(/data-asset/g) ?? []).length, 1);
  assert.ok(diff.includes("Compare rc and tip"));
});

test("diff-images takes exactly two images", () => {
  const header = "---\nkind: evidence\nid: e\ntitle: E\n---\n\n## Shots\n\n";
  const build = (images: string[]) => parseDocument(`${header}\`\`\`diff-images\n${images.join("\n")}\n\`\`\`\n`);
  assert.equal(build(["![rc](a.png)", "![tip](b.png)"])?.bands[0]?.cells[0]?.blocks[0]?.type, "diff-images");
  assert.throws(() => build(["![rc](a.png)"]), /exactly two images, found 1/);
  assert.throws(() => build(["![a](a.png)", "![b](b.png)", "![c](c.png)"]), /exactly two images, found 3/);
});
