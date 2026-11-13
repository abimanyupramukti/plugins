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

const viewer = await loadTemplateScripts<{
  clampZoom(zoom: number): number;
  fitScale(content: Size, stage: Size): number;
  fitView(content: Size, stage: Size): View;
  zoomAt(view: View, factor: number, point: Point): View;
  panBy(view: View, dx: number, dy: number): View;
  wheelFactor(deltaY: number, pinching: boolean): number;
  pinchView(view: View, before: PointerPair, after: PointerPair): View;
  viewAfterKey(view: View, key: string, content: Size, stage: Size): View;
}>(["viewer.js"], ["clampZoom", "fitScale", "fitView", "zoomAt", "panBy", "wheelFactor", "pinchView", "viewAfterKey"]);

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
