const EXPLAIN_STEP_MS = 2600;
const EXPLAIN_START_MS = 900;
const EXPLAIN_DEEPER_MS = 700;
const EXPLAIN_MAX_SCALE = 1.5;
const EXPLAIN_MIN_SCALE = 0.75;
const EXPLAIN_VISIBLE_SHARE = 0.5;
const EXPLAIN_PAGE_MARGIN = 12;
const LAYER = { width: 240, rise: 72, depth: 9, gap: 84, top: 40, cx: 150, labelX: 300, viewWidth: 620 };
const FLOW = { minWidth: 96, height: 52, drawnHeight: 140, gap: 56, top: 40 };
const MOTIF_GRID = 100;
const NEST = { x: 64, y: 48, width: 340, height: 250, pad: 34, view: [420, 312], edge: 4 };
const NAME_CHAR_WIDTH = 9;
const NAME_PAD = 12;
const FLOW_MOTIF_INSET = 52;
const NEST_MOTIF_SPACE = 44;
const PLAY_ICON = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M4 2.5v9l7.5-4.5z" fill="currentColor"/></svg>';
const PAUSE_ICON = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M4 3h2v8H4zM8 3h2v8H8z" fill="currentColor"/></svg>';
const REPLAY_ICON = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 7a4 4 0 1 0 1.2-2.85M3 2.5V5h2.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
const BACK_ICON = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M9 3 5 7l4 4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
const NEXT_ICON = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="m5 3 4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';

function svgTag(name, attributes, inner) {
  const text = Object.entries(attributes)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => ` ${key}="${escapeText(value)}"`)
    .join("");
  return inner === undefined ? `<${name}${text}/>` : `<${name}${text}>${inner}</${name}>`;
}

function round(value) {
  return Math.round(value * 100) / 100;
}

