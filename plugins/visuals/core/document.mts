import { DiagramError, renderDiagram } from "./diagram.mts";
import {
  DrawError,
  EXPLAIN_LOOKS,
  EXPLAIN_MARKS,
  EXPLAIN_PART_COUNTS,
  EXPLAIN_SHAPES,
  type ExplainMarkKind,
  type ExplainShape,
  FREE_SIZE_LIMIT,
  checkDrawing,
} from "./explain-svg.mts";
import { SHELL_LANGUAGES, highlightCode, parseLineRanges } from "./highlight.mts";
import {
  DocumentError,
  type CiteSource,
  type ImageAsset,
  type InlineContext,
  type PartWord,
  type Resolvers,
  type SourceLine,
  plainText,
  renderInline,
  renderProse,
  slugify,
  splitCells,
  splitLabel,
  withoutCodeSpans,
} from "./markdown.mts";
import { BRIEF_SIZE, splitBriefPoint } from "./page-brief.mts";
import { isSingleEmoji } from "./page-emoji.mts";
import { type SimRehearsal, rehearseScene } from "./sim-scene.mts";

export { DocumentError } from "./markdown.mts";
export type { AssetType, CiteSource, ImageAsset, Resolvers } from "./markdown.mts";

export const DOCUMENT_KINDS = ["lesson", "reference", "index", "evidence", "decision", "note"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const BLOCK_TYPES = [
  "prose", "code", "mermaid", "quiz", "gallery", "diff-images", "callout", "steps", "predict", "terms", "compare", "sources", "next",
  "options", "evidence", "course", "details", "quote", "explain", "sim",
] as const;

export type EvidenceStatus = "done" | "fail" | "ask" | "todo" | "blocked";
export type OptionStatus = "chosen" | "rejected" | "open";
export type CalloutVariant = "note" | "important" | "warn" | "win";
export type CellTone = "yes" | "no" | null;

export interface QuizQuestion {
  prompt: string;
  options: { key: string; html: string }[];
  answer: string;
  feedback: string;
}

export interface GalleryImage extends ImageAsset {
  caption: string;
}

export interface Step {
  predict: boolean;
  blocks: Block[];
}

export interface CourseItem {
  id: string;
  number: number | null;
  title: string;
  status: string;
  minutes: number | null;
  href: string;
}

export interface ExplainMark {
  kind: ExplainMarkKind;
  labels: string[];
}

export interface ExplainPart {
  id: string;
  name: string;
  note: string;
  detail: string | null;
  look: string | null;
  draw: string | null;
  mark: ExplainMark | null;
  deeper: ExplainScene | null;
}

export interface ExplainScene {
  id: string | null;
  title: string;
  shape: ExplainShape;
  context: string | null;
  size: { width: number; height: number } | null;
  draw: string | null;
  parts: ExplainPart[];
}

export interface SimQuestion {
  html: string;
  options: { key: string; text: string }[];
  answer: string;
  truth: string;
  after: number;
  explain: string;
}

export interface Sim {
  title: string;
  scene: string | null;
  size: { width: number; height: number };
  text: string;
  modes: { id: string; label: string }[];
  reads: string[];
  question: SimQuestion | null;
}

export type Block =
  | { type: "prose"; html: string }
  | { type: "code"; language: string; title: string | null; shell: boolean; html: string; raw: string }
  | { type: "mermaid"; svg: string }
  | { type: "quiz"; title: string | null; offset: number; last: boolean; questions: QuizQuestion[] }
  | { type: "gallery"; images: GalleryImage[] }
  | { type: "diff-images"; images: [GalleryImage, GalleryImage] }
  | { type: "callout"; variant: CalloutVariant; blocks: Block[] }
  | { type: "steps"; steps: Step[] }
  | { type: "predict"; question: string; answer: string }
  | { type: "terms"; header: string[]; rows: string[][] }
  | { type: "compare"; header: string[]; rows: { tone: CellTone; html: string }[][] }
  | { type: "sources"; sources: CiteSource[] }
  | { type: "next"; rows: { label: string; html: string; prompt: string | null }[] }
  | { type: "options"; options: { title: string; status: OptionStatus; reason: string }[] }
  | { type: "evidence"; rows: { claim: string; status: EvidenceStatus; proof: string | null; output: string | null; image: GalleryImage | null }[] }
  | { type: "course"; groups: { title: string; items: CourseItem[] }[] }
  | { type: "details"; summary: string; blocks: Block[] }
  | { type: "quote"; html: string; source: string | null }
  | { type: "explain"; scene: ExplainScene }
  | { type: "sim"; sim: Sim };

export interface Cell {
  title: string | null;
  titleHtml: string | null;
  label: string | null;
  beside: boolean;
  wide: boolean;
  blocks: Block[];
}

export interface Band {
  id: string;
  title: string;
  titleHtml: string;
  label: string | null;
  cells: Cell[];
}

export interface DocumentHeader {
  kind: DocumentKind;
  id: string;
  title: string;
  course: string | null;
  number: number | null;
  minutes: number | null;
  meta: Record<string, string | string[]>;
}

export interface ParsedDocument extends DocumentHeader {
  lede: string;
  intro: Block[];
  bands: Band[];
  sources: CiteSource[];
  warnings: string[];
}

type Item =
  | { kind: "prose"; lines: SourceLine[] }
  | { kind: "fence"; info: string; body: SourceLine[]; line: number }
  | { kind: "heading"; level: number; text: string; line: number };

interface ParseContext extends InlineContext {
  promptOrigin: string;
  sourcesBlocks: Extract<Block, { type: "sources" }>[];
  quizBlocks: Extract<Block, { type: "quiz" }>[];
  explainScenes: { scene: ExplainScene; line: number; links: { part: ExplainPart; id: string; line: number }[] }[];
}

interface Field {
  key: string;
  lines: string[];
  line: number;
}

interface FieldRecord {
  line: number;
  fields: Field[];
}

const IDENTITY_RESOLVERS: Resolvers = { image: (source) => ({ thumb: source, original: source, type: "image" }), documentLink: (href) => href, scene: () => null };
const FENCE = /^\s*(`{3,}|~{3,})\s*(.*)$/;
const HEADING = /^(#{1,6})\s+(.*?)\s*$/;
const CODE_NAME = /^([A-Za-z_]\w*)(?:\(.*\))?$/;
const CASE_SENSITIVE_NAME = /^(?=.*[a-z]).+[A-Z_]/;
const IDENTIFIERS = /[A-Za-z_]\w*/g;
const KEY_VALUE = /^([^\s:][^:]*?)\s*:\s*(.*)$/;
const IMAGE_LINE = /^!\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))+)\)\s*$/;
const PROMPT_VALUE = /^prompt:(.*)$/i;
const STEP_START = /^(?:[-*]|\d+[.)])\s+(.*)$/;
const EVIDENCE_STATUSES: readonly string[] = ["done", "fail", "ask", "todo", "blocked"];
const OPTION_STATUSES: readonly string[] = ["chosen", "rejected", "open"];
const CALLOUT_VARIANTS: readonly string[] = ["note", "important", "warn", "win"];
const VERDICTS: readonly string[] = ["pass", "fail", "mixed"];
const DECISION_STATUSES: readonly string[] = ["proposed", "accepted", "rejected", "superseded"];
const COURSE_STATUSES: readonly string[] = ["ready", "planned"];
const BLOCK_VALUE = "|";
const CODE_OPTION = /(\w+)=(?:"([^"]*)"|(\S+))/g;
const EXPLAIN_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const EXPLAIN_SIZE = /^(\d+)\s*x\s*(\d+)$/;
const SIM_KEYS: readonly string[] = ["title", "scene", "size", "text", "modes", "reads", "question", "answer", "truth", "after", "explain"];
const SIM_QUESTION_KEYS: readonly string[] = ["answer", "truth", "after", "explain"];
const SIM_MODE = /^([a-z0-9-]+)\s*=\s*(.+)$/;
const OPTION_KEY = /^[a-d]$/i;
const SIM_SIZE_LIMIT = { min: 200, max: 800 };
const SIM_READS_LIMIT = 3;
const EXPLAIN_NOTE_WORDS = 16;
const EXPLAIN_DETAIL_WORDS = 60;

export function readDocumentHeader(text: string): DocumentHeader | null {
  const lines = toLines(text);
  if (lines[0]?.text.trim() !== "---") {
    return null;
  }
  const end = lines.findIndex((line, index) => index > 0 && line.text.trim() === "---");
  if (end === -1 || !lines.slice(1, end).some((line) => /^kind\s*:/.test(line.text))) {
    return null;
  }
  return buildHeader(parseFrontmatter(lines.slice(1, end)), 1);
}

export function lacksKind(text: string): boolean {
  try {
    return readDocumentHeader(text) === null;
  } catch (error) {
    if (error instanceof DocumentError) {
      return false;
    }
    throw error;
  }
}

export function documentHeaderOrNull(text: string): DocumentHeader | null {
  try {
    return readDocumentHeader(text);
  } catch (error) {
    if (error instanceof DocumentError) {
      return null;
    }
    throw error;
  }
}

export function parseDocument(text: string, resolvers: Resolvers = IDENTITY_RESOLVERS, sourcePath: string | null = null): ParsedDocument | null {
  const header = readDocumentHeader(text);
  if (!header) {
    return null;
  }
  const lines = toLines(text);
  const bodyStart = lines.findIndex((line, index) => index > 0 && line.text.trim() === "---") + 1;
  const promptOrigin = `I'm reading "${header.title}"${sourcePath === null ? "" : ` (${sourcePath})`}.`;
  const context: ParseContext = { promptOrigin, resolvers, sources: [], warnings: [], codeSpans: [], sourcesBlocks: [], quizBlocks: [], explainScenes: [] };
  return { ...header, ...parseContent(lines.slice(bodyStart), context), warnings: context.warnings };
}

export function parseSections(lines: SourceLine[], options: { resolvers: Resolvers; promptOrigin: string; reservedIds: string[] }): { bands: Band[]; warnings: string[] } {
  const context: ParseContext = { promptOrigin: options.promptOrigin, resolvers: options.resolvers, sources: [], warnings: [], codeSpans: [], sourcesBlocks: [], quizBlocks: [], explainScenes: [] };
  return { bands: parseContent(lines, context, options.reservedIds).bands, warnings: context.warnings };
}

function parseContent(lines: SourceLine[], context: ParseContext, reservedIds: string[] = []): Pick<ParsedDocument, "lede" | "intro" | "bands" | "sources"> {
  const body = parseBody(lines, context, reservedIds);
  const nested = linkExplainScenes(context.explainScenes);
  const { lede, intro, bands } = withoutNestedScenes(body, nested);
  const sources = uniqueSources(context.sources);
  for (const block of context.sourcesBlocks) {
    block.sources = sources;
  }
  markQuizPositions(context.quizBlocks);
  warnAboutPlainCodeNames(lines, context);
  return { lede, intro, bands, sources };
}

function warnAboutPlainCodeNames(lines: SourceLine[], context: ParseContext): void {
  const codeNames = new Set((context.codeSpans ?? []).flatMap((code) => {
    const name = CODE_NAME.exec(code)?.[1];
    return name && CASE_SENSITIVE_NAME.test(name) ? [name] : [];
  }));
  for (const item of scanItems(lines)) {
    if (item.kind !== "heading" || item.level === 1) {
      continue;
    }
    const plainNames = new Set((plainText(withoutCodeSpans(item.text)).match(IDENTIFIERS) ?? []).filter((word) => codeNames.has(word)));
    for (const name of plainNames) {
      context.warnings.push(`line ${item.line}: heading writes ${name} as plain text, which shows in capitals; write \`${name}\``);
    }
  }
}

function markQuizPositions(quizBlocks: Extract<Block, { type: "quiz" }>[]): void {
  let offset = 0;
  for (const block of quizBlocks) {
    block.offset = offset;
    offset += block.questions.length;
  }
  const final = quizBlocks.at(-1);
  if (final) {
    final.last = true;
  }
}

function toLines(text: string): SourceLine[] {
  return text.split(/\r?\n/).map((line, index) => ({ text: line, number: index + 1 }));
}

function parseFrontmatter(lines: SourceLine[]): Map<string, { value: string | string[]; line: number }> {
  const fields = new Map<string, { value: string | string[]; line: number }>();
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line || line.text.trim() === "" || line.text.trim().startsWith("#")) {
      continue;
    }
    const match = /^([A-Za-z][\w-]*)\s*:\s*(.*)$/.exec(line.text);
    if (!match?.[1]) {
      throw new DocumentError(`frontmatter line "${line.text.trim()}" is not "key: value"`, line.number);
    }
    const raw = (match[2] ?? "").trim();
    if (raw === "") {
      const items: string[] = [];
      while (lines[index + 1] && /^\s*-\s+/.test(lines[index + 1]?.text ?? "")) {
        index += 1;
        items.push(unquote((lines[index]?.text ?? "").replace(/^\s*-\s+/, "")));
      }
      fields.set(match[1], { value: items.length > 0 ? items : "", line: line.number });
    } else if (raw.startsWith("[") && raw.endsWith("]")) {
      fields.set(match[1], { value: raw.slice(1, -1).split(",").map(unquote).filter(Boolean), line: line.number });
    } else {
      fields.set(match[1], { value: unquote(raw), line: line.number });
    }
  }
  return fields;
}

