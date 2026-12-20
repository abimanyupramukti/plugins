const ZOOM_MIN = 0.25;
const ZOOM_MAX = 8;
const KEY_ZOOM_FACTOR = 1.25;
const VIEWER_MODES = { image: "zoom", gif: "zoom", diagram: "zoom", video: "video", compare: "compare" };
const FALLBACK_SIZE = { width: 640, height: 400 };
const WHEEL_SENSITIVITY = 0.0015;
const PINCH_WHEEL_SENSITIVITY = 0.01;

function clampZoom(zoom) {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
}

function fitScale(content, stage) {
  return Math.min(stage.width / content.width, stage.height / content.height);
}

function fitView(content, stage) {
  const scale = fitScale(content, stage);
  return { zoom: 1, x: (stage.width - content.width * scale) / 2, y: (stage.height - content.height * scale) / 2 };
}

function zoomAt(view, factor, point) {
  const zoom = clampZoom(view.zoom * factor);
  const ratio = zoom / view.zoom;
  return { zoom, x: point.x - (point.x - view.x) * ratio, y: point.y - (point.y - view.y) * ratio };
}

function panBy(view, dx, dy) {
  return { ...view, x: view.x + dx, y: view.y + dy };
}

function wheelFactor(deltaY, pinching) {
  return Math.exp(-deltaY * (pinching ? PINCH_WHEEL_SENSITIVITY : WHEEL_SENSITIVITY));
}

function distanceBetween(pair) {
  return Math.hypot(pair.a.x - pair.b.x, pair.a.y - pair.b.y);
}

function midpointOf(pair) {
  return { x: (pair.a.x + pair.b.x) / 2, y: (pair.a.y + pair.b.y) / 2 };
}

function pinchView(view, before, after) {
  const startDistance = distanceBetween(before);
  const factor = startDistance === 0 ? 1 : distanceBetween(after) / startDistance;
  const from = midpointOf(before);
  const to = midpointOf(after);
  return panBy(zoomAt(view, factor, from), to.x - from.x, to.y - from.y);
}

function viewAfterKey(view, key, content, stage) {
  const centre = { x: stage.width / 2, y: stage.height / 2 };
  if (key === "+" || key === "=") {
    return zoomAt(view, KEY_ZOOM_FACTOR, centre);
  }
  if (key === "-" || key === "_") {
    return zoomAt(view, 1 / KEY_ZOOM_FACTOR, centre);
  }
  return key === "0" ? fitView(content, stage) : view;
}

function compareContent(items) {
  return { width: Math.max(...items.map((item) => item.size.width)), height: Math.max(...items.map((item) => item.size.height)) };
}

function contentOf(asset) {
  return asset.type === "compare" ? compareContent(asset.items) : asset.size;
}

function assetWithSize(asset, index, size) {
  if (asset.type === "compare") {
    return { ...asset, items: asset.items.map((item, position) => (position === index ? { ...item, size } : item)) };
  }
  return { ...asset, size };
}

function stepIndex(index, delta, length) {
  return length === 0 ? 0 : (((index + delta) % length) + length) % length;
}

function openViewer(index) {
  return { open: true, index };
}

function viewerAfterStep(state, delta, length) {
  return state.open && length > 1 ? { ...state, index: stepIndex(state.index, delta, length) } : state;
}

function viewerAfterKey(state, key, length) {
  if (key === "ArrowRight") {
    return viewerAfterStep(state, 1, length);
  }
  if (key === "ArrowLeft") {
    return viewerAfterStep(state, -1, length);
  }
  return key === "Escape" ? { ...state, open: false } : state;
}

function viewerModeOf(asset) {
  return VIEWER_MODES[asset.type];
}

function originalsOf(asset) {
  if (asset.type === "compare") {
    return asset.items.map((item) => item.original);
  }
  return asset.type === "diagram" ? [] : [asset.original];
}

function thumbsOf(asset) {
  return asset.type === "compare" ? asset.items.map((item) => item.thumb) : [asset.thumb];
}

function initialLoads(asset) {
  return originalsOf(asset).map(() => "loading");
}