const MOTIFS = {
  touch() {
    return [
      svgTag("rect", { class: "m-line", x: 14, y: 14, width: 72, height: 72, rx: 3 }),
      svgTag("rect", { class: "m-fill", x: 20, y: 20, width: 60, height: 10 }),
      svgTag("rect", { class: "m-line x-slide", x: 20, y: 36, width: 27, height: 44, style: "--i: 0" }),
      svgTag("rect", { class: "m-line x-slide", x: 53, y: 36, width: 27, height: 44, style: "--i: 1" }),
      svgTag("circle", { class: "x-ripple", cx: 66, cy: 58, r: 4 }),
      svgTag("circle", { class: "m-dot", cx: 66, cy: 58, r: 3 }),
    ].join("");
  },
  pixels() {
    const cells = [];
    for (let row = 0; row < 6; row += 1) {
      for (let col = 0; col < 6; col += 1) {
        cells.push(svgTag("rect", { class: "x-fill-in", x: round(21 + col * 9.5), y: round(21 + row * 9.5), width: 7.5, height: 7.5, style: `--i: ${row + col}` }));
      }
    }
    return svgTag("rect", { class: "m-shadow", x: 20, y: 20, width: 68, height: 68, rx: 10 }) + svgTag("rect", { class: "m-line", x: 14, y: 14, width: 68, height: 68, rx: 10 }) + cells.join("");
  },
  merge() {
    const layers = [14, 32, 50].map((at, index) => svgTag("rect", { class: "m-line m-merge", x: at, y: at, width: 36, height: 36, style: `--dx: ${32 - at}px; --i: ${index}` }));
    return layers.join("") + svgTag("rect", { class: "m-result", x: 32, y: 32, width: 36, height: 36 });
  },
  mesh() {
    const points = [];
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        points.push([round(16 + col * 22.7), round(16 + row * 22.7)]);
      }
    }
    const triangles = [];
    let index = 0;
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const a = points[row * 4 + col];
        const b = points[row * 4 + col + 1];
        const c = points[(row + 1) * 4 + col];
        const d = points[(row + 1) * 4 + col + 1];
        triangles.push(svgTag("polygon", { class: "m-tri x-fill-in", points: `${a} ${b} ${c}`, style: `--i: ${index++}` }));
        triangles.push(svgTag("polygon", { class: "m-tri x-fill-in", points: `${b} ${d} ${c}`, style: `--i: ${index++}` }));
      }
    }
    return triangles.join("") + points.map(([x, y]) => svgTag("circle", { class: "m-dot faint", cx: x, cy: y, r: 1.6 })).join("");
  },
  tree() {
    const nodes = [[50, 18], [26, 68], [74, 68]].map(([x, y], index) => svgTag("rect", { class: "m-node x-blink", x: x - 9, y: y - 7, width: 18, height: 14, style: `--i: ${index}` }));
    return svgTag("path", { class: "m-line", d: "M50 25V40M50 40H26V61M50 40H74V61" }) + nodes.join("");
  },
  process() {
    const dots = [0, 1, 2].map((index) => svgTag("circle", { class: "m-dot faint", cx: 24 + index * 7, cy: 29, r: 2 }));
    const bars = [0, 1, 2].map((index) => svgTag("rect", { class: "m-bar", x: 26, y: 46 + index * 9, width: 48 - index * 14, height: 4, style: `--i: ${index}` }));
    return svgTag("rect", { class: "m-line", x: 16, y: 22, width: 68, height: 56, rx: 3 }) + svgTag("path", { class: "m-line", d: "M16 36H84" }) + dots.join("") + bars.join("");
  },
  frame() {
    return [
      svgTag("rect", { class: "m-line", x: 14, y: 20, width: 72, height: 46, rx: 2 }),
      svgTag("rect", { class: "m-fill x-blink", x: 20, y: 26, width: 60, height: 34 }),
      svgTag("path", { class: "m-line", d: "M14 78H86" }),
      svgTag("rect", { class: "m-tick", x: 14, y: 74, width: 3, height: 8 }),
    ].join("");
  },
  queue() {
    const slots = [0, 1, 2, 3].map((index) => svgTag("rect", { class: "m-line", x: 12 + index * 20, y: 38, width: 16, height: 24, rx: 1 }));
    const items = [0, 1, 2].map((index) => svgTag("rect", { class: "m-fill m-shift", x: 15 + index * 20, y: 42, width: 10, height: 16, style: `--i: ${index}` }));
    return slots.join("") + items.join("") + svgTag("path", { class: "m-line", d: "M4 50H10M90 50h6l-3 -3M96 50l-3 3" });
  },
  storage() {
    const bands = [0, 1].map((index) => svgTag("path", { class: "m-line x-blink", d: `M22 ${44 + index * 18}a28 8 0 0 0 56 0`, style: `--i: ${index}` }));
    return [
      svgTag("ellipse", { class: "m-line", cx: 50, cy: 26, rx: 28, ry: 8 }),
      svgTag("path", { class: "m-line", d: "M22 26V74a28 8 0 0 0 56 0V26" }),
      ...bands,
    ].join("");
  },
  network() {
    const nodes = [[24, 30], [76, 30], [50, 74]];
    const links = svgTag("path", { class: "m-line", d: "M24 30H76L50 74Z" });
    const packets = [[24, 30, 52, 0], [76, 30, -26, 44], [50, 74, -26, -44]].map(([x, y, dx, dy], index) =>
      svgTag("circle", { class: "m-packet", cx: x, cy: y, r: 3, style: `--dx: ${dx}px; --dy: ${dy}px; --i: ${index}` }));
    return links + nodes.map(([x, y]) => svgTag("circle", { class: "m-node", cx: x, cy: y, r: 8 })).join("") + packets.join("");
  },
  clock() {
    const ticks = Array.from({ length: 12 }, (_, index) => {
      const angle = (index * Math.PI) / 6;
      const inner = index % 3 === 0 ? 26 : 30;
      return svgTag("line", { class: "m-line", x1: round(50 + Math.sin(angle) * inner), y1: round(50 - Math.cos(angle) * inner), x2: round(50 + Math.sin(angle) * 34), y2: round(50 - Math.cos(angle) * 34) });
    });
    return svgTag("circle", { class: "m-line", cx: 50, cy: 50, r: 38 }) + ticks.join("") +
      svgTag("path", { class: "m-hand", d: "M50 50V22" }) + svgTag("circle", { class: "m-dot", cx: 50, cy: 50, r: 3 });
  },
  lock() {
    return [
      svgTag("path", { class: "m-line m-shackle", d: "M34 46V32a16 16 0 0 1 32 0V46" }),
      svgTag("rect", { class: "m-fill", x: 24, y: 46, width: 52, height: 38, rx: 3 }),
      svgTag("rect", { class: "m-line", x: 24, y: 46, width: 52, height: 38, rx: 3 }),
      svgTag("circle", { class: "m-dot", cx: 50, cy: 62, r: 4 }),
      svgTag("path", { class: "m-line", d: "M50 66V74" }),
    ].join("");
  },
};

