export const EXPLAIN_SHAPES = ["layers", "nest", "flow", "free"] as const;
export type ExplainShape = (typeof EXPLAIN_SHAPES)[number];

export const EXPLAIN_LOOKS = [
  "touch", "pixels", "merge", "mesh", "tree", "process", "frame", "queue", "storage", "network", "clock", "lock",
] as const;

export const EXPLAIN_MARKS = ["offset", "origin", "children"] as const;
export type ExplainMarkKind = (typeof EXPLAIN_MARKS)[number];

export const EXPLAIN_PART_COUNTS: Record<ExplainShape, { min: number; max: number }> = {
  layers: { min: 2, max: 6 },
  nest: { min: 2, max: 4 },
  flow: { min: 2, max: 5 },
  free: { min: 1, max: 8 },
};

export const DRAW_CLASSES = ["line", "fill", "dot", "faint", "strong", "label", "pulse", "blink", "slide", "fill-in", "ripple", "march"] as const;
export const MOTIF_SIZE = 100;
export const FREE_SIZE_LIMIT = { width: 800, height: 500 };

const TAGS = new Set(["g", "rect", "circle", "ellipse", "line", "polyline", "polygon", "path", "text", "tspan"]);
const TEXT_TAGS = new Set(["text", "tspan"]);
const NUMBER = /^-?\d+(\.\d+)?$/;
const PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]*$/;
const POINTS = /^[0-9.,\s-]*$/;
const TRANSFORM = /^\s*(?:(?:translate|scale|rotate)\(\s*-?\d*\.?\d+(?:(?:\s*,\s*|\s+)-?\d*\.?\d+){0,2}\s*\)\s*)+$/;
const TRANSFORM_LIMIT = 200;
const STAGGER = /^--i\s*:\s*\d{1,2}\s*;?$/;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const NUMERIC_ATTRIBUTES = new Set(["x", "y", "width", "height", "rx", "ry", "cx", "cy", "r", "x1", "y1", "x2", "y2", "dx", "dy"]);
const TOKEN = /<!--[\s\S]*?-->|<\/?([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+\s*=\s*"[^"]*")*)\s*(\/?)>|([^<]+)|(<)/g;
const ATTRIBUTE = /([^\s=]+)\s*=\s*"([^"]*)"/g;
const TEXT_CONTENT = /^([^&<>]|&(amp|lt|gt|quot);)*$/;

export class DrawError extends Error {
  readonly offset: number;

  constructor(message: string, offset: number) {
    super(message);
    this.offset = offset;
  }
}

export interface DrawReport {
  svg: string;
  parts: Set<string>;
  hints: Set<string>;
}

