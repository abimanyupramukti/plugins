const ZOOM_MIN = 0.25;
const ZOOM_MAX = 8;
const KEY_ZOOM_FACTOR = 1.25;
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

function renderViewer() {
  return `<div class="lightbox" role="dialog" aria-modal="true" aria-label="Diagram, full screen"><div class="lightbox-bar"><span class="caption">Diagram</span>` +
    `<button class="btn icon" data-action="zoom-out" aria-label="Zoom out" title="Zoom out (-)">−</button>` +
    `<button class="btn icon" data-action="zoom-in" aria-label="Zoom in" title="Zoom in (+)">+</button>` +
    `<button class="btn" data-action="fit" title="Fit to screen (0)">Fit</button>` +
    `<button class="btn icon" data-action="close" aria-label="Close" title="Close (Esc)">✕</button></div>` +
    `<div class="viewer-stage"><div class="viewer-canvas"></div></div></div>`;
}

function hydrateViewer(root, mount) {
  let session = null;

  const stageSize = () => ({ width: session.stage.clientWidth, height: session.stage.clientHeight });
  const paint = () => {
    const { x, y, zoom } = session.view;
    session.canvas.style.transform = `translate(${x}px, ${y}px) scale(${fitScale(session.content, stageSize()) * zoom})`;
  };
  const change = (view) => {
    session.view = view;
    paint();
  };
  const open = (button) => {
    const svg = button.closest(".diagram").querySelector(":scope > svg");
    mount.innerHTML = renderViewer();
    mount.hidden = false;
    const stage = mount.querySelector(".viewer-stage");
    const canvas = mount.querySelector(".viewer-canvas");
    const box = svg.viewBox.baseVal;
    const content = { width: box.width, height: box.height };
    canvas.style.width = `${content.width}px`;
    canvas.style.height = `${content.height}px`;
    canvas.append(svg.cloneNode(true));
    session = { opener: button, stage, canvas, content, view: null, pointers: new Map() };
    change(fitView(content, stageSize()));
    mount.querySelector("[data-action='close']").focus();
  };
  const close = () => {
    const { opener } = session;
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
    const button = event.target.closest("[data-expand]");
    if (button) {
      open(button);
    }
  });
  mount.addEventListener("click", (event) => {
    const action = event.target.closest("[data-action]")?.dataset.action;
    const centre = session && { x: stageSize().width / 2, y: stageSize().height / 2 };
    if (action === "close") {
      close();
    } else if (action === "zoom-in") {
      change(zoomAt(session.view, KEY_ZOOM_FACTOR, centre));
    } else if (action === "zoom-out") {
      change(zoomAt(session.view, 1 / KEY_ZOOM_FACTOR, centre));
    } else if (action === "fit") {
      change(fitView(session.content, stageSize()));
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
  document.addEventListener("keydown", (event) => {
    if (!session || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    const view = viewAfterKey(session.view, event.key, session.content, stageSize());
    if (view !== session.view) {
      event.preventDefault();
      event.stopPropagation();
      change(view);
    }
  }, true);
}