function motifSvg(part, transform) {
  const inner = part.draw ?? (part.look ? MOTIFS[part.look]() : "");
  return inner === "" ? "" : svgTag("g", { class: "xp-motif", transform }, inner);
}

function hintText(x, y, text, anchor) {
  return svgTag("text", { class: "xp-hint-text", x: round(x), y: round(y), "text-anchor": anchor ?? "start" }, escapeText(text));
}

function nameWidth(text) {
  return Math.ceil(text.length * NAME_CHAR_WIDTH);
}

function hasMotif(part) {
  return Boolean(part.look || part.draw);
}

function nameText(x, y, text, anchor, fit) {
  return svgTag("text", { class: "xp-name", x: round(x), y: round(y), "text-anchor": anchor ?? "start", "data-fit": round(fit) }, escapeText(text));
}

function fitExplainNames(root) {
  for (const name of root.querySelectorAll(".xp-name[data-fit]")) {
    const fit = Number(name.getAttribute("data-fit"));
    name.removeAttribute("textLength");
    if (name.getComputedTextLength() > fit) {
      name.setAttribute("textLength", String(fit));
      name.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }
  }
}

function layersSvg(scene) {
  const { width, rise, depth, gap, top, cx, labelX } = LAYER;
  const viewWidth = Math.max(LAYER.viewWidth, labelX + Math.max(...scene.parts.map((part) => nameWidth(part.name))) + NAME_PAD * 2);
  const count = scene.parts.length;
  const height = top + rise + (count - 1) * gap + depth + 40;
  const half = width / 2;
  const halfRise = rise / 2;
  const slabs = scene.parts
    .map((part, index) => {
      const cy = top + halfRise + index * gap;
      const left = `${cx - half},${cy}`;
      const faces = [
        svgTag("polygon", { class: "xp-side", points: `${left} ${cx},${cy + halfRise} ${cx},${cy + halfRise + depth} ${cx - half},${cy + depth}` }),
        svgTag("polygon", { class: "xp-side dark", points: `${cx},${cy + halfRise} ${cx + half},${cy} ${cx + half},${cy + depth} ${cx},${cy + halfRise + depth}` }),
        svgTag("polygon", { class: "xp-face", points: `${left} ${cx},${cy - halfRise} ${cx + half},${cy} ${cx},${cy + halfRise}` }),
      ];
      const motif = motifSvg(part, `matrix(${half / 100},${-halfRise / 100},${half / 100},${halfRise / 100},${cx - half},${cy})`);
      const label = svgTag("line", { class: "xp-leader", x1: cx + half + 6, y1: cy, x2: labelX - 10, y2: cy }) + nameText(labelX, cy + 5, part.name, "start", viewWidth - labelX - NAME_PAD);
      return svgTag("g", { class: "xp-part", "data-part": part.id, style: `--collapse: ${index * -(gap - 16)}px` }, faces.join("") + motif + label);
    })
    .reverse();
  return { viewBox: `0 0 ${viewWidth} ${height}`, body: slabs.join("") };
}

function flowBoxWidth(part, drawn) {
  const name = nameWidth(part.name);
  const content = drawn
    ? Math.max(hasMotif(part) ? MOTIF_GRID : 0, name)
    : (hasMotif(part) ? FLOW_MOTIF_INSET - NAME_PAD : 0) + name;
  return Math.max(FLOW.minWidth, content + NAME_PAD * 2);
}

function flowBesideName(part, x, width, mid) {
  return motifSvg(part, `translate(${x + 12},${FLOW.top + 10}) scale(.32)`) +
    (hasMotif(part)
      ? nameText(x + FLOW_MOTIF_INSET, mid + 5, part.name, "start", width - FLOW_MOTIF_INSET - NAME_PAD)
      : nameText(x + width / 2, mid + 5, part.name, "middle", width - NAME_PAD * 2));
}

function flowAboveName(part, x, width, mid) {
  const centre = x + width / 2;
  const nameY = hasMotif(part) ? FLOW.top + FLOW.drawnHeight - NAME_PAD : mid + 5;
  return motifSvg(part, `translate(${centre - MOTIF_GRID / 2},${FLOW.top + NAME_PAD / 2}) scale(1)`) +
    nameText(centre, nameY, part.name, "middle", width - NAME_PAD * 2);
}