function loadsAfter(loads, index, event) {
  return loads.map((state, position) => (position === index && state === "loading" ? (event === "load" ? "loaded" : "missing") : state));
}

function overallLoad(loads) {
  if (loads.includes("missing")) {
    return "missing";
  }
  return loads.every((state) => state === "loaded") ? "loaded" : "loading";
}

function sourcesOf(asset, loads) {
  const originals = originalsOf(asset);
  return thumbsOf(asset).map((thumb, index) => (loads[index] === "loaded" ? originals[index] : thumb));
}

function missingPathsOf(asset, loads) {
  return originalsOf(asset).filter((_original, index) => loads[index] === "missing");
}

function viewerCounter(index, total) {
  return total > 1 ? `${index + 1} of ${total}` : "";
}

function readTile(tile) {
  const picture = tile.querySelector("img");
  const size = picture && picture.naturalWidth > 0 ? { width: picture.naturalWidth, height: picture.naturalHeight } : FALLBACK_SIZE;
  return { type: tile.dataset.type, original: tile.dataset.original, caption: tile.dataset.caption, thumb: picture ? picture.getAttribute("src") : null, size };
}

function readAsset(element) {
  if (element.classList.contains("diagram")) {
    return { type: "diagram", caption: "Diagram", element };
  }
  if (element.dataset.type === "compare") {
    const items = [...element.querySelectorAll("[data-original]")].map(readTile);
    return { type: "compare", caption: `${items[0].caption} / ${items[1].caption}`, items };
  }
  return readTile(element);
}

function readAssets(root) {
  return [...root.querySelectorAll("[data-asset], .diagram")].map(readAsset);
}

function renderViewerNotice(paths) {
  const expected = paths.map((path) => copyButtonHtml(path, { shownHtml: `<code>${escapeText(path)}</code>` })).join("");
  return paths.length === 0 ? "" : `<span class="text">Original not found next to this page. Expected:</span>${expected}`;
}

function renderViewerBar(asset, index, total) {
  const zoom = viewerModeOf(asset) !== "video"
    ? `<button class="btn icon" data-action="zoom-out" aria-label="Zoom out" title="Zoom out (-)">−</button>` +
      `<button class="btn icon" data-action="zoom-in" aria-label="Zoom in" title="Zoom in (+)">+</button>` +
      `<button class="btn" data-action="fit" title="Fit to screen (0)">Fit</button>`
    : "";
  const counter = viewerCounter(index, total);
  const steps = total > 1
    ? `<button class="btn icon" data-action="prev" aria-label="Previous" title="Previous (←)">‹</button><button class="btn icon" data-action="next" aria-label="Next" title="Next (→)">›</button>`
    : "";
  return `<div class="lightbox-bar l-row"><span class="caption text">${escapeText(asset.caption)}</span>${counter ? `<span class="label">${counter}</span>` : ""}${zoom}${steps}` +
    `<button class="btn icon" data-action="close" aria-label="Close" title="Close (Esc)">✕</button></div>`;
}

function renderViewerStage(asset, sources, compareState) {
  const mode = viewerModeOf(asset);
  if (mode === "video") {
    const poster = asset.thumb === null ? "" : ` poster="${asset.thumb}"`;
    return `<div class="lightbox-stage"><video controls autoplay playsinline${poster} src="${escapeText(asset.original)}"></video></div>`;
  }
  if (mode === "compare") {
    return `<div class="viewer-stage"><div class="viewer-canvas compare-canvas" style="--pos: ${compareState.position}%">${renderCompareImages(asset.items, sources, compareState)}</div></div>` +
      `<div class="compare-controls l-row">${renderCompareControls(asset.items, compareState)}</div>`;
  }
  const picture = asset.type === "diagram" ? "" : `<img src="${sources[0]}" alt="${escapeText(asset.caption)}" draggable="false">`;
  return `<div class="viewer-stage"><div class="viewer-canvas">${picture}</div></div>`;
}

function renderViewer(asset, index, total, sources, compareState) {
  return `<div class="lightbox" role="dialog" aria-modal="true" aria-label="${escapeText(asset.caption)}, full screen">${renderViewerBar(asset, index, total)}` +
    `${renderViewerStage(asset, sources, compareState)}<div class="viewer-notice l-row" role="status"></div></div>`;
}