function buildHeader(fields: Map<string, { value: string | string[]; line: number }>, firstLine: number): DocumentHeader {
  const text = (key: string): string | null => {
    const value = fields.get(key)?.value;
    return typeof value === "string" && value !== "" ? value : null;
  };
  const number = (key: string): number | null => {
    const value = text(key);
    if (value === null) {
      return null;
    }
    if (!/^\d+(\.\d+)?$/.test(value)) {
      throw new DocumentError(`${key} must be a number, found "${value}"`, fields.get(key)?.line ?? firstLine);
    }
    return Number(value);
  };
  const oneOf = (key: string, allowed: readonly string[]) => {
    const value = text(key);
    if (value !== null && !allowed.includes(value)) {
      throw new DocumentError(`${key} must be one of ${allowed.join(", ")}, found "${value}"`, fields.get(key)?.line ?? firstLine);
    }
  };
  const kind = text("kind");
  if (!kind || !(DOCUMENT_KINDS as readonly string[]).includes(kind)) {
    throw new DocumentError(`kind must be one of ${DOCUMENT_KINDS.join(", ")}, found "${kind ?? ""}"`, fields.get("kind")?.line ?? firstLine);
  }
  const id = text("id");
  const title = text("title");
  if (!id || !title) {
    throw new DocumentError(`frontmatter needs ${!id ? "id" : "title"}`, firstLine);
  }
  const emoji = fields.get("emoji");
  if (emoji && emoji.value !== "" && !(typeof emoji.value === "string" && isSingleEmoji(emoji.value))) {
    throw new DocumentError(`emoji must be one emoji, found "${emoji.value}"`, emoji.line);
  }
  const brief = fields.get("brief");
  if (brief && brief.value !== "" && !(Array.isArray(brief.value) && brief.value.length === BRIEF_SIZE && brief.value.every((point) => splitBriefPoint(point) !== null))) {
    throw new DocumentError(`brief must be a list of ${BRIEF_SIZE} points, each "Label: text"`, brief.line);
  }
  oneOf("verdict", VERDICTS);
  if (kind === "decision") {
    oneOf("status", DECISION_STATUSES);
  } else if (kind === "lesson" || kind === "reference") {
    oneOf("status", COURSE_STATUSES);
  }
  const known = new Set(["kind", "id", "title", "course", "number", "minutes"]);
  const meta = Object.fromEntries([...fields].filter(([key]) => !known.has(key)).map(([key, field]) => [key, field.value]));
  return { kind: kind as DocumentKind, id, title, course: text("course"), number: number("number"), minutes: number("minutes"), meta };
}