function flowSvg(scene) {
  const { gap, top } = FLOW;
  const drawn = scene.parts.some((part) => part.draw);
  const height = drawn ? FLOW.drawnHeight : FLOW.height;
  const mid = top + height / 2;
  let x = 20;
  const body = scene.parts.map((part, index) => {
    const width = flowBoxWidth(part, drawn);
    const edge = index === 0 ? "" : svgTag("g", { class: "xp-edge", "data-to": part.id },
      svgTag("line", { x1: x - gap + 4, y1: mid, x2: x - 8, y2: mid }) +
      svgTag("path", { class: "xp-head", d: `M${x - 2},${mid} l-8,-4 v8 z` }) +
      svgTag("circle", { class: "xp-pulse", cx: x - gap + 4, cy: mid, r: 3.5, style: `--run: ${gap - 12}px` }));
    const node = svgTag("rect", { class: "xp-face", x, y: top, width, height, rx: 2 }) +
      (drawn ? flowAboveName : flowBesideName)(part, x, width, mid);
    x += width + gap;
    return edge + svgTag("g", { class: "xp-part", "data-part": part.id }, node);
  });
  return { viewBox: `0 0 ${x - gap + 20} ${top + height + top}`, body: body.join("") };
}

function dimensionSvg(x1, y1, x2, y2, label, at) {
  const tick = 5;
  const ends = x1 === x2 ? `M${x1 - tick},${y1}h${tick * 2}M${x2 - tick},${y2}h${tick * 2}` : `M${x1},${y1 - tick}v${tick * 2}M${x2},${y2 - tick}v${tick * 2}`;
  return svgTag("path", { class: "xp-dim", d: `M${x1},${y1}L${x2},${y2}${ends}` }) + hintText(at[0], at[1], label, at[2] ?? "middle");
}

function nestMarkSvg(part, box, outer) {
  const { x, y, width, height } = box;
  if (part.mark.kind === "offset") {
    const midY = y + height / 2;
    const midX = x + width / 2;
    return dimensionSvg(outer.x, midY, x, midY, part.mark.labels[0], [(outer.x + x) / 2, midY - 8]) +
      dimensionSvg(midX, outer.y, midX, y, part.mark.labels[1], [midX + 10, (outer.y + y) / 2 + 4, "start"]);
  }
  if (part.mark.kind === "origin") {
    return svgTag("path", { class: "xp-axis", d: `M${x},${y}h44M${x},${y}v34` }) +
      svgTag("path", { class: "xp-arrow", d: `M${x + 50},${y}l-7,-3.5v7zM${x},${y + 40}l-3.5,-7h7z` }) +
      svgTag("circle", { class: "m-dot", cx: x, cy: y, r: 3.5 }) +
      hintText(x - 6, y + 16, part.mark.labels[0], "end");
  }
  return "";
}

function nestChildrenSvg(box) {
  const { x, y, width, height } = box;
  const childWidth = (width - 40) / 2;
  const childHeight = (height - 62) / 2;
  return [[0, 0], [1, 0], [0, 1]]
    .map(([col, row], index) => svgTag("rect", { class: "m-line x-slide", x: round(x + 14 + col * (childWidth + 12)), y: round(y + 34 + row * (childHeight + 6)), width: round(childWidth), height: round(childHeight), style: `--i: ${index}` }))
    .join("");
}