export function checkDrawing(source: string): DrawReport {
  const parts = new Set<string>();
  const hints = new Set<string>();
  const open: { tag: string; part: boolean }[] = [];
  const output: string[] = [];
  for (const token of source.matchAll(TOKEN)) {
    const [whole, name, attributes = "", selfClosing, text, stray] = token;
    const at = lineOf(source, token.index);
    if (whole.startsWith("<!--")) {
      continue;
    }
    if (stray !== undefined) {
      throw new DrawError("a tag the drawing cannot read; quote every attribute with double quotes, and write &lt; for < in text", at);
    }
    if (text !== undefined) {
      if (text.trim() === "") {
        continue;
      }
      if (!TEXT_TAGS.has(open.at(-1)?.tag ?? "")) {
        throw new DrawError(`text "${text.trim()}" must sit inside <text>`, at);
      }
      if (!TEXT_CONTENT.test(text)) {
        throw new DrawError("text may hold &amp; &lt; &gt; &quot; and no other entity", at);
      }
      output.push(text);
      continue;
    }
    const tag = (name ?? "").toLowerCase();
    if (!TAGS.has(tag)) {
      throw new DrawError(`<${name}> is not allowed; use ${[...TAGS].join(", ")}`, at);
    }
    if (whole.startsWith("</")) {
      if (open.pop()?.tag !== tag) {
        throw new DrawError(`</${tag}> closes a tag that is not open`, at);
      }
      output.push(`</${tag}>`);
      continue;
    }
    const pairs = [...attributes.matchAll(ATTRIBUTE)].map(([, key = "", value = ""]) => [key.toLowerCase(), value] as const);
    const isPart = pairs.some(([key]) => key === "data-part");
    if (isPart && open.some((entry) => entry.part)) {
      throw new DrawError("a data-part cannot sit inside another data-part; draw the parts side by side", at);
    }
    const slides = pairs.some(([key, value]) => key === "class" && value.split(/\s+/).includes("slide"));
    if (slides && pairs.some(([key]) => key === "transform")) {
      throw new DrawError("slide moves the element itself; put the transform on a <g> around it", at);
    }
    const checked = pairs.map(([key, value]) => checkedAttribute(tag, key, value, at, parts, hints));
    output.push(`<${tag}${checked.join("")}${selfClosing ? "/" : ""}>`);
    if (!selfClosing) {
      open.push({ tag, part: isPart });
    }
  }
  if (open.length > 0) {
    throw new DrawError(`<${open.at(-1)?.tag}> is never closed`, lineOf(source, source.length));
  }
  return { svg: output.join(""), parts, hints };
}

function checkedAttribute(tag: string, key: string, value: string, at: number, parts: Set<string>, hints: Set<string>): string {
  const name = key.toLowerCase();
  if (NUMERIC_ATTRIBUTES.has(name)) {
    if (!NUMBER.test(value.trim())) {
      throw new DrawError(`${name}="${value}" must be a number`, at);
    }
    return ` ${name}="${value.trim()}"`;
  }
  if (name === "d" || name === "points") {
    if (!(name === "d" ? PATH_DATA : POINTS).test(value)) {
      throw new DrawError(`${name}="${value}" may hold only numbers${name === "d" ? " and path commands" : ""}`, at);
    }
    return ` ${name}="${value.trim()}"`;
  }
  if (name === "transform") {
    if (value.length > TRANSFORM_LIMIT || !TRANSFORM.test(value)) {
      throw new DrawError(`transform="${value}" may use translate, scale and rotate with numbers`, at);
    }
    return ` transform="${value.trim()}"`;
  }
  if (name === "text-anchor") {
    if (!["start", "middle", "end"].includes(value)) {
      throw new DrawError(`text-anchor must be start, middle or end, found "${value}"`, at);
    }
    return ` text-anchor="${value}"`;
  }
  if (name === "style") {
    if (!STAGGER.test(value.trim())) {
      throw new DrawError(`style may only set the stagger, as style="--i: 3"`, at);
    }
    return ` style="${value.trim()}"`;
  }
  if (name === "class") {
    const classes = value.trim().split(/\s+/).filter(Boolean);
    const unknown = classes.find((candidate) => !(DRAW_CLASSES as readonly string[]).includes(candidate));
    if (unknown !== undefined) {
      throw new DrawError(`class "${unknown}" is not one of ${DRAW_CLASSES.join(", ")}`, at);
    }
    if (classes.includes("ripple") && tag !== "circle") {
      throw new DrawError("ripple works only on a <circle>", at);
    }
    return ` class="${classes.map((candidate) => `x-${candidate}`).join(" ")}"`;
  }
  if (name === "data-part" || name === "data-hint") {
    if (!ID.test(value)) {
      throw new DrawError(`${name}="${value}" must be a part id such as "render-server"`, at);
    }
    (name === "data-part" ? parts : hints).add(value);
    return ` ${name}="${value}"`;
  }
  throw new DrawError(`${key} is not allowed; colours come from class, and fill, stroke and events are refused`, at);
}

function lineOf(source: string, offset: number): number {
  return source.slice(0, offset).split("\n").length - 1;
}