function unquote(value: string): string {
  const trimmed = value.trim();
  return /^(["']).*\1$/.test(trimmed) ? trimmed.slice(1, -1) : trimmed;
}

function parseBody(lines: SourceLine[], context: ParseContext, reservedIds: string[]): { lede: string; intro: Block[]; bands: Band[] } {
  const ledeLines: SourceLine[] = [];
  const intro: Block[] = [];
  const bands: Band[] = [];
  const usedIds = new Set<string>(["top", ...reservedIds]);
  let band: Band | null = null;
  let cell: Cell | null = null;

  for (const item of scanItems(lines)) {
    if (item.kind === "heading") {
      if (item.level === 1) {
        continue;
      }
      if (item.level === 2) {
        band = newBand(item.text, item.line, usedIds, context);
        bands.push(band);
        cell = null;
      } else if (item.level === 3 && band) {
        cell = newCell(item.text, item.line, context);
        band.cells.push(cell);
      } else {
        throw new DocumentError(item.level === 3 ? "a ### cell must sit inside a ## section" : "only #, ## and ### headings are supported", item.line);
      }
      continue;
    }
    if (!band) {
      if (item.kind === "fence") {
        if (isComponentFence(item)) {
          throw new DocumentError("put blocks inside a ## section; only prose and code may come before the first one", item.line);
        }
        intro.push(blockFromFence(item, context));
        continue;
      }
      ledeLines.push(...item.lines);
      const html = renderProse(item.lines, context);
      if (html !== "") {
        intro.push({ type: "prose", html });
      }
      continue;
    }
    if (item.kind === "prose") {
      const html = renderProse(item.lines, context);
      if (html !== "") {
        cell ??= addCell(band);
        cell.blocks.push({ type: "prose", html });
      }
      continue;
    }
    const block = blockFromFence(item, context);
    if (block.type === "quiz") {
      band.cells.push({ ...emptyCell(), wide: true, blocks: [block] });
      cell = null;
    } else {
      cell ??= addCell(band);
      cell.blocks.push(block);
    }
  }
  return { lede: renderProse(ledeLines, context), intro, bands };
}

function* scanItems(lines: SourceLine[]): Generator<Item> {
  let prose: SourceLine[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line) {
      continue;
    }
    const fence = FENCE.exec(line.text);
    if (fence?.[1]) {
      if (prose.length > 0) {
        yield { kind: "prose", lines: prose };
        prose = [];
      }
      const closing = new RegExp(`^\\s*${fence[1][0] === "`" ? "`" : "~"}{${fence[1].length},}\\s*$`);
      const close = lines.findIndex((candidate, at) => at > index && closing.test(candidate.text));
      if (close === -1) {
        throw new DocumentError("this code block is never closed", line.number);
      }
      yield { kind: "fence", info: (fence[2] ?? "").trim(), body: lines.slice(index + 1, close), line: line.number };
      index = close;
      continue;
    }
    if (line.text.trim().startsWith("<!--")) {
      while (index < lines.length && !(lines[index]?.text ?? "").includes("-->")) {
        index += 1;
      }
      continue;
    }
    const heading = HEADING.exec(line.text);
    if (heading?.[1]) {
      if (prose.length > 0) {
        yield { kind: "prose", lines: prose };
        prose = [];
      }
      yield { kind: "heading", level: heading[1].length, text: heading[2] ?? "", line: line.number };
      continue;
    }
    prose.push(line);
  }
  if (prose.length > 0) {
    yield { kind: "prose", lines: prose };
  }
}

function emptyCell(): Cell {
  return { title: null, titleHtml: null, label: null, beside: false, wide: false, blocks: [] };
}

function addCell(band: Band): Cell {
  const cell = emptyCell();
  band.cells.push(cell);
  return cell;
}

function newBand(heading: string, line: number, usedIds: Set<string>, context: ParseContext): Band {
  const [title, label] = splitLabel(heading);
  const base = slugify(title) || "section";
  let id = base;
  for (let copy = 2; usedIds.has(id); copy += 1) {
    id = `${base}-${copy}`;
  }
  usedIds.add(id);
  return { id, title: plainText(title), titleHtml: renderInline(title, context, line), label: label === null ? null : renderInline(label, context, line), cells: [] };
}

function newCell(heading: string, line: number, context: ParseContext): Cell {
  const beside = /\s\{beside\}\s*$/.test(heading);
  const [title, label] = splitLabel(heading.replace(/\s*\{beside\}\s*$/, ""));
  return { ...emptyCell(), title: plainText(title), titleHtml: renderInline(title, context, line), label: label === null ? null : renderInline(label, context, line), beside };
}

function nestedBlocks(lines: SourceLine[], context: ParseContext): Block[] {
  const blocks: Block[] = [];
  for (const item of scanItems(lines)) {
    if (item.kind === "heading") {
      throw new DocumentError("headings are not allowed inside a block", item.line);
    }
    if (item.kind === "prose") {
      const html = renderProse(item.lines, context);
      if (html !== "") {
        blocks.push({ type: "prose", html });
      }
      continue;
    }
    const block = blockFromFence(item, context);
    if (block.type === "quiz" || block.type === "steps" || block.type === "callout" || block.type === "explain") {
      throw new DocumentError(`${/^[aeiou]/.test(block.type) ? "an" : "a"} ${block.type} block cannot sit inside another block`, item.line);
    }
    blocks.push(block);
  }
  return blocks;
}

function isComponentFence(item: Extract<Item, { kind: "fence" }>): boolean {
  return (BLOCK_TYPES as readonly string[]).includes(/^\S*/.exec(item.info)?.[0] ?? "");
}

function blockFromFence(item: Extract<Item, { kind: "fence" }>, context: ParseContext): Block {
  const match = /^(\S+)\s*(.*)$/.exec(item.info);
  const type = match?.[1] ?? "";
  const rest = match?.[2] ?? "";
  switch (type) {
    case "mermaid":
      return mermaidBlock(item);
    case "quiz":
      return quizBlock(item, context);
    case "gallery":
      return { type: "gallery", images: imageLines(item, context) };
    case "diff-images":
      return diffImagesBlock(item, context);
    case "callout":
      return calloutBlock(item, rest, context);
    case "steps":
      return stepsBlock(item, context);
    case "predict":
      return predictBlock(item, context);
    case "terms":
      return termsBlock(item, context);
    case "compare":
      return compareBlock(item, context);
    case "sources": {
      const block: Extract<Block, { type: "sources" }> = { type: "sources", sources: [] };
      context.sourcesBlocks.push(block);
      return block;
    }
    case "next":
      return nextBlock(item, context);
    case "options":
      return optionsBlock(item, context);
    case "evidence":
      return evidenceBlock(item, context);
    case "details":
      return detailsBlock(item, context);
    case "quote":
      return quoteBlock(item, context);
    case "explain":
      return explainBlock(item, context);
    case "sim":
      return simBlock(item, context);
    default:
      return codeBlock(item, type, rest);
  }
}

function codeBlock(item: Extract<Item, { kind: "fence" }>, language: string, attributes: string): Block {
  let title: string | null = null;
  let marked = new Set<number>();
  const leftover = attributes.replace(CODE_OPTION, "").trim();
  if (leftover !== "") {
    throw new DocumentError(`"${leftover}" is not a code block option; write title="Name.swift" mark=3-5`, item.line);
  }
  for (const found of attributes.matchAll(CODE_OPTION)) {
    const value = found[2] ?? found[3] ?? "";
    if (found[1] === "title") {
      title = value;
    } else if (found[1] === "mark") {
      try {
        marked = parseLineRanges(value);
      } catch (error) {
        throw new DocumentError(`mark: ${error instanceof Error ? error.message : String(error)}`, item.line);
      }
    } else {
      throw new DocumentError(`unknown code block option "${found[1]}"; use title= or mark=`, item.line);
    }
  }
  const raw = item.body.map((line) => line.text).join("\n").replace(/\n+$/, "");
  const lineCount = raw === "" ? 0 : raw.split("\n").length;
  const beyond = [...marked].find((line) => line > lineCount);
  if (beyond !== undefined) {
    throw new DocumentError(`mark line ${beyond} is beyond the ${lineCount} lines of this block`, item.line);
  }
  const shell = SHELL_LANGUAGES.includes(language.toLowerCase());
  return { type: "code", language, title, shell, html: highlightCode(raw, language, marked), raw };
}

function mermaidBlock(item: Extract<Item, { kind: "fence" }>): Block {
  try {
    return { type: "mermaid", svg: renderDiagram(item.body.map((line) => line.text).join("\n")) };
  } catch (error) {
    if (error instanceof DiagramError) {
      throw new DocumentError(`mermaid: ${error.message}`, item.line + error.line);
    }
    throw error;
  }
}

function parseRecords(body: SourceLine[]): FieldRecord[] {
  const records: FieldRecord[] = [];
  let current: FieldRecord | null = null;
  const start = (line: number) => {
    current = { line, fields: [] };
    records.push(current);
  };
  for (const line of body) {
    if (line.text.trim() === "---") {
      current = null;
      continue;
    }
    if (line.text.trim() === "") {
      const open = current?.fields.at(-1);
      if (open && isBlockValue(open)) {
        open.lines.push("");
      }
      continue;
    }
    const indented = /^\s+/.test(line.text);
    const field = indented ? null : KEY_VALUE.exec(line.text);
    if (field?.[1]) {
      if (!current) {
        start(line.number);
      }
      current?.fields.push({ key: field[1], lines: [field[2] ?? ""], line: line.number });
    } else if (indented && current && current.fields.length > 0) {
      current.fields.at(-1)?.lines.push(line.text.replace(/^ {1,2}/, ""));
    } else {
      throw new DocumentError(`expected "key: value", found "${line.text.trim()}"`, line.number);
    }
  }
  return records;
}

function isBlockValue(candidate: Field): boolean {
  return candidate.lines[0]?.trim() === BLOCK_VALUE;
}

function field(record: FieldRecord, key: string): Field | undefined {
  return record.fields.find((candidate) => candidate.key.toLowerCase() === key);
}

function requiredText(record: FieldRecord, key: string, owner: string): string {
  const value = field(record, key)?.lines.join(" ").trim();
  if (!value) {
    throw new DocumentError(`${owner} has no ${key}`, record.line);
  }
  return value;
}

function optionalText(record: FieldRecord, key: string): string | null {
  return field(record, key)?.lines.join(" ").trim() || null;
}

function rejectUnknownKeys(record: FieldRecord, allowed: (key: string) => boolean, owner: string): void {
  const unknown = record.fields.find((candidate) => !allowed(candidate.key.toLowerCase()));
  if (unknown) {
    throw new DocumentError(`${owner} has an unknown key "${unknown.key}"`, unknown.line);
  }
}

function quizBlock(item: Extract<Item, { kind: "fence" }>, context: ParseContext): Block {
  const records = parseRecords(item.body);
  if (records.length === 0) {
    throw new DocumentError("the quiz has no questions", item.line);
  }
  const questions = records.map((record, index): QuizQuestion => {
    const owner = `quiz question ${index + 1}`;
    rejectUnknownKeys(record, (key) => ["question", "answer", "feedback"].includes(key) || /^[a-z]$/.test(key) || (index === 0 && key === "title"), owner);
    const options = record.fields.filter((candidate) => /^[a-z]$/i.test(candidate.key));
    if (options.length < 2) {
      throw new DocumentError(`${owner} needs at least two options (a:, b:, …)`, record.line);
    }
    const keys = options.map((option) => option.key.toLowerCase());
    if (new Set(keys).size !== keys.length) {
      throw new DocumentError(`${owner} repeats an option letter`, record.line);
    }
    const answer = requiredText(record, "answer", owner).toLowerCase();
    if (!keys.includes(answer)) {
      throw new DocumentError(`${owner} has answer "${answer}", which is not one of its options (${keys.join(", ")})`, field(record, "answer")?.line ?? record.line);
    }
    const wordCounts = options.map(optionWordCount);
    if (new Set(wordCounts).size > 1) {
      context.warnings.push(`line ${record.line}: ${owner} options have different word counts (${wordCounts.join(", ")}), which hints at the answer`);
    }
    return {
      prompt: quizText(record, "question", owner, context),
      options: options.map((option) => ({ key: option.key.toLowerCase(), html: quizValue(option, `${owner} option ${option.key}`, context) })),
      answer,
      feedback: quizText(record, "feedback", owner, context),
    };
  });
  const block: Extract<Block, { type: "quiz" }> = { type: "quiz", title: optionalText(records[0] as FieldRecord, "title"), offset: 0, last: false, questions };
  context.quizBlocks.push(block);
  return block;
}

function optionWordCount(option: Field): number {
  const lines = isBlockValue(option) ? option.lines.slice(1).filter((line) => !FENCE.test(line)) : option.lines;
  return plainText(lines.join(" ")).split(/\s+/).filter(Boolean).length;
}

function quizText(record: FieldRecord, key: string, owner: string, context: ParseContext): string {
  const found = field(record, key);
  if (!found || (!isBlockValue(found) && found.lines.join(" ").trim() === "")) {
    throw new DocumentError(`${owner} has no ${key}`, record.line);
  }
  return quizValue(found, `${owner} ${key}`, context);
}

function quizValue(source: Field, owner: string, context: ParseContext): string {
  if (!isBlockValue(source)) {
    return renderInline(source.lines.join(" ").trim(), context, source.line);
  }
  const lines = source.lines.slice(1).map((text, index): SourceLine => ({ text, number: source.line + 1 + index }));
  const blocks = nestedBlocks(lines, context);
  if (blocks.length === 0) {
    throw new DocumentError(`${owner} is empty`, source.line);
  }
  return `<div class="qblock">${blocks.map((block) => quizBlockHtml(block, owner, source.line)).join("")}</div>`;
}

function quizBlockHtml(block: Block, owner: string, line: number): string {
  if (block.type === "prose") {
    return `<div class="prose">${block.html}</div>`;
  }
  if (block.type === "code") {
    return `<div class="code"><pre${block.shell ? ' class="shell"' : ""}><code>${block.html}</code></pre></div>`;
  }
  throw new DocumentError(`${owner} can hold text and code blocks, not a ${block.type} block`, line);
}

function detailsBlock(item: Extract<Item, { kind: "fence" }>, context: ParseContext): Block {
  const first = item.body.findIndex((line) => line.text.trim() !== "");
  const summary = /^summary:\s*(.+)$/i.exec(item.body[first]?.text ?? "");
  if (!summary?.[1]) {
    throw new DocumentError('a details block starts with "summary: …"', item.line);
  }
  const blocks = nestedBlocks(item.body.slice(first + 1), context);
  if (blocks.length === 0) {
    throw new DocumentError("the details block has no body below its summary", item.line);
  }
  return { type: "details", summary: renderInline(summary[1].trim(), context, item.body[first]?.number ?? item.line), blocks };
}

function quoteBlock(item: Extract<Item, { kind: "fence" }>, context: ParseContext): Block {
  const sourceAt = item.body.findIndex((line) => /^source:/i.test(line.text));
  const sourceLine = item.body[sourceAt];
  const source = sourceLine ? sourceLine.text.replace(/^source:\s*/i, "").trim() : "";
  const html = renderProse(item.body.filter((_line, at) => at !== sourceAt), context);
  if (html === "") {
    throw new DocumentError("the quote has no text", item.line);
  }
  return { type: "quote", html, source: sourceLine && source !== "" ? renderInline(source, context, sourceLine.number) : null };
}

function imageLines(item: Extract<Item, { kind: "fence" }>, context: ParseContext): GalleryImage[] {
  const images = item.body.filter((line) => line.text.trim() !== "").map((line): GalleryImage => {
    const match = IMAGE_LINE.exec(line.text.trim());
    if (!match?.[2]) {
      throw new DocumentError(`expected an image line like ![caption](path), found "${line.text.trim()}"`, line.number);
    }
    try {
      return { ...context.resolvers.image(match[2]), caption: match[1] ?? "" };
    } catch (error) {
      throw new DocumentError(error instanceof Error ? error.message : String(error), line.number);
    }
  });
  if (images.length === 0) {
    throw new DocumentError("the block has no images", item.line);
  }
  return images;
}

function diffImagesBlock(item: Extract<Item, { kind: "fence" }>, context: ParseContext): Block {
  const images = imageLines(item, context);
  const [before, after] = images;
  if (images.length !== 2 || !before || !after) {
    throw new DocumentError(`diff-images needs exactly two images, found ${images.length}`, item.line);
  }
  const video = images.find((image) => image.type === "video");
  if (video) {
    throw new DocumentError("diff-images compares images and GIFs, not videos", item.line);
  }
  return { type: "diff-images", images: [before, after] };
}

function calloutBlock(item: Extract<Item, { kind: "fence" }>, variant: string, context: ParseContext): Block {
  if (!CALLOUT_VARIANTS.includes(variant)) {
    throw new DocumentError(`callout must be note, important, warn or win, found "${variant}"`, item.line);
  }
  return { type: "callout", variant: variant as CalloutVariant, blocks: nestedBlocks(item.body, context) };
}

function stepsBlock(item: Extract<Item, { kind: "fence" }>, context: ParseContext): Block {
  const groups: SourceLine[][] = [];
  for (const line of item.body) {
    const start = STEP_START.exec(line.text);
    if (start) {
      groups.push([{ text: start[1] ?? "", number: line.number }]);
    } else if (groups.length > 0) {
      groups.at(-1)?.push({ text: line.text.replace(/^ {1,2}/, ""), number: line.number });
    } else if (line.text.trim() !== "") {
      throw new DocumentError(`a step starts with "- ", found "${line.text.trim()}"`, line.number);
    }
  }
  if (groups.length === 0) {
    throw new DocumentError("the block has no steps", item.line);
  }
  const steps = groups.map((group): Step => {
    const first = group[0];
    const predict = /^predict:\s*/i.test(first?.text ?? "");
    const lines = first && predict ? [{ ...first, text: first.text.replace(/^predict:\s*/i, "") }, ...group.slice(1)] : group;
    return { predict, blocks: nestedBlocks(lines, context) };
  });
  return { type: "steps", steps };
}

function predictBlock(item: Extract<Item, { kind: "fence" }>, context: ParseContext): Block {
  const [record] = parseRecords(item.body);
  if (!record) {
    throw new DocumentError("the predict block is empty", item.line);
  }
  rejectUnknownKeys(record, (key) => key === "question" || key === "answer", "predict");
  return {
    type: "predict",
    question: renderInline(requiredText(record, "question", "predict"), context, record.line),
    answer: renderInline(requiredText(record, "answer", "predict"), context, record.line),
  };
}

function parseTable(item: Extract<Item, { kind: "fence" }>, owner: string, columns: number | null): { header: string[]; headerLine: number; rows: { cells: string[]; line: number }[] } {
  const rows = item.body
    .filter((line) => line.text.trim() !== "")
    .map((line) => ({ cells: splitCells(line.text), line: line.number }))
    .filter((row) => !row.cells.every((cell) => /^:?-+:?$/.test(cell)));
  const [header, ...body] = rows;
  if (!header || body.length === 0) {
    throw new DocumentError(`the ${owner} block needs a header row and at least one row, written as | a | b |`, item.line);
  }
  if (columns !== null && header.cells.length !== columns) {
    throw new DocumentError(`the ${owner} block needs ${columns} columns, found ${header.cells.length}`, header.line);
  }
  const wrong = body.find((row) => row.cells.length !== header.cells.length);
  if (wrong) {
    throw new DocumentError(`this ${owner} row has ${wrong.cells.length} cells but the header has ${header.cells.length}`, wrong.line);
  }
  return { header: header.cells, headerLine: header.line, rows: body };
}

function termsBlock(item: Extract<Item, { kind: "fence" }>, context: ParseContext): Block {
  const { header, headerLine, rows } = parseTable(item, "terms", 2);
  return {
    type: "terms",
    header: header.map((cell) => renderInline(cell, context, headerLine)),
    rows: rows.map((row) => row.cells.map((cell) => renderInline(cell, context, row.line))),
  };
}

function compareBlock(item: Extract<Item, { kind: "fence" }>, context: ParseContext): Block {
  const { header, headerLine, rows } = parseTable(item, "compare", null);
  return {
    type: "compare",
    header: header.map((cell) => renderInline(cell, context, headerLine)),
    rows: rows.map((row) =>
      row.cells.map((cell) => {
        const tone = /^(yes|no):\s*/i.exec(cell);
        return { tone: (tone?.[1]?.toLowerCase() as CellTone | undefined) ?? null, html: renderInline(cell.replace(/^(yes|no):\s*/i, ""), context, row.line) };
      }),
    ),
  };
}

function nextBlock(item: Extract<Item, { kind: "fence" }>, context: ParseContext): Block {
  const [record] = parseRecords(item.body);
  if (!record) {
    throw new DocumentError("the next block has no rows", item.line);
  }
  return { type: "next", rows: record.fields.map((row) => nextRow(row, context)) };
}

function nextRow(row: Field, context: ParseContext): { label: string; html: string; prompt: string | null } {
  const value = row.lines.join(" ").trim();
  const prompt = PROMPT_VALUE.exec(value)?.[1]?.trim();
  if (prompt === undefined) {
    return { label: row.key, html: renderInline(value, context, row.line), prompt: null };
  }
  if (prompt === "") {
    throw new DocumentError(`next row "${row.key}" has an empty prompt:`, row.line);
  }
  return { label: row.key, html: renderInline(prompt, context, row.line), prompt: `${context.promptOrigin}\n\n${plainText(prompt)}` };
}

function optionsBlock(item: Extract<Item, { kind: "fence" }>, context: ParseContext): Block {
  const records = parseRecords(item.body);
  if (records.length === 0) {
    throw new DocumentError("the options block has no options", item.line);
  }
  return {
    type: "options",
    options: records.map((record, index) => {
      const owner = `option ${index + 1}`;
      rejectUnknownKeys(record, (key) => ["option", "status", "reason"].includes(key), owner);
      const status = optionalText(record, "status") ?? "open";
      if (!OPTION_STATUSES.includes(status)) {
        throw new DocumentError(`${owner} status must be chosen, rejected or open, found "${status}"`, field(record, "status")?.line ?? record.line);
      }
      return {
        title: renderInline(requiredText(record, "option", owner), context, record.line),
        status: status as OptionStatus,
        reason: renderInline(requiredText(record, "reason", owner), context, record.line),
      };
    }),
  };
}

function evidenceBlock(item: Extract<Item, { kind: "fence" }>, context: ParseContext): Block {
  const records = parseRecords(item.body);
  if (records.length === 0) {
    throw new DocumentError("the evidence block has no rows", item.line);
  }
  return {
    type: "evidence",
    rows: records.map((record, index) => {
      const owner = `evidence row ${index + 1}`;
      rejectUnknownKeys(record, (key) => ["claim", "status", "proof", "output", "image"].includes(key), owner);
      const status = requiredText(record, "status", owner);
      if (!EVIDENCE_STATUSES.includes(status)) {
        throw new DocumentError(`${owner} status must be ${EVIDENCE_STATUSES.join(", ")}, found "${status}"`, field(record, "status")?.line ?? record.line);
      }
      const claim = requiredText(record, "claim", owner);
      const proof = optionalText(record, "proof");
      const image = optionalText(record, "image");
      return {
        claim: renderInline(claim, context, record.line),
        status: status as EvidenceStatus,
        proof: proof === null ? null : renderInline(proof, context, record.line),
        output: field(record, "output")?.lines.join("\n").trim() || null,
        image: image === null ? null : { ...resolveImage(image, context, field(record, "image")?.line ?? record.line), caption: plainText(claim) },
      };
    }),
  };
}

function resolveImage(source: string, context: ParseContext, line: number): ImageAsset {
  try {
    return context.resolvers.image(source);
  } catch (error) {
    throw new DocumentError(error instanceof Error ? error.message : String(error), line);
  }
}

function uniqueSources(sources: CiteSource[]): CiteSource[] {
  const seen = new Set<string>();
  return sources.filter((source) => {
    const key = `${source.label}\u0000${source.url}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
}

function explainBlock(item: Extract<Item, { kind: "fence" }>, context: ParseContext): Block {
  const [header, ...partRecords] = parseRecords(item.body);
  if (!header) {
    throw new DocumentError("the explain block is empty; start it with title: and shape:", item.line);
  }
  rejectUnknownKeys(header, (key) => ["id", "title", "shape", "context", "size", "draw"].includes(key), "the explain block's first record");
  const shape = requiredText(header, "shape", "the explain block");
  if (!(EXPLAIN_SHAPES as readonly string[]).includes(shape)) {
    throw new DocumentError(`explain shape must be ${EXPLAIN_SHAPES.join(", ")}, found "${shape}"`, field(header, "shape")?.line ?? header.line);
  }
  const scene: ExplainScene = {
    id: explainId(header, "id"),
    title: plainText(requiredText(header, "title", "the explain block")),
    shape: shape as ExplainShape,
    context: optionalText(header, "context"),
    size: null,
    draw: null,
    parts: [],
  };
  if (scene.context !== null && scene.shape !== "nest") {
    throw new DocumentError("context: names the outer box of a nest; other shapes have none", field(header, "context")?.line ?? header.line);
  }
  const links: { part: ExplainPart; id: string; line: number }[] = [];
  scene.parts = partRecords.map((record, index) => explainPart(record, index, scene.shape, links, context));
  const counts = EXPLAIN_PART_COUNTS[scene.shape];
  if (scene.parts.length < counts.min || scene.parts.length > counts.max) {
    throw new DocumentError(`a ${scene.shape} explain block holds ${counts.min} to ${counts.max} parts, found ${scene.parts.length}`, item.line);
  }
  const duplicate = scene.parts.find((part, index) => scene.parts.findIndex((other) => other.id === part.id) !== index);
  if (duplicate) {
    const first = scene.parts.find((part) => part.id === duplicate.id);
    throw new DocumentError(first?.name === duplicate.name ? `two parts are named "${duplicate.name}"` : `parts "${first?.name}" and "${duplicate.name}" both get the id "${duplicate.id}"; rename one`, item.line);
  }
  const offsetFirst = scene.parts[0]?.mark?.kind === "offset";
  if (offsetFirst && scene.context === null) {
    throw new DocumentError("the first part's offset is measured from the outer box; name it with context:", item.line);
  }
  if (scene.shape === "free") {
    freeDrawing(header, scene);
  } else {
    const stray = field(header, "draw") ?? field(header, "size");
    if (stray) {
      throw new DocumentError(`${stray.key}: belongs to shape: free; a ${scene.shape} scene is drawn for you`, stray.line);
    }
  }
  context.explainScenes.push({ scene, line: item.line, links });
  return { type: "explain", scene };
}

function simBlock(item: Extract<Item, { kind: "fence" }>, context: ParseContext): Block {
  const [record, extra] = parseRecords(item.body);
  if (!record || extra) {
    throw new DocumentError(record ? "a sim block holds one figure; start another block for the next one" : "the sim block is empty; start it with title: and scene:", extra?.line ?? item.line);
  }
  rejectUnknownKeys(record, (key) => SIM_KEYS.includes(key) || OPTION_KEY.test(key), "the sim block");
  const partWords: PartWord[] = [];
  const inner: ParseContext = { ...context, partWords };
  const modes = simModes(record);
  const reads = simList(record, "reads");
  if (reads.length > SIM_READS_LIMIT) {
    throw new DocumentError(`a sim shows at most ${SIM_READS_LIMIT} reads, found ${reads.length}`, field(record, "reads")?.line ?? record.line);
  }
  const sim: Sim = {
    title: plainText(requiredText(record, "title", "the sim block")),
    scene: simScene(record, context),
    size: simSize(record),
    text: simProse(record, "text", "the sim block", inner),
    modes,
    reads,
    question: simQuestion(record, inner),
  };
  checkSimScene(sim, partWords, field(record, "scene")?.line ?? record.line, field(record, "after")?.line ?? record.line);
  return { type: "sim", sim };
}

function simList(record: FieldRecord, key: string): string[] {
  const entries = requiredText(record, key, "the sim block").split("|").map((entry) => entry.trim());
  if (entries.includes("")) {
    throw new DocumentError(`${key}: has an empty entry; separate entries with one |`, field(record, key)?.line ?? record.line);
  }
  return entries;
}

function simProse(record: FieldRecord, key: string, owner: string, context: ParseContext): string {
  const html = quizText(record, key, owner, context);
  const source = field(record, key);
  return source && isBlockValue(source) ? html : `<p>${html}</p>`;
}

function simSentence(record: FieldRecord, key: string, context: ParseContext): string {
  const source = field(record, key);
  if (source && isBlockValue(source)) {
    throw new DocumentError(`${key}: is one sentence on its own line, without |`, source.line);
  }
  return quizText(record, key, "the sim question", context);
}

function simModes(record: FieldRecord): Sim["modes"] {
  const line = field(record, "modes")?.line ?? record.line;
  const modes = simList(record, "modes").map((entry) => {
    const match = SIM_MODE.exec(entry);
    if (!match?.[1] || !match[2]) {
      throw new DocumentError(`a mode is "id = Label", found "${entry}"`, line);
    }
    return { id: match[1], label: match[2] };
  });
  if (new Set(modes.map((mode) => mode.id)).size !== modes.length) {
    throw new DocumentError("two modes have the same id", line);
  }
  return modes;
}

function simScene(record: FieldRecord, context: ParseContext): string | null {
  const file = requiredText(record, "scene", "the sim block");
  const line = field(record, "scene")?.line ?? record.line;
  try {
    return context.resolvers.scene(file)?.trim().replace(/;$/, "") ?? null;
  } catch (error) {
    throw new DocumentError(error instanceof Error ? error.message : String(error), line);
  }
}

function simSize(record: FieldRecord): Sim["size"] {
  const match = EXPLAIN_SIZE.exec(requiredText(record, "size", "the sim block"));
  const [width, height] = [Number(match?.[1]), Number(match?.[2])];
  const fits = (length: number) => length >= SIM_SIZE_LIMIT.min && length <= SIM_SIZE_LIMIT.max;
  if (!fits(width) || !fits(height)) {
    throw new DocumentError(`size: is WIDTHxHEIGHT, each from ${SIM_SIZE_LIMIT.min} to ${SIM_SIZE_LIMIT.max}`, field(record, "size")?.line ?? record.line);
  }
  return { width, height };
}

function simQuestion(record: FieldRecord, context: ParseContext): SimQuestion | null {
  const options = record.fields.filter((candidate) => OPTION_KEY.test(candidate.key)).map((option) => ({ key: option.key.toLowerCase(), text: plainText(option.lines.join(" ")) }));
  if (!field(record, "question")) {
    const stray = record.fields.find((candidate) => SIM_QUESTION_KEYS.includes(candidate.key.toLowerCase()) || OPTION_KEY.test(candidate.key));
    if (stray) {
      throw new DocumentError(`${stray.key}: belongs to a question, and this sim block has no question:`, stray.line);
    }
    return null;
  }
  const answer = requiredText(record, "answer", "the sim question").toLowerCase();
  if (options.length < 2 || !options.some((option) => option.key === answer)) {
    throw new DocumentError(options.length < 2 ? "the sim question needs two or more options, a: and b:" : `answer: is "${answer}", which is not one of the options`, field(record, "answer")?.line ?? record.line);
  }
  if (new Set(options.map((option) => option.key)).size !== options.length) {
    throw new DocumentError("the sim question repeats an option letter", field(record, "question")?.line ?? record.line);
  }
  const after = Number(requiredText(record, "after", "the sim question"));
  if (!(after > 0)) {
    throw new DocumentError("after: is the number of seconds to watch before the explanation opens", field(record, "after")?.line ?? record.line);
  }
  return {
    html: simSentence(record, "question", context),
    options,
    answer,
    truth: simSentence(record, "truth", context),
    after,
    explain: simProse(record, "explain", "the sim question", context),
  };
}

function checkSimScene(sim: Sim, partWords: PartWord[], sceneLine: number, afterLine: number): void {
  if (sim.scene === null) {
    return;
  }
  let rehearsal: SimRehearsal;
  try {
    rehearsal = rehearseScene(sim.scene, sim.modes.map((mode) => mode.id), sim.reads.length);
  } catch (error) {
    throw new DocumentError(`the scene does not run: ${error instanceof Error ? error.message : String(error)}`, sceneLine);
  }
  const stray = partWords.find(({ part }) => !rehearsal.parts.has(part));
  if (stray) {
    throw new DocumentError(`the scene draws no part "${stray.part}"; it has ${[...rehearsal.parts].join(", ") || "none"}`, stray.line);
  }
  const asked = sim.modes[Math.min(1, sim.modes.length - 1)];
  const length = rehearsal.lengths.get(asked?.id ?? "") ?? Infinity;
  if (sim.question && sim.question.after > length) {
    throw new DocumentError(`after: is ${sim.question.after} s, but "${asked?.label}" stops at ${length} s, so the explanation would not open`, afterLine);
  }
}

function explainId(record: FieldRecord, key: string): string | null {
  const value = optionalText(record, key);
  if (value !== null && !EXPLAIN_ID.test(value)) {
    throw new DocumentError(`${key} "${value}" must be lowercase words joined by -, such as inside-uiview`, field(record, key)?.line ?? record.line);
  }
  return value;
}

function explainPart(record: FieldRecord, index: number, shape: ExplainShape, links: { part: ExplainPart; id: string; line: number }[], context: ParseContext): ExplainPart {
  const owner = `explain part ${index + 1}`;
  rejectUnknownKeys(record, (key) => ["part", "note", "detail", "look", "draw", "mark", "deeper"].includes(key), owner);
  const name = plainText(requiredText(record, "part", owner));
  const note = requiredText(record, "note", owner);
  const words = plainText(note).split(/\s+/).filter(Boolean).length;
  if (words > EXPLAIN_NOTE_WORDS) {
    throw new DocumentError(`${owner} note has ${words} words; keep it to ${EXPLAIN_NOTE_WORDS} and put the rest in detail:`, field(record, "note")?.line ?? record.line);
  }
  const detailField = field(record, "detail");
  const detail = detailField ? quizValue(detailField, `${owner} detail`, context) : null;
  if (detailField && sourceWords(detailField) > EXPLAIN_DETAIL_WORDS) {
    context.warnings.push(`${owner} (${name}) detail is longer than ${EXPLAIN_DETAIL_WORDS} words; split it with deeper:`);
  }
  const look = optionalText(record, "look");
  if (look !== null && !(EXPLAIN_LOOKS as readonly string[]).includes(look)) {
    throw new DocumentError(`look "${look}" is not one of ${EXPLAIN_LOOKS.join(", ")}; draw your own with draw: |`, field(record, "look")?.line ?? record.line);
  }
  const drawField = field(record, "draw");
  if (drawField && look !== null) {
    throw new DocumentError(`${owner} has both look: and draw:; keep one`, drawField.line);
  }
  const ownPicture = drawField ?? field(record, "look");
  if (ownPicture && shape === "free") {
    throw new DocumentError("in a free scene, draw the part inside the scene's draw: with data-part", ownPicture.line);
  }
  const part: ExplainPart = {
    id: slugify(name) || `part-${index + 1}`,
    name,
    note: renderInline(note, context, field(record, "note")?.line ?? record.line),
    detail,
    look,
    draw: drawField ? motifDrawing(drawField) : null,
    mark: explainMark(record, shape),
    deeper: null,
  };
  const deeper = explainId(record, "deeper");
  if (deeper !== null) {
    links.push({ part, id: deeper, line: field(record, "deeper")?.line ?? record.line });
  }
  return part;
}

function sourceWords(source: Field): number {
  const lines = isBlockValue(source) ? source.lines.slice(1) : source.lines;
  return plainText(lines.filter((line) => !FENCE.test(line)).join(" ")).split(/\s+/).filter(Boolean).length;
}

function explainMark(record: FieldRecord, shape: ExplainShape): ExplainMark | null {
  const value = optionalText(record, "mark");
  if (value === null) {
    return null;
  }
  const line = field(record, "mark")?.line ?? record.line;
  if (shape !== "nest") {
    throw new DocumentError("mark: belongs to a nest part", line);
  }
  const [kind = "", ...labels] = value.split(/\s+/);
  if (!(EXPLAIN_MARKS as readonly string[]).includes(kind)) {
    throw new DocumentError(`mark must be ${EXPLAIN_MARKS.join(", ")}, found "${kind}"`, line);
  }
  const allowed = { offset: 2, origin: 1, children: 0 }[kind as ExplainMarkKind];
  if (labels.length !== 0 && labels.length !== allowed) {
    throw new DocumentError(allowed === 0 ? "mark: children takes no labels" : `mark: ${kind} takes ${allowed === 2 ? "two labels, as offset x y" : "one label, as origin 0,0"}`, line);
  }
  const defaults = { offset: ["x", "y"], origin: ["0,0"], children: [] }[kind as ExplainMarkKind];
  return { kind: kind as ExplainMarkKind, labels: labels.length > 0 ? labels : defaults };
}

function drawingBody(source: Field): string {
  if (!isBlockValue(source)) {
    throw new DocumentError("draw: takes SVG on the lines below it; write draw: | and indent the SVG by two spaces", source.line);
  }
  return source.lines.slice(1).join("\n");
}

function motifDrawing(source: Field): string {
  try {
    const report = checkDrawing(drawingBody(source));
    if (report.parts.size > 0 || report.hints.size > 0) {
      throw new DrawError("data-part and data-hint belong to a free scene, not a part's drawing", 0);
    }
    return report.svg;
  } catch (error) {
    throw drawingError(error, source);
  }
}

function freeDrawing(header: FieldRecord, scene: ExplainScene): void {
  const sizeText = requiredText(header, "size", "a free explain block");
  const size = EXPLAIN_SIZE.exec(sizeText);
  const width = Number(size?.[1]);
  const height = Number(size?.[2]);
  if (!size || width < 1 || height < 1 || width > FREE_SIZE_LIMIT.width || height > FREE_SIZE_LIMIT.height) {
    throw new DocumentError(`size must be WIDTHxHEIGHT up to ${FREE_SIZE_LIMIT.width}x${FREE_SIZE_LIMIT.height}, found "${sizeText}"`, field(header, "size")?.line ?? header.line);
  }
  const source = field(header, "draw");
  if (!source) {
    throw new DocumentError("a free explain block has no draw:", header.line);
  }
  try {
    const report = checkDrawing(drawingBody(source));
    const ids = new Set(scene.parts.map((part) => part.id));
    const missing = scene.parts.find((part) => !report.parts.has(part.id));
    if (missing) {
      throw new DrawError(`no element has data-part="${missing.id}" for the part "${missing.name}"`, 0);
    }
    const unknown = [...report.parts, ...report.hints].find((id) => !ids.has(id));
    if (unknown !== undefined) {
      throw new DrawError(`"${unknown}" is not a part; parts are ${[...ids].join(", ")}`, 0);
    }
    scene.size = { width, height };
    scene.draw = report.svg;
  } catch (error) {
    throw drawingError(error, source);
  }
}

function drawingError(error: unknown, source: Field): unknown {
  return error instanceof DrawError ? new DocumentError(`draw: ${error.message}`, source.line + 1 + error.offset) : error;
}

function linkExplainScenes(entries: ParseContext["explainScenes"]): Set<ExplainScene> {
  const byId = new Map<string, ExplainScene>();
  for (const entry of entries) {
    if (entry.scene.id === null) {
      continue;
    }
    if (byId.has(entry.scene.id)) {
      throw new DocumentError(`two explain blocks have id "${entry.scene.id}"`, entry.line);
    }
    byId.set(entry.scene.id, entry.scene);
  }
  const linksOf = new Map(entries.map((entry) => [entry.scene, entry.links]));
  const openedBy = new Map<ExplainScene, ExplainPart>();
  for (const entry of entries) {
    for (const link of entry.links) {
      const target = byId.get(link.id);
      if (!target) {
        throw new DocumentError(`deeper: "${link.id}" names no explain block; give the deeper block id: ${link.id}`, link.line);
      }
      const opener = openedBy.get(target);
      if (opener) {
        throw new DocumentError(`deeper: "${link.id}" is already opened by part ${opener.name}; give each part its own deeper scene`, link.line);
      }
      if (target === entry.scene || reaches(target, entry.scene, linksOf, byId, new Set())) {
        throw new DocumentError(`deeper: "${link.id}" leads back to this block`, link.line);
      }
      openedBy.set(target, link.part);
      link.part.deeper = target;
    }
  }
  return new Set(openedBy.keys());
}

function reaches(from: ExplainScene, goal: ExplainScene, linksOf: Map<ExplainScene, { id: string }[]>, byId: Map<string, ExplainScene>, visited: Set<ExplainScene>): boolean {
  if (visited.has(from)) {
    return false;
  }
  visited.add(from);
  return (linksOf.get(from) ?? []).some((link) => {
    const next = byId.get(link.id);
    return next === goal || (next !== undefined && reaches(next, goal, linksOf, byId, visited));
  });
}

function withoutNestedScenes<Body extends { intro: Block[]; bands: Band[] }>(body: Body, nested: Set<ExplainScene>): Body {
  const kept = (block: Block) => block.type !== "explain" || !nested.has(block.scene);
  return {
    ...body,
    intro: body.intro.filter(kept),
    bands: body.bands
      .map((band) => ({
        band,
        cells: band.cells.map((cell) => ({ ...cell, blocks: cell.blocks.filter(kept) })).filter((cell) => cell.blocks.length > 0 || cell.title !== null),
      }))
      .filter(({ band, cells }) => cells.length > 0 || band.cells.length === 0)
      .map(({ band, cells }) => ({ ...band, cells })),
  };
}