function nestSvg(scene) {
  const { x, y, height, pad, edge } = NEST;
  const nameSpace = (part) => NAME_PAD + nameWidth(part.name) + (hasMotif(part) ? NEST_MOTIF_SPACE : NAME_PAD);
  const grow = Math.max(0, ...scene.parts.map((part, index) => nameSpace(part) + index * 2 * pad - NEST.width));
  const width = NEST.width + grow;
  const view = [NEST.view[0] + grow, NEST.view[1]];
  const context = scene.context === null ? "" :
    svgTag("rect", { class: "xp-context", x: edge, y: edge, width: view[0] - edge * 2, height: view[1] - edge * 2, rx: 2 }) +
    hintText(view[0] - 10, 24, scene.context, "end");
  let outer = { x: edge, y: edge };
  const boxes = scene.parts.map((part, index) => {
    const box = { x: x + index * pad, y: y + index * pad, width: width - index * 2 * pad, height: height - index * 2 * pad };
    const children = part.mark?.kind === "children" ? nestChildrenSvg(box) : "";
    const hint = part.mark && part.mark.kind !== "children" ? svgTag("g", { class: "xp-hint-mark", "data-hint": part.id }, nestMarkSvg(part, box, outer)) : "";
    outer = box;
    return svgTag("g", { class: "xp-part", "data-part": part.id },
      svgTag("rect", { class: "xp-face", x: box.x, y: box.y, width: box.width, height: box.height, rx: 2 }) +
      children +
      motifSvg(part, `translate(${box.x + box.width - 40},${box.y + 8}) scale(.28)`) +
      nameText(box.x + NAME_PAD, box.y + 20, part.name, "start", box.width - NAME_PAD - (hasMotif(part) ? NEST_MOTIF_SPACE : NAME_PAD))) + hint;
  });
  return { viewBox: `0 0 ${view[0]} ${view[1]}`, body: context + boxes.join("") };
}

function freeSvg(scene) {
  return { viewBox: `0 0 ${scene.size.width} ${scene.size.height}`, body: scene.draw };
}

const SCENE_DRAWERS = { layers: layersSvg, flow: flowSvg, nest: nestSvg, free: freeSvg };

function sceneSvg(scene) {
  const { viewBox, body } = SCENE_DRAWERS[scene.shape](scene);
  const width = Number(viewBox.split(" ")[2]);
  return `<svg class="xp-svg" viewBox="${viewBox}" style="--xp-max-w: ${round(width * EXPLAIN_MAX_SCALE)}px; --xp-min-w: ${round(width * EXPLAIN_MIN_SCALE)}px" role="img" aria-label="${escapeText(scene.title)}">${body}</svg>`;
}

function explainStepAfter(step, action, total) {
  const last = total - 1;
  if (action === "next" || action === "ArrowRight") {
    return Math.min(step + 1, last);
  }
  if (action === "back" || action === "ArrowLeft") {
    return Math.max(step - 1, 0);
  }
  if (action === "Home") {
    return 0;
  }
  if (action === "End") {
    return last;
  }
  return null;
}

function explainCount(step, total) {
  return `${Math.max(step + 1, 0)} / ${total}`;
}

function explainCaption(scene, step, finished) {
  const part = scene.parts[step];
  if (!part) {
    return "";
  }
  const deeper = scene.parts.some((candidate) => candidate.deeper);
  const more = scene.parts.some((candidate) => candidate.detail);
  const words = deeper ? "Click a part to open it." : more ? "Click a part for more." : "";
  const hint = finished && words !== "" ? ` <span class="xp-hint">${words}</span>` : "";
  return `<b>${escapeText(part.name)}</b> ${part.note}${hint}`;
}

function explainDetail(part) {
  if (!part.detail && !part.deeper) {
    return "";
  }
  const body = part.detail ? `<div class="xp-detail-body text">${part.detail}</div>` : "";
  const deeper = part.deeper ? `<button class="btn xp-deeper" data-xp="deeper"><span class="text">Go deeper: ${escapeText(part.deeper.title)}</span> <span aria-hidden="true">›</span></button>` : "";
  return body + deeper;
}

function explainCrumbs(trail) {
  return trail
    .map((scene, index) => {
      const current = index === trail.length - 1;
      const crumb = `<button class="xp-crumb text" data-level="${index}"${current ? ' aria-current="true" disabled' : ""}>${escapeText(scene.title)}</button>`;
      return index === 0 ? crumb : `<span class="l-media" style="--gap: var(--s2); --align: baseline"><span class="xp-sep" aria-hidden="true">›</span>${crumb}</span>`;
    })
    .join("");
}

function explainPrintList(scene) {
  const items = scene.parts.map((part) => {
    const deeper = part.deeper ? explainPrintList(part.deeper) : "";
    return `<li><b>${escapeText(part.name)}</b> ${part.note}${part.detail ? `<div class="text">${part.detail}</div>` : ""}${deeper}</li>`;
  });
  return `<ol class="xp-print-list text">${items.join("")}</ol>`;
}

