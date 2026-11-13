const COMPARE_MODES = ["slider", "toggle"];

function createCompareState() {
  return { mode: "slider", position: 50, side: 0 };
}

function clampPosition(value) {
  const position = Number(value);
  return Number.isNaN(position) ? 50 : Math.min(100, Math.max(0, position));
}

function setComparePosition(state, value) {
  return { ...state, position: clampPosition(value) };
}

function setCompareMode(state, mode) {
  return COMPARE_MODES.includes(mode) ? { ...state, mode } : state;
}

function toggleCompareSide(state) {
  return { ...state, side: state.side === 0 ? 1 : 0 };
}

function assetTile(asset, caption, standalone) {
  const attributes = `${standalone ? "data-asset " : ""}data-type="${asset.type}" data-original="${escapeText(asset.original)}" data-caption="${escapeText(caption)}"`;
  const picture = asset.thumb === null ? "" : `<img src="${asset.thumb}" alt="${escapeText(caption)}">`;
  return `<button type="button" class="zoom${asset.thumb === null ? " plain" : ""}" ${attributes} aria-label="Open ${escapeText(caption || asset.type)}">${picture}</button>`;
}

function renderGallery(block) {
  const figures = block.images
    .map((image) => `<figure>${assetTile(image, image.caption, true)}${image.caption ? `<figcaption>${escapeText(image.caption)}</figcaption>` : ""}</figure>`)
    .join("");
  return `<div class="gallery">${figures}</div>`;
}

function renderDiffImages(block) {
  const [before, after] = block.images;
  const figures = block.images
    .map((image) => `<figure>${assetTile(image, image.caption, false)}<figcaption>${escapeText(image.caption)}</figcaption></figure>`)
    .join("");
  return `<div class="diff-block" data-asset data-type="compare"><div class="diff-pair">${figures}</div>` +
    `<button type="button" class="btn">Compare ${escapeText(before.caption)} and ${escapeText(after.caption)}</button></div>`;
}

function renderCompare(images, sources, state) {
  const [before, after] = images;
  const modes = COMPARE_MODES.map((mode) => `<button class="btn${state.mode === mode ? " on" : ""}" data-action="mode" data-mode="${mode}">${mode}</button>`).join("");
  if (state.mode === "toggle") {
    const hidden = images[state.side === 0 ? 1 : 0];
    return `<img src="${sources[state.side]}" alt="${escapeText(images[state.side].caption)}">` +
      `<div class="compare-controls">${modes}<button class="btn" data-action="flip">Show ${escapeText(hidden.caption)}</button></div>`;
  }
  return `<div class="compare-stage" style="--pos: ${state.position}%">` +
    `<img class="after" src="${sources[1]}" alt="${escapeText(after.caption)}"><img class="before" src="${sources[0]}" alt="${escapeText(before.caption)}"><span class="divider"></span></div>` +
    `<div class="compare-controls">${modes}<input type="range" min="0" max="100" value="${state.position}" data-action="position" aria-label="Slider position"></div>`;
}
