const COMPARE_MODES = ["slider", "toggle"];

function stepIndex(index, delta, length) {
  return length === 0 ? 0 : (((index + delta) % length) + length) % length;
}

function openLightbox(index) {
  return { open: true, index };
}

function lightboxAfterStep(state, delta, length) {
  return state.open ? { ...state, index: stepIndex(state.index, delta, length) } : state;
}

function lightboxAfterKey(state, key, length) {
  if (key === "ArrowRight") {
    return lightboxAfterStep(state, 1, length);
  }
  if (key === "ArrowLeft") {
    return lightboxAfterStep(state, -1, length);
  }
  return key === "Escape" ? { ...state, open: false } : state;
}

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

function zoomButton(image, group, index, label) {
  return `<button class="zoom" data-zoom="${group}" data-index="${index}" aria-label="Enlarge ${escapeText(label)}"><img src="${image.src}" alt="${escapeText(image.caption)}"></button>`;
}

function renderGallery(block, group) {
  const figures = block.images
    .map((image, index) => `<figure>${zoomButton(image, group, index, image.caption || `image ${index + 1}`)}${image.caption ? `<figcaption>${escapeText(image.caption)}</figcaption>` : ""}</figure>`)
    .join("");
  return `<div class="gallery" data-gallery="${group}">${figures}</div>`;
}

function renderDiffImages(block, group) {
  const [before, after] = block.images;
  const figures = block.images
    .map((image, index) => `<figure>${zoomButton(image, group, index, image.caption)}<figcaption>${escapeText(image.caption)}</figcaption></figure>`)
    .join("");
  return `<div class="diff-block" data-gallery="${group}">` +
    `<div class="diff-pair">${figures}</div>` +
    `<button class="btn" data-compare-open="${group}">Compare ${escapeText(before.caption)} and ${escapeText(after.caption)}</button></div>`;
}

function renderCompare(images, state) {
  const [before, after] = images;
  const modes = COMPARE_MODES.map((mode) => `<button class="btn${state.mode === mode ? " on" : ""}" data-action="mode" data-mode="${mode}">${mode}</button>`).join("");
  if (state.mode === "toggle") {
    const shown = images[state.side];
    const hidden = images[state.side === 0 ? 1 : 0];
    return `<div class="lightbox-stage"><img src="${shown.src}" alt="${escapeText(shown.caption)}">` +
      `<div class="compare-controls">${modes}<button class="btn" data-action="flip">Show ${escapeText(hidden.caption)}</button></div></div>`;
  }
  return `<div class="lightbox-stage"><div class="compare-stage" style="--pos: ${state.position}%">` +
    `<img class="after" src="${after.src}" alt="${escapeText(after.caption)}"><img class="before" src="${before.src}" alt="${escapeText(before.caption)}"><span class="divider"></span></div>` +
    `<div class="compare-controls">${modes}<input type="range" min="0" max="100" value="${state.position}" data-action="position" aria-label="Slider position"></div></div>`;
}

function renderLightboxBar(caption, counter, stepping) {
  const stepButtons = stepping
    ? `<button class="btn icon" data-action="prev" aria-label="Previous">‹</button><button class="btn icon" data-action="next" aria-label="Next">›</button>`
    : "";
  return `<div class="lightbox-bar"><span class="caption">${escapeText(caption)}</span>${counter ? `<span class="label">${counter}</span>` : ""}${stepButtons}` +
    `<button class="btn icon" data-action="close" aria-label="Close">✕</button></div>`;
}

function renderLightbox(images, state, compareState) {
  if (compareState) {
    return `<div class="lightbox" role="dialog" aria-modal="true">${renderLightboxBar(`${images[0].caption} / ${images[1].caption}`, "", false)}${renderCompare(images, compareState)}</div>`;
  }
  const image = images[state.index];
  return `<div class="lightbox" role="dialog" aria-modal="true">${renderLightboxBar(image.caption, `${state.index + 1} / ${images.length}`, images.length > 1)}` +
    `<div class="lightbox-stage"><img src="${image.src}" alt="${escapeText(image.caption)}"></div></div>`;
}

function hydrateGallery(root, mount) {
  let images = [];
  let state = { open: false, index: 0 };
  let compareState = null;
  let opener = null;

  const paint = () => {
    mount.hidden = !state.open;
    mount.innerHTML = state.open ? renderLightbox(images, state, compareState) : "";
    if (state.open) {
      mount.querySelector("[data-action='close']").focus();
    } else {
      opener?.focus();
    }
  };
  const groupImages = (group) => [...root.querySelectorAll(`[data-gallery="${group}"] [data-zoom]`)].map((button) => {
    const image = button.querySelector("img");
    return { src: image.getAttribute("src"), caption: image.getAttribute("alt") };
  });

  root.addEventListener("click", (event) => {
    const zoom = event.target.closest("[data-zoom]");
    const compare = event.target.closest("[data-compare-open]");
    if (!zoom && !compare) {
      return;
    }
    opener = zoom ?? compare;
    images = groupImages((zoom ?? compare).dataset.zoom ?? compare.dataset.compareOpen);
    compareState = compare ? createCompareState() : null;
    state = openLightbox(zoom ? Number(zoom.dataset.index) : 0);
    paint();
  });
  mount.addEventListener("click", (event) => {
    if (event.target.classList.contains("lightbox-stage")) {
      state = { ...state, open: false };
      paint();
      return;
    }
    const action = event.target.closest("[data-action]");
    if (!action) {
      return;
    }
    const kind = action.dataset.action;
    if (kind === "close") {
      state = { ...state, open: false };
    } else if (kind === "prev" || kind === "next") {
      state = lightboxAfterStep(state, kind === "next" ? 1 : -1, images.length);
    } else if (kind === "mode") {
      compareState = setCompareMode(compareState, action.dataset.mode);
    } else if (kind === "flip") {
      compareState = toggleCompareSide(compareState);
    } else {
      return;
    }
    paint();
  });
  mount.addEventListener("input", (event) => {
    if (event.target.dataset.action === "position") {
      compareState = setComparePosition(compareState, event.target.value);
      mount.querySelector(".compare-stage").style.setProperty("--pos", `${compareState.position}%`);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (!state.open) {
      return;
    }
    const next = lightboxAfterKey(state, event.key, images.length);
    if (next !== state) {
      event.preventDefault();
      event.stopPropagation();
      state = next;
      paint();
    }
  }, true);
}