function renderExplainBlock(block) {
  const scene = block.scene;
  return `<div class="xp l-stack" style="--gap: 0" tabindex="0" role="group" aria-roledescription="explainer" aria-label="${escapeText(scene.title)}" data-scene="${escapeText(JSON.stringify(scene))}">` +
    `<header class="l-split" style="--gap: var(--s3)"><nav class="xp-crumbs l-row" style="--gap: var(--s2)" aria-label="Explainer levels"><span class="xp-crumb text" aria-current="true">${escapeText(scene.title)}</span></nav>` +
    '<div class="xp-controls l-row">' +
    `<button class="btn icon" data-xp="back" aria-label="Previous part">${BACK_ICON}</button>` +
    `<button class="btn icon" data-xp="play" aria-label="Play">${PLAY_ICON}</button>` +
    `<button class="btn icon" data-xp="next" aria-label="Next part">${NEXT_ICON}</button>` +
    `<span class="label xp-count">${explainCount(-1, scene.parts.length)}</span></div></header>` +
    '<div class="xp-stage"></div><p class="xp-caption text" aria-live="polite"></p><div class="xp-detail l-stack" style="--gap: var(--s3)" hidden></div>' +
    `${explainPrintList(scene)}</div>`;
}

function explainKeyIgnored(event) {
  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
    return true;
  }
  return (event.key === " " || event.key === "Enter") && event.target.closest("button, a") !== null;
}

function explainInView(entries) {
  return entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= EXPLAIN_VISIBLE_SHARE);
}

function centeredScrollLeft(part, stage) {
  const centre = part.left - stage.left + stage.scrollLeft + part.width / 2;
  return Math.max(0, Math.min(centre - stage.clientWidth / 2, stage.scrollWidth - stage.clientWidth));
}

function pageScrollDelta(part, visible) {
  const fits = part.bottom - part.top <= visible.bottom - visible.top;
  if (part.top < visible.top || (!fits && part.top > visible.top)) {
    return part.top - visible.top;
  }
  return Math.max(0, part.bottom - visible.bottom);
}

function hydrateExplain(root) {
  root.querySelectorAll(".xp[data-scene]").forEach((element) => hydrateExplainOne(element));
}

