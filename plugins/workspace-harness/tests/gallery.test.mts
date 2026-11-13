import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDocument } from "../core/document.mts";
import { loadTemplateScripts } from "./load-template-scripts.mts";

interface LightboxState {
  open: boolean;
  index: number;
}

interface CompareState {
  mode: string;
  position: number;
  side: number;
}

interface Image {
  src: string;
  caption: string;
}

const gallery = await loadTemplateScripts<{
  stepIndex(index: number, delta: number, length: number): number;
  openLightbox(index: number): LightboxState;
  lightboxAfterStep(state: LightboxState, delta: number, length: number): LightboxState;
  lightboxAfterKey(state: LightboxState, key: string, length: number): LightboxState;
  createCompareState(): CompareState;
  clampPosition(value: unknown): number;
  setComparePosition(state: CompareState, value: unknown): CompareState;
  setCompareMode(state: CompareState, mode: string): CompareState;
  toggleCompareSide(state: CompareState): CompareState;
  renderLightbox(images: Image[], state: LightboxState, compareState: CompareState | null): string;
  renderGallery(block: { images: Image[] }, group: string): string;
  renderDiffImages(block: { images: Image[] }, group: string): string;
}>(["core.js", "gallery.js"], [
  "stepIndex", "openLightbox", "lightboxAfterStep", "lightboxAfterKey", "createCompareState", "clampPosition", "setComparePosition",
  "setCompareMode", "toggleCompareSide", "renderLightbox", "renderGallery", "renderDiffImages",
]);

const IMAGES: Image[] = [
  { src: "data:a", caption: "rc" },
  { src: "data:b", caption: "tip" },
  { src: "data:c", caption: "<third>" },
];

test("stepping wraps around both ends", () => {
  assert.equal(gallery.stepIndex(0, 1, 3), 1);
  assert.equal(gallery.stepIndex(2, 1, 3), 0);
  assert.equal(gallery.stepIndex(0, -1, 3), 2);
  assert.equal(gallery.stepIndex(1, -4, 3), 0);
  assert.equal(gallery.stepIndex(0, 1, 0), 0);
});

test("the arrow keys step and wrap, Escape closes, other keys do nothing", () => {
  const open = gallery.openLightbox(2);
  assert.deepEqual(gallery.lightboxAfterKey(open, "ArrowRight", 3), { open: true, index: 0 });
  assert.deepEqual(gallery.lightboxAfterKey(gallery.openLightbox(0), "ArrowLeft", 3), { open: true, index: 2 });
  assert.deepEqual(gallery.lightboxAfterKey(open, "Escape", 3), { open: false, index: 2 });
  assert.equal(gallery.lightboxAfterKey(open, "a", 3), open);
  const closed = { open: false, index: 1 };
  assert.equal(gallery.lightboxAfterKey(closed, "ArrowRight", 3), closed);
  assert.deepEqual(gallery.lightboxAfterStep(open, 1, 3), { open: true, index: 0 });
});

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

test("the lightbox shows the caption and position, and steps only when there is more than one image", () => {
  const html = gallery.renderLightbox(IMAGES, { open: true, index: 1 }, null);
  assert.ok(html.includes('<span class="caption">tip</span>'));
  assert.ok(html.includes('<span class="label">2 / 3</span>'));
  assert.ok(html.includes('data-action="prev"') && html.includes('data-action="next"'));
  assert.ok(!gallery.renderLightbox([IMAGES[0] as Image], { open: true, index: 0 }, null).includes('data-action="next"'));
  assert.ok(gallery.renderLightbox(IMAGES, { open: true, index: 2 }, null).includes("&lt;third&gt;"));
});

test("the comparison offers a slider and a toggle for the two captures", () => {
  const pair = [IMAGES[0], IMAGES[1]] as Image[];
  const slider = gallery.renderLightbox(pair, { open: true, index: 0 }, { ...gallery.createCompareState(), position: 30 });
  assert.ok(slider.includes('style="--pos: 30%"'));
  assert.ok(slider.includes('type="range"'));
  assert.ok(slider.includes('data-mode="slider"') && slider.includes('data-mode="toggle"'));
  assert.ok(!slider.includes('data-action="next"'));
  const toggle = gallery.renderLightbox(pair, { open: true, index: 0 }, { mode: "toggle", position: 50, side: 1 });
  assert.ok(toggle.includes('<img src="data:b" alt="tip">'));
  assert.ok(toggle.includes("Show rc"));
  assert.ok(!toggle.includes('type="range"'));
});

test("a gallery and a diff-images block render enlargeable images in one group", () => {
  const html = gallery.renderGallery({ images: IMAGES }, "g1");
  assert.equal((html.match(/data-zoom="g1"/g) ?? []).length, 3);
  assert.ok(html.includes('data-gallery="g1"'));
  const diff = gallery.renderDiffImages({ images: [IMAGES[0], IMAGES[1]] as Image[] }, "g2");
  assert.ok(diff.includes('data-compare-open="g2"'));
  assert.equal((diff.match(/data-zoom="g2"/g) ?? []).length, 2);
});

test("diff-images takes exactly two images", () => {
  const header = "---\nkind: evidence\nid: e\ntitle: E\n---\n\n## Shots\n\n";
  const build = (images: string[]) => parseDocument(`${header}\`\`\`diff-images\n${images.join("\n")}\n\`\`\`\n`);
  assert.equal(build(["![rc](a.png)", "![tip](b.png)"])?.bands[0]?.cells[0]?.blocks[0]?.type, "diff-images");
  assert.throws(() => build(["![rc](a.png)"]), /exactly two images, found 1/);
  assert.throws(() => build(["![a](a.png)", "![b](b.png)", "![c](c.png)"]), /exactly two images, found 3/);
});