function hydrateViewer(root, mount) {
  let session = null;

  const stageSize = () => ({ width: session.stage.clientWidth, height: session.stage.clientHeight });
  const paint = () => {
    const { x, y, zoom } = session.view;
    const scale = fitScale(session.content, stageSize()) * zoom;
    session.canvas.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    session.canvas.style.setProperty("--scale", scale);
  };
  const change = (view) => {
    session.view = view;
    paint();
  };
  const sizeCanvas = () => {
    session.canvas.style.width = `${session.content.width}px`;
    session.canvas.style.height = `${session.content.height}px`;
  };
  const stopMedia = () => {
    const video = mount.querySelector("video");
    if (video) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
  };
  const refresh = () => {
    const { asset, loads } = session;
    const sources = sourcesOf(asset, loads);
    const mode = viewerModeOf(asset);
    if (mode === "compare") {
      session.canvas.innerHTML = renderCompareImages(asset.items, sources, session.compare);
      const controls = mount.querySelector(".compare-controls");
      const focused = controls.querySelector(":focus");
      const focusedAction = focused?.dataset.action;
      const focusedValue = focused?.dataset.value;
      controls.innerHTML = renderCompareControls(asset.items, session.compare);
      controls.querySelector(`[data-action="${focusedAction}"][data-value="${focusedValue}"]`)?.focus();
    } else if (mode === "zoom" && asset.type !== "diagram") {
      session.canvas.firstElementChild.src = sources[0];
    }
    mount.querySelector(".viewer-notice").innerHTML = renderViewerNotice(missingPathsOf(asset, loads));
  };
  const settle = (token, index, event, loaded) => {
    if (session?.token !== token) {
      return;
    }
    session.loads = loadsAfter(session.loads, index, event);
    if (event === "load" && session.stage && loaded) {
      session.asset = assetWithSize(session.asset, index, { width: loaded.naturalWidth, height: loaded.naturalHeight });
      session.content = contentOf(session.asset);
      sizeCanvas();
      paint();
    }
    refresh();
  };
  const loadOriginals = (asset, token) => {
    if (asset.type === "video") {
      mount.querySelector("video").addEventListener("error", () => settle(token, 0, "error"));
      return;
    }
    originalsOf(asset).forEach((original, index) => {
      const picture = new Image();
      picture.onload = () => settle(token, index, "load", picture);
      picture.onerror = () => settle(token, index, "error");
      picture.src = original;
    });
  };
  const show = (index) => {
    stopMedia();
    const asset = session.assets[index];
    Object.assign(session, { asset, state: openViewer(index), token: session.token + 1, loads: initialLoads(asset), compare: createCompareState(), view: null });
    session.pointers.clear();
    mount.innerHTML = renderViewer(asset, index, session.assets.length, sourcesOf(asset, session.loads), session.compare);
    mount.hidden = false;
    session.stage = mount.querySelector(".viewer-stage");
    session.canvas = mount.querySelector(".viewer-canvas");
    if (session.stage) {
      if (asset.type === "diagram") {
        const svg = asset.element.querySelector(":scope > svg");
        const box = svg.viewBox.baseVal;
        session.canvas.append(svg.cloneNode(true));
        session.content = { width: box.width, height: box.height };
      } else {
        session.content = contentOf(asset);
      }
      sizeCanvas();
      change(fitView(session.content, stageSize()));
    }
    loadOriginals(asset, session.token);
    mount.querySelector("[data-action='close']").focus();
  };
  const close = () => {
    const { opener } = session;
    stopMedia();
    session = null;
    mount.hidden = true;
    mount.innerHTML = "";
    opener.focus();
  };
  const stagePoint = (event) => {
    const rect = session.stage.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const pointerPair = () => {
    const [a, b] = [...session.pointers.values()];
    return { a, b };
  };

  root.addEventListener("click", (event) => {
    const element = event.target.closest("[data-asset], .diagram");
    if (!element || String(getSelection()) !== "") {
      return;
    }
    const elements = [...root.querySelectorAll("[data-asset], .diagram")];
    session = { assets: elements.map(readAsset), opener: event.target.closest("button") ?? element, pointers: new Map(), token: 0 };
    show(elements.indexOf(element));
  });
  mount.addEventListener("click", (event) => {
    if (event.target.classList.contains("lightbox-stage")) {
      close();
      return;
    }
    const action = event.target.closest("[data-action]")?.dataset.action;
    const centre = session && session.stage && { x: stageSize().width / 2, y: stageSize().height / 2 };
    if (action === "close") {
      close();
    } else if (action === "prev" || action === "next") {
      show(viewerAfterStep(session.state, action === "next" ? 1 : -1, session.assets.length).index);
    } else if (action === "zoom-in") {
      change(zoomAt(session.view, KEY_ZOOM_FACTOR, centre));
    } else if (action === "zoom-out") {
      change(zoomAt(session.view, 1 / KEY_ZOOM_FACTOR, centre));
    } else if (action === "fit") {
      change(fitView(session.content, stageSize()));
    } else if (action === "mode") {
      session.compare = setCompareMode(session.compare, event.target.closest("[data-action]").dataset.value);
      refresh();
    } else if (action === "side") {
      session.compare = setCompareSide(session.compare, Number(event.target.closest("[data-action]").dataset.value));
      refresh();
    }
  });
  mount.addEventListener("input", (event) => {
    if (event.target.dataset.action === "position") {
      session.compare = setComparePosition(session.compare, event.target.value);
      session.canvas.style.setProperty("--pos", `${session.compare.position}%`);
    }
  });
  mount.addEventListener("wheel", (event) => {
    if (event.target.closest(".viewer-stage")) {
      event.preventDefault();
      change(zoomAt(session.view, wheelFactor(event.deltaY, event.ctrlKey), stagePoint(event)));
    }
  }, { passive: false });
  mount.addEventListener("pointerdown", (event) => {
    if (event.target.closest(".viewer-stage")) {
      session.stage.setPointerCapture(event.pointerId);
      session.pointers.set(event.pointerId, stagePoint(event));
    }
  });
  mount.addEventListener("pointermove", (event) => {
    if (!session?.pointers.has(event.pointerId)) {
      return;
    }
    const before = session.pointers.size === 2 ? pointerPair() : null;
    const previous = session.pointers.get(event.pointerId);
    const point = stagePoint(event);
    session.pointers.set(event.pointerId, point);
    change(before ? pinchView(session.view, before, pointerPair()) : panBy(session.view, point.x - previous.x, point.y - previous.y));
  });
  const release = (event) => session?.pointers.delete(event.pointerId);
  mount.addEventListener("pointerup", release);
  mount.addEventListener("pointercancel", release);
  let spaceFlipped = false;
  document.addEventListener("keyup", (event) => {
    if (event.key === " " && spaceFlipped) {
      spaceFlipped = false;
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
  document.addEventListener("keydown", (event) => {
    if (!session || event.metaKey || event.ctrlKey || event.altKey || (event.target.tagName === "INPUT" && event.key.startsWith("Arrow"))) {
      return;
    }
    const group = event.target.closest("[role='radiogroup']");
    if (group && Object.hasOwn(SEGMENT_STEPS, event.key)) {
      const segments = [...group.querySelectorAll("[role='radio']")];
      event.preventDefault();
      event.stopPropagation();
      segments[segmentAfterKey(segments.indexOf(event.target), event.key, segments.length)].focus();
      return;
    }
    const compare = group ? session.compare : compareAfterKey(session.compare, event.key);
    if (compare !== session.compare) {
      event.preventDefault();
      event.stopPropagation();
      spaceFlipped = event.key === " ";
      session.compare = compare;
      refresh();
      return;
    }
    const next = viewerAfterKey(session.state, event.key, session.assets.length);
    if (next !== session.state) {
      event.preventDefault();
      event.stopPropagation();
      if (next.open) {
        show(next.index);
      } else {
        close();
      }
      return;
    }
    if (session.stage) {
      const view = viewAfterKey(session.view, event.key, session.content, stageSize());
      if (view !== session.view) {
        event.preventDefault();
        event.stopPropagation();
        change(view);
      }
    }
  }, true);
}