function hydrateExplainOne(element) {
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stage = element.querySelector(".xp-stage");
  const caption = element.querySelector(".xp-caption");
  const detail = element.querySelector(".xp-detail");
  const crumbs = element.querySelector(".xp-crumbs");
  const count = element.querySelector(".xp-count");
  const playButton = element.querySelector('[data-xp="play"]');
  const controls = element.querySelector(".xp-controls");
  const trail = [JSON.parse(element.dataset.scene)];
  const openedFrom = [];
  let step = -1;
  let opened = false;
  let timer = null;
  let pending = null;

  const scene = () => trail[trail.length - 1];
  const total = () => scene().parts.length;

  function paint() {
    count.textContent = explainCount(step, total());
    const finished = step >= total() - 1;
    playButton.innerHTML = timer ? PAUSE_ICON : finished ? REPLAY_ICON : PLAY_ICON;
    playButton.setAttribute("aria-label", timer ? "Pause" : finished ? "Replay" : "Play");
  }

  function show(index, open) {
    step = index;
    const active = scene().parts[index];
    stage.querySelectorAll("[data-part]").forEach((node) => {
      const at = scene().parts.findIndex((part) => part.id === node.dataset.part);
      node.classList.toggle("on", at === index);
      node.classList.toggle("seen", at < index);
      node.classList.toggle("dim", index >= 0 && at !== index);
    });
    stage.querySelectorAll("[data-hint]").forEach((node) => node.classList.toggle("on", node.dataset.hint === active?.id));
    stage.querySelectorAll(".xp-edge").forEach((edge) => {
      const at = scene().parts.findIndex((part) => part.id === edge.dataset.to);
      edge.classList.toggle("live", at === index);
      edge.classList.toggle("seen", at < index);
    });
    caption.innerHTML = explainCaption(scene(), index, index === total() - 1 && !open && !timer);
    caption.classList.remove("swap");
    void caption.offsetWidth;
    caption.classList.add("swap");
    opened = Boolean(open && active);
    const panel = opened ? explainDetail(active) : "";
    detail.innerHTML = panel;
    detail.hidden = panel === "";
    paint();
  }

  function visiblePage() {
    const sticky = getComputedStyle(controls).position === "sticky";
    const nav = document.querySelector("nav.top")?.offsetHeight ?? 0;
    return { top: nav + EXPLAIN_PAGE_MARGIN, bottom: innerHeight - (sticky ? controls.offsetHeight : 0) - EXPLAIN_PAGE_MARGIN };
  }

  function centrePart() {
    const node = stage.querySelector("[data-part].on");
    if (!node) {
      return null;
    }
    const box = node.getBoundingClientRect();
    const { left } = stage.getBoundingClientRect();
    const { scrollLeft, scrollWidth, clientWidth } = stage;
    stage.scrollTo({ left: centeredScrollLeft(box, { left, scrollLeft, scrollWidth, clientWidth }), behavior: reduced ? "auto" : "smooth" });
    return box;
  }

  function revealPart() {
    const box = centrePart();
    const delta = box ? pageScrollDelta(box, visiblePage()) : 0;
    if (delta !== 0) {
      scrollBy({ top: delta, behavior: reduced ? "auto" : "smooth" });
    }
  }

  function stop() {
    clearInterval(timer);
    clearTimeout(pending);
    timer = null;
    pending = null;
    paint();
  }

  function play() {
    if (timer) {
      stop();
      return;
    }
    clearTimeout(pending);
    if (step >= total() - 1) {
      show(-1, false);
    }
    const tick = () => {
      if (step >= total() - 1) {
        stop();
        show(step, false);
        return;
      }
      show(step + 1, false);
      centrePart();
    };
    timer = setInterval(tick, reduced ? EXPLAIN_STEP_MS * 1.5 : EXPLAIN_STEP_MS);
    tick();
  }

  function build(direction) {
    const hadFocus = element.contains(document.activeElement);
    stage.innerHTML = sceneSvg(scene());
    fitExplainNames(stage);
    stage.dataset.shape = scene().shape;
    stage.classList.remove("in", "deeper", "shallower");
    void stage.offsetWidth;
    stage.classList.add("in", direction);
    element.classList.remove("explode");
    crumbs.innerHTML = explainCrumbs(trail);
    step = -1;
    opened = false;
    detail.hidden = true;
    caption.innerHTML = "";
    paint();
    if (hadFocus) {
      element.focus({ preventScroll: true });
    }
    requestAnimationFrame(() => requestAnimationFrame(() => element.classList.add("explode")));
  }

  function descend(part) {
    stop();
    openedFrom.push(step);
    trail.push(part.deeper);
    build("deeper");
    pending = setTimeout(play, reduced ? 0 : EXPLAIN_DEEPER_MS);
  }

  function climb(level) {
    stop();
    const from = openedFrom[level];
    openedFrom.length = level;
    trail.length = level + 1;
    build("shallower");
    show(from, true);
    revealPart();
  }

  element.addEventListener("click", (event) => {
    const control = event.target.closest("[data-xp], [data-level], [data-part]");
    if (!control) {
      return;
    }
    if (control.dataset.level !== undefined) {
      climb(Number(control.dataset.level));
      return;
    }
    if (control.dataset.part !== undefined) {
      stop();
      show(scene().parts.findIndex((part) => part.id === control.dataset.part), true);
      return;
    }
    const action = control.dataset.xp;
    if (action === "play") {
      play();
    } else if (action === "deeper") {
      descend(scene().parts[step]);
    } else {
      stop();
      show(explainStepAfter(step, action, total()), opened);
      revealPart();
    }
  });

  element.addEventListener("keydown", (event) => {
    if (explainKeyIgnored(event)) {
      return;
    }
    const next = explainStepAfter(step, event.key, total());
    if (next !== null) {
      stop();
      show(next, opened);
      revealPart();
    } else if (event.key === " ") {
      play();
    } else if (event.key === "Enter" && step >= 0) {
      const part = scene().parts[step];
      if (opened && part.deeper) {
        descend(part);
      } else {
        show(step, true);
      }
    } else if (event.key === "Escape" && trail.length > 1) {
      climb(trail.length - 2);
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  });

  build("deeper");
  document.fonts?.ready.then(() => fitExplainNames(stage));
  if (typeof IntersectionObserver === "function") {
    const watcher = new IntersectionObserver((entries) => {
      if (explainInView(entries)) {
        watcher.disconnect();
        pending = setTimeout(play, reduced ? 0 : EXPLAIN_START_MS);
      }
    }, { threshold: EXPLAIN_VISIBLE_SHARE });
    watcher.observe(element);
  }
}
