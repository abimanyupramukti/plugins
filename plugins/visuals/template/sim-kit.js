const SVG_NS = "http://www.w3.org/2000/svg";
const ISO_X = Math.cos(Math.PI / 6);
const ISO_Y = 0.5;
const SIM_LOOKS = ["outline", "solid", "shade", "dash", "bold", "ink", "code", "sheer", "mark"];

function simClamp(value) {
  return Math.max(0, Math.min(1, value));
}

function simEase(value) {
  const t = simClamp(value);
  return t * t * (3 - 2 * t);
}

function simMix(from, to, amount) {
  return from + (to - from) * amount;
}

function simIso(centreX, centreY) {
  return (x, y, z = 0) => [centreX + (x - y) * ISO_X, centreY + (x + y) * ISO_Y - z];
}

function simFaces(project, { x, y, z = 0, width, depth, height = 0 }) {
  const top = z + height;
  const [right, front] = [x + width, y + depth];
  return {
    top: [project(x, y, top), project(right, y, top), project(right, front, top), project(x, front, top)],
    left: [project(x, front, top), project(right, front, top), project(right, front, z), project(x, front, z)],
    right: [project(right, y, top), project(right, front, top), project(right, front, z), project(right, y, z)],
  };
}

function simPoints(points) {
  return points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

function simLook(look) {
  const words = look.split(" ").filter(Boolean);
  const unknown = words.find((word) => !SIM_LOOKS.includes(word));
  if (unknown) {
    throw new Error(`"${unknown}" is not a look; use ${SIM_LOOKS.join(", ")}`);
  }
  return words.map((word) => `sim-${word}`).join(" ");
}

function createSimKit(svg) {
  const node = (tag, attributes, parent) => {
    const element = svg.ownerDocument.createElementNS(SVG_NS, tag);
    Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, String(value)));
    parent.append(element);
    return element;
  };
  const kit = {
    svg,
    clamp: simClamp,
    ease: simEase,
    mix: simMix,
    iso: simIso,
    faces: simFaces,
    group(parent, part = "", look = "") {
      return node("g", { class: simLook(look), ...(part ? { "data-part": part } : {}) }, parent);
    },
    shape(parent, points, look = "outline") {
      return node("polygon", { class: `sim-shape ${simLook(look)}`, points: simPoints(points) }, parent);
    },
    line(parent, points, look = "") {
      return node("polyline", { class: `sim-line ${simLook(look)}`, points: simPoints(points) }, parent);
    },
    dot(parent, [cx, cy], radius = 2) {
      return node("circle", { class: "sim-shape sim-solid", cx, cy, r: radius }, parent);
    },
    box(parent, project, bounds) {
      const faces = simFaces(project, bounds);
      const face = (side) => node("polygon", { class: `sim-${side}`, points: simPoints(faces[side]) }, parent);
      return { left: face("left"), right: face("right"), top: face("top") };
    },
    reshape(box, project, bounds) {
      const faces = simFaces(project, bounds);
      Object.keys(faces).forEach((side) => box[side].setAttribute("points", simPoints(faces[side])));
    },
    points(element, points) {
      element.setAttribute("points", simPoints(points));
    },
    text(parent, [x, y], words, { look = "", anchor = "start" } = {}) {
      const element = node("text", { class: simLook(look), x, y, "text-anchor": anchor }, parent);
      element.textContent = words;
      return element;
    },
    flatText(parent, project, [x, y, z = 0], words, look = "") {
      const [left, top] = project(x, y, z);
      const element = node("text", { class: simLook(look), transform: `matrix(${ISO_X} ${ISO_Y} ${-ISO_X} ${ISO_Y} ${left} ${top})` }, parent);
      element.textContent = words;
      return element;
    },
    callout(parent, from, to, words, look = "") {
      kit.line(parent, [from, to], look);
      kit.dot(parent, from);
      return kit.text(parent, [to[0] + 6, to[1] + 4], words, { look });
    },
    write(element, words) {
      element.textContent = words;
    },
    move(element, x, y) {
      element.setAttribute("transform", `translate(${x} ${y})`);
    },
    fade(element, amount) {
      element.setAttribute("opacity", String(simClamp(amount)));
      element.classList.toggle("sim-gone", !(amount > 0));
    },
    dim(element, on) {
      element.classList.toggle("sim-dim", on);
    },
    show(element, on) {
      element.classList.toggle("sim-absent", !on);
    },
    mark(element, on) {
      element.classList.toggle("sim-waiting", !on);
    },
    clear(element) {
      element.replaceChildren();
    },
  };
  return kit;
}
