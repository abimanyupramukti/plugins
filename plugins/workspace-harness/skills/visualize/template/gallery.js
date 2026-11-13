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

const SEGMENT_STEPS = { ArrowLeft: -1, ArrowRight: 1 };

function renderSegmented(label, action, segments, selected) {
  const buttons = segments
    .map((segment) => {
      const checked = segment.value === selected;
      return `<button type="button" class="btn" role="radio" aria-checked="${checked}" tabindex="${checked ? 0 : -1}" data-action="${action}" data-value="${escapeText(segment.value)}">${escapeText(segment.label)}</button>`;
    })
    .join("");
  return `<div class="segmented" role="radiogroup" aria-label="${escapeText(label)}">${buttons}</div>`;
}

function segmentAfterKey(index, key, length) {
  const step = SEGMENT_STEPS[key] ?? 0;
  return Math.min(length - 1, Math.max(0, index + step));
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

function compareImage(image, source, name) {
  return `<img class="${name}" src="${source}" alt="${escapeText(image.caption)}" style="width: ${image.size.width}px; height: ${image.size.height}px" draggable="false">`;
}

function renderCompareImages(images, sources, state) {
  if (state.mode === "toggle") {
    return compareImage(images[state.side], sources[state.side], "shown");
  }
  return `${compareImage(images[1], sources[1], "after")}<div class="compare-clip">${compareImage(images[0], sources[0], "before")}</div><span class="divider"></span>`;
}

function renderCompareControls(images, state) {
  const modes = COMPARE_MODES.map((mode) => `<button class="btn${state.mode === mode ? " on" : ""}" data-action="mode" data-mode="${mode}">${mode}</button>`).join("");
  if (state.mode === "toggle") {
    return `${modes}<button class="btn" data-action="flip">Show ${escapeText(images[state.side === 0 ? 1 : 0].caption)}</button>`;
  }
  return `${modes}<input type="range" min="0" max="100" value="${state.position}" data-action="position" aria-label="Slider position">`;
}
