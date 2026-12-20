const COMPARE_MODES = ["slider", "toggle"];
const COMPARE_MODE_LABELS = { slider: "Slider", toggle: "Toggle" };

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

function setCompareSide(state, side) {
  return side === 0 || side === 1 ? { ...state, side } : state;
}

function toggleCompareSide(state) {
  return { ...state, side: state.side === 0 ? 1 : 0 };
}

function compareAfterKey(state, key) {
  return key === " " && state.mode === "toggle" ? toggleCompareSide(state) : state;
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
  const tileClass = asset.thumb === null ? "zoom plain" : "zoom";
  return `<button type="button" class="${tileClass}" ${attributes} aria-label="Open ${escapeText(caption || asset.type)}">${picture}</button>`;
}

function renderGallery(block) {
  const figures = block.images
    .map((image) => `<figure class="l-stack" style="--gap: var(--s2)">${assetTile(image, image.caption, true)}${image.caption ? `<figcaption class="text">${escapeText(image.caption)}</figcaption>` : ""}</figure>`)
    .join("");
  return `<div class="gallery l-grid">${figures}</div>`;
}

function renderDiffImages(block) {
  const [before, after] = block.images;
  const figures = block.images
    .map((image) => `<figure class="l-stack" style="--gap: var(--s2)">${assetTile(image, image.caption, false)}<figcaption class="text">${escapeText(image.caption)}</figcaption></figure>`)
    .join("");
  return `<div class="diff-block l-stack" data-asset data-type="compare" style="--gap: var(--s3)"><div class="diff-pair l-grid" style="--min: var(--gallery-thumb-min); --gap: var(--s4)">${figures}</div>` +
    `<button type="button" class="btn"><span class="text">Compare ${escapeText(before.caption)} and ${escapeText(after.caption)}</span></button></div>`;
}

function compareImage(image, source, name) {
  return `<img class="${name}" src="${source}" alt="${escapeText(image.caption)}" style="--w: ${image.size.width}px; --h: ${image.size.height}px" draggable="false">`;
}

function renderCompareImages(images, sources, state) {
  if (state.mode === "toggle") {
    return compareImage(images[state.side], sources[state.side], "shown");
  }
  return `${compareImage(images[1], sources[1], "after")}<div class="compare-clip">${compareImage(images[0], sources[0], "before")}</div><span class="divider"></span>`;
}

function renderCompareControls(images, state) {
  const modes = renderSegmented("Mode", "mode", COMPARE_MODES.map((mode) => ({ value: mode, label: COMPARE_MODE_LABELS[mode] })), state.mode);
  if (state.mode === "toggle") {
    return `${modes}${renderSegmented("Image shown", "side", images.map((image, side) => ({ value: String(side), label: image.caption })), String(state.side))}`;
  }
  return `${modes}<input type="range" min="0" max="100" value="${state.position}" data-action="position" aria-label="Slider position">`;
}
