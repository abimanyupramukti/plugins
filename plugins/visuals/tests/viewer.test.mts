import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTemplateScripts } from "./load-template-scripts.mts";

interface Point {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

interface View {
  zoom: number;
  x: number;
  y: number;
}

interface PointerPair {
  a: Point;
  b: Point;
}

interface ViewerState {
  open: boolean;
  index: number;
}

interface Asset {
  type: string;
  caption: string;
  original?: string;
  thumb?: string | null;
  size?: Size;
  items?: { type: string; caption: string; original: string; thumb: string; size: Size }[];
}

const viewer = await loadTemplateScripts<{
  clampZoom(zoom: number): number;
  fitScale(content: Size, stage: Size): number;
  fitView(content: Size, stage: Size): View;
  zoomAt(view: View, factor: number, point: Point): View;
  panBy(view: View, dx: number, dy: number): View;
  compareContent(items: { size: Size }[]): Size;
  contentOf(asset: Asset): Size;
  assetWithSize(asset: Asset, index: number, size: Size): Asset;
  wheelFactor(deltaY: number, pinching: boolean): number;
  pinchView(view: View, before: PointerPair, after: PointerPair): View;
  viewAfterKey(view: View, key: string, content: Size, stage: Size): View;
  stepIndex(index: number, delta: number, length: number): number;
  openViewer(index: number): ViewerState;
  viewerAfterStep(state: ViewerState, delta: number, length: number): ViewerState;
  viewerAfterKey(state: ViewerState, key: string, length: number): ViewerState;
  viewerModeOf(asset: { type: string }): string;
  originalsOf(asset: Asset): string[];
  initialLoads(asset: Asset): string[];
  loadsAfter(loads: string[], index: number, event: string): string[];
  overallLoad(loads: string[]): string;
  sourcesOf(asset: Asset, loads: string[]): (string | null)[];
  missingPathsOf(asset: Asset, loads: string[]): string[];
  viewerCounter(index: number, total: number): string;
  readAssets(root: { querySelectorAll(selector: string): unknown[] }): Asset[];
  renderViewer(asset: Asset, index: number, total: number, sources: (string | null)[], compareState: unknown): string;
  renderViewerNotice(paths: string[]): string;
}>(["core.js", "gallery.js", "viewer.js"], [
  "clampZoom", "fitScale", "fitView", "zoomAt", "panBy", "compareContent", "contentOf", "assetWithSize", "wheelFactor", "pinchView", "viewAfterKey", "stepIndex", "openViewer", "viewerAfterStep", "viewerAfterKey",
  "viewerModeOf", "originalsOf", "initialLoads", "loadsAfter", "overallLoad", "sourcesOf", "missingPathsOf", "viewerCounter", "readAssets", "renderViewer", "renderViewerNotice",
]);

const CONTENT: Size = { width: 400, height: 200 };
const STAGE: Size = { width: 1000, height: 800 };

const screenPoint = (view: View, fit: number, content: Point): Point => ({ x: view.x + content.x * fit * view.zoom, y: view.y + content.y * fit * view.zoom });

test("zoom is clamped between a quarter and eight times", () => {
  assert.equal(viewer.clampZoom(0.01), 0.25);
  assert.equal(viewer.clampZoom(100), 8);
  assert.equal(viewer.clampZoom(2), 2);
});

test("the fit scale is the tighter of the two axes, and may enlarge a small diagram", () => {
  assert.equal(viewer.fitScale(CONTENT, STAGE), 2.5);
  assert.equal(viewer.fitScale({ width: 2000, height: 100 }, STAGE), 0.5);
});

test("fit centres the diagram at zoom 1", () => {
  assert.deepEqual(viewer.fitView(CONTENT, STAGE), { zoom: 1, x: 0, y: 150 });
  assert.deepEqual(viewer.fitView({ width: 500, height: 800 }, STAGE), { zoom: 1, x: 250, y: 0 });
});

test("zooming at a point keeps the content under that point still", () => {
  const fit = viewer.fitScale(CONTENT, STAGE);
  const start = viewer.fitView(CONTENT, STAGE);
  const pointer = { x: 300, y: 400 };
  const contentUnderPointer = { x: (pointer.x - start.x) / fit, y: (pointer.y - start.y) / fit };
  const zoomed = viewer.zoomAt(start, 2, pointer);
  assert.equal(zoomed.zoom, 2);
  assert.deepEqual(screenPoint(zoomed, fit, contentUnderPointer), pointer);
});

test("zooming past either limit stops at the limit and does not drift", () => {
  const start = viewer.fitView(CONTENT, STAGE);
  const most = viewer.zoomAt(start, 1000, { x: 10, y: 10 });
  assert.equal(most.zoom, 8);
  assert.deepEqual(viewer.zoomAt(most, 3, { x: 500, y: 500 }), most);
  const least = viewer.zoomAt(start, 0.0001, { x: 10, y: 10 });
  assert.equal(least.zoom, 0.25);
  assert.deepEqual(viewer.zoomAt(least, 0.5, { x: 500, y: 500 }), least);
});

test("panning moves the view and leaves the zoom", () => {
  assert.deepEqual(viewer.panBy({ zoom: 2, x: 10, y: 20 }, 5, -30), { zoom: 2, x: 15, y: -10 });
});

test("the wheel zooms in when scrolled up, out when scrolled down, and faster when pinching", () => {
  assert.ok(viewer.wheelFactor(-100, false) > 1);
  assert.ok(viewer.wheelFactor(100, false) < 1);
  assert.equal(viewer.wheelFactor(0, false), 1);
  assert.ok(viewer.wheelFactor(-10, true) > viewer.wheelFactor(-10, false));
});

test("a pinch scales by the change in finger distance around the old midpoint and follows the midpoint", () => {
  const start = viewer.fitView(CONTENT, STAGE);
  const before = { a: { x: 400, y: 400 }, b: { x: 600, y: 400 } };
  const spread = { a: { x: 300, y: 400 }, b: { x: 700, y: 400 } };
  const zoomed = viewer.pinchView(start, before, spread);
  assert.equal(zoomed.zoom, 2);
  assert.deepEqual(zoomed, viewer.zoomAt(start, 2, { x: 500, y: 400 }));
  const dragged = viewer.pinchView(start, before, { a: { x: 450, y: 450 }, b: { x: 650, y: 450 } });
  assert.deepEqual(dragged, viewer.panBy(start, 50, 50));
  const touching = { a: { x: 5, y: 5 }, b: { x: 5, y: 5 } };
  assert.equal(viewer.pinchView(start, touching, before).zoom, 1);
});

test("plus and minus zoom around the centre, zero fits again, other keys change nothing", () => {
  const start = viewer.fitView(CONTENT, STAGE);
  assert.deepEqual(viewer.viewAfterKey(start, "+", CONTENT, STAGE), viewer.zoomAt(start, 1.25, { x: 500, y: 400 }));
  assert.deepEqual(viewer.viewAfterKey(start, "=", CONTENT, STAGE), viewer.viewAfterKey(start, "+", CONTENT, STAGE));
  assert.deepEqual(viewer.viewAfterKey(start, "-", CONTENT, STAGE), viewer.zoomAt(start, 0.8, { x: 500, y: 400 }));
  const moved = viewer.panBy(viewer.zoomAt(start, 3, { x: 0, y: 0 }), 40, 40);
  assert.deepEqual(viewer.viewAfterKey(moved, "0", CONTENT, STAGE), start);
  assert.equal(viewer.viewAfterKey(moved, "a", CONTENT, STAGE), moved);
});

const IMAGE: Asset = { type: "image", caption: "Tip", original: "p.assets/a.png", thumb: "data:thumb-a" };
const GIF: Asset = { type: "gif", caption: "Wrap", original: "p.assets/b.gif", thumb: "data:thumb-b" };
const VIDEO: Asset = { type: "video", caption: "Clip <1>", original: "p.assets/c.mp4", thumb: null };
const DIAGRAM: Asset = { type: "diagram", caption: "Diagram" };
const COMPARE: Asset = {
  type: "compare",
  caption: "rc / tip",
  items: [
    { type: "image", caption: "rc", original: "p.assets/d.png", thumb: "data:thumb-d", size: { width: 400, height: 200 } },
    { type: "image", caption: "tip", original: "p.assets/e.png", thumb: "data:thumb-e", size: { width: 300, height: 300 } },
  ],
};

interface FakeElement {
  classList: { contains(name: string): boolean };
  dataset: Record<string, string>;
  querySelector(selector: string): { naturalWidth: number; naturalHeight: number; getAttribute(name: string): string } | null;
  querySelectorAll(selector: string): FakeElement[];
}

const fakeTile = (dataset: Record<string, string>, thumb: string | null): FakeElement => ({
  classList: { contains: () => false },
  dataset,
  querySelector: () => (thumb === null ? null : { naturalWidth: 640, naturalHeight: 400, getAttribute: () => thumb }),
  querySelectorAll: () => [],
});

test("the page's assets are listed in document order, a compare pair counting once and a diagram as one", () => {
  const diagram: FakeElement = { ...fakeTile({}, null), classList: { contains: (name) => name === "diagram" } };
  const pair = [fakeTile({ type: "image", original: "d.png", caption: "rc" }, "data:d"), fakeTile({ type: "image", original: "e.png", caption: "tip" }, "data:e")];
  const compare: FakeElement = { ...fakeTile({ type: "compare" }, null), querySelectorAll: () => pair };
  const assets = viewer.readAssets({
    querySelectorAll: () => [fakeTile({ type: "gif", original: "a.gif", caption: "Wrap" }, "data:a"), diagram, compare, fakeTile({ type: "video", original: "c.mp4", caption: "Clip" }, null)],
  });
  assert.deepEqual(assets.map((asset) => asset.type), ["gif", "diagram", "compare", "video"]);
  assert.deepEqual(assets.map((asset) => asset.caption), ["Wrap", "Diagram", "rc / tip", "Clip"]);
  assert.deepEqual(assets[0], { type: "gif", original: "a.gif", caption: "Wrap", thumb: "data:a", size: { width: 640, height: 400 } });
  assert.equal(assets[3]?.thumb, null);
  assert.deepEqual(viewer.readAssets({ querySelectorAll: () => [] }), []);
});

test("stepping wraps around both ends", () => {
  assert.equal(viewer.stepIndex(0, 1, 3), 1);
  assert.equal(viewer.stepIndex(2, 1, 3), 0);
  assert.equal(viewer.stepIndex(0, -1, 3), 2);
  assert.equal(viewer.stepIndex(1, -4, 3), 0);
  assert.equal(viewer.stepIndex(0, 1, 0), 0);
});

test("the arrow keys step through every asset and wrap, Escape closes, other keys do nothing", () => {
  const open = viewer.openViewer(2);
  assert.deepEqual(viewer.viewerAfterKey(open, "ArrowRight", 3), { open: true, index: 0 });
  assert.deepEqual(viewer.viewerAfterKey(viewer.openViewer(0), "ArrowLeft", 3), { open: true, index: 2 });
  assert.deepEqual(viewer.viewerAfterKey(open, "Escape", 3), { open: false, index: 2 });
  assert.equal(viewer.viewerAfterKey(open, "a", 3), open);
  const closed = { open: false, index: 1 };
  assert.equal(viewer.viewerAfterKey(closed, "ArrowRight", 3), closed);
  const only = viewer.openViewer(0);
  assert.equal(viewer.viewerAfterKey(only, "ArrowRight", 1), only);
});

test("the counter reads '3 of 9' and is left out when there is one asset", () => {
  assert.equal(viewer.viewerCounter(2, 9), "3 of 9");
  assert.equal(viewer.viewerCounter(0, 1), "");
});

test("each type picks its mode: images, GIFs and diagrams zoom, a video plays, a pair compares", () => {
  assert.deepEqual([IMAGE, GIF, DIAGRAM, VIDEO, COMPARE].map(viewer.viewerModeOf), ["zoom", "zoom", "zoom", "video", "compare"]);
});

test("an asset waits for its originals: loading, then loaded or missing, and a settled original stays settled", () => {
  assert.deepEqual(viewer.originalsOf(IMAGE), ["p.assets/a.png"]);
  assert.deepEqual(viewer.originalsOf(COMPARE), ["p.assets/d.png", "p.assets/e.png"]);
  assert.deepEqual(viewer.originalsOf(DIAGRAM), []);
  const loading = viewer.initialLoads(COMPARE);
  assert.deepEqual(loading, ["loading", "loading"]);
  assert.equal(viewer.overallLoad(loading), "loading");
  const half = viewer.loadsAfter(loading, 0, "load");
  assert.deepEqual(half, ["loaded", "loading"]);
  assert.equal(viewer.overallLoad(half), "loading");
  assert.equal(viewer.overallLoad(viewer.loadsAfter(half, 1, "load")), "loaded");
  const broken = viewer.loadsAfter(half, 1, "error");
  assert.equal(viewer.overallLoad(broken), "missing");
  assert.deepEqual(viewer.loadsAfter(broken, 0, "error"), broken);
  assert.equal(viewer.overallLoad([]), "loaded");
});

test("the viewer shows each thumbnail until its original has loaded, and keeps it when the original is missing", () => {
  assert.deepEqual(viewer.sourcesOf(IMAGE, ["loading"]), ["data:thumb-a"]);
  assert.deepEqual(viewer.sourcesOf(IMAGE, ["loaded"]), ["p.assets/a.png"]);
  assert.deepEqual(viewer.sourcesOf(IMAGE, ["missing"]), ["data:thumb-a"]);
  assert.deepEqual(viewer.sourcesOf(COMPARE, ["loaded", "loading"]), ["p.assets/d.png", "data:thumb-e"]);
  assert.deepEqual(viewer.missingPathsOf(COMPARE, ["loaded", "missing"]), ["p.assets/e.png"]);
  assert.deepEqual(viewer.missingPathsOf(IMAGE, ["loading"]), []);
});

test("a missing original shows the message, the expected path and a copy button", () => {
  const notice = viewer.renderViewerNotice(["p.assets/a.png"]);
  assert.ok(notice.includes("Original not found next to this page"));
  assert.ok(notice.includes("<code>p.assets/a.png</code>"));
  assert.ok(notice.includes('data-copy="p.assets/a.png"'));
  assert.equal(viewer.renderViewerNotice([]), "");
});

test("the viewer frame shows caption, counter and steps, zoom controls only where zoom applies", () => {
  const image = viewer.renderViewer(IMAGE, 2, 9, ["data:thumb-a"], null);
  assert.ok(image.includes('<span class="caption text">Tip</span>'));
  assert.ok(image.includes('<span class="label">3 of 9</span>'));
  assert.ok(image.includes('data-action="prev"') && image.includes('data-action="next"') && image.includes('data-action="fit"'));
  assert.ok(image.includes('<img src="data:thumb-a" alt="Tip" draggable="false">'));
  const alone = viewer.renderViewer(IMAGE, 0, 1, ["data:thumb-a"], null);
  assert.ok(!alone.includes('data-action="next"') && !alone.includes("1 of 1"));
  const video = viewer.renderViewer(VIDEO, 0, 3, [null], null);
  assert.ok(video.includes('<video controls autoplay playsinline src="p.assets/c.mp4">'));
  assert.ok(!video.includes('data-action="zoom-in"') && !video.includes("poster="));
  assert.ok(video.includes("Clip &lt;1&gt;"));
  const withPoster = viewer.renderViewer({ ...VIDEO, thumb: "data:poster" }, 0, 3, ["data:poster"], null);
  assert.ok(withPoster.includes('poster="data:poster"'));
  const diagram = viewer.renderViewer(DIAGRAM, 0, 3, [undefined as never], null);
  assert.ok(diagram.includes('class="viewer-canvas"></div>'));
});

test("both compared images fit the stage as one: the larger width and the larger height, top-left aligned", () => {
  const items = [{ size: { width: 400, height: 200 } }, { size: { width: 300, height: 300 } }];
  assert.deepEqual(viewer.compareContent(items), { width: 400, height: 300 });
  assert.deepEqual(viewer.compareContent([items[0] as { size: Size }, items[0] as { size: Size }]), { width: 400, height: 200 });
  assert.deepEqual(viewer.fitView(viewer.compareContent(items), STAGE), { zoom: 1, x: 0, y: 25 });
});

test("the shared compare view zooms within the same limits and fits again on zero", () => {
  const content = viewer.compareContent(COMPARE.items as { size: Size }[]);
  const start = viewer.fitView(content, STAGE);
  const zoomed = viewer.panBy(viewer.zoomAt(start, 4, { x: 200, y: 100 }), -30, 12);
  assert.equal(zoomed.zoom, 4);
  assert.equal(viewer.zoomAt(zoomed, 1000, { x: 0, y: 0 }).zoom, 8);
  assert.equal(viewer.zoomAt(zoomed, 0.0001, { x: 0, y: 0 }).zoom, 0.25);
  assert.deepEqual(viewer.viewAfterKey(zoomed, "0", content, STAGE), start);
});

test("a loaded original replaces the thumbnail size of just that image, and the content follows the larger one", () => {
  const loaded = viewer.assetWithSize(COMPARE, 1, { width: 800, height: 600 });
  assert.deepEqual(loaded.items?.map((item) => item.size), [{ width: 400, height: 200 }, { width: 800, height: 600 }]);
  assert.deepEqual(COMPARE.items?.[1]?.size, { width: 300, height: 300 });
  assert.deepEqual(viewer.contentOf(loaded), { width: 800, height: 600 });
  assert.deepEqual(viewer.assetWithSize(IMAGE, 0, { width: 5, height: 6 }).size, { width: 5, height: 6 });
  assert.deepEqual(viewer.contentOf({ ...IMAGE, size: { width: 5, height: 6 } }), { width: 5, height: 6 });
});

test("the comparison opens in the same viewer with the zoom buttons, a slider and a toggle, and no stepping buttons when it is alone", () => {
  const slider = viewer.renderViewer(COMPARE, 0, 1, ["data:thumb-d", "data:thumb-e"], { mode: "slider", position: 30, side: 0 });
  assert.ok(slider.includes('style="--pos: 30%"'));
  assert.ok(slider.includes('type="range"'));
  assert.ok(slider.includes('role="radiogroup" aria-label="Mode"'));
  assert.ok(slider.includes('aria-checked="true" tabindex="0" data-action="mode" data-value="slider">Slider</button>'));
  assert.ok(slider.includes('aria-checked="false" tabindex="-1" data-action="mode" data-value="toggle">Toggle</button>'));
  assert.ok(!slider.includes('data-action="side"'));
  assert.ok(slider.includes('<span class="caption text">rc / tip</span>'));
  assert.ok(slider.includes('data-action="zoom-in"') && slider.includes('data-action="zoom-out"') && slider.includes('data-action="fit"'));
  assert.ok(!slider.includes('data-action="next"'));
  assert.ok(slider.includes('<img class="after" src="data:thumb-e" alt="tip" style="--w: 300px; --h: 300px" draggable="false">'));
  assert.ok(slider.includes('<div class="compare-clip"><img class="before" src="data:thumb-d" alt="rc" style="--w: 400px; --h: 200px" draggable="false"></div>'));
  const toggle = viewer.renderViewer(COMPARE, 0, 4, ["data:thumb-d", "p.assets/e.png"], { mode: "toggle", position: 50, side: 1 });
  assert.ok(toggle.includes('<img class="shown" src="p.assets/e.png" alt="tip"'));
  assert.ok(toggle.includes('role="radiogroup" aria-label="Image shown"'));
  assert.ok(toggle.includes('aria-checked="false" tabindex="-1" data-action="side" data-value="0">rc</button>'));
  assert.ok(toggle.includes('aria-checked="true" tabindex="0" data-action="side" data-value="1">tip</button>'));
  assert.ok(!toggle.includes("Show "));
  assert.ok(!toggle.includes('type="range"') && !toggle.includes("compare-clip"));
  assert.ok(toggle.includes('<div class="viewer-canvas compare-canvas"'));
});

test("the slider sits outside the pannable stage, so dragging it moves the split and never pans", () => {
  const slider = viewer.renderViewer(COMPARE, 0, 1, ["data:thumb-d", "data:thumb-e"], { mode: "slider", position: 50, side: 0 });
  const stageEnd = slider.indexOf('</span></div></div><div class="compare-controls l-row">');
  assert.ok(stageEnd > slider.indexOf('class="viewer-stage"'));
  assert.ok(slider.indexOf('type="range"') > stageEnd);
});
