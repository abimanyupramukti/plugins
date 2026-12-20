import { DiagramError, renderDiagram } from "./diagram.mts";
import { SHELL_LANGUAGES, highlightCode, parseLineRanges } from "./highlight.mts";
import {
  DocumentError,
  type CiteSource,
  type ImageAsset,
  type InlineContext,
  type Resolvers,
  type SourceLine,
  plainText,
  renderInline,
  renderProse,
} from "./markdown.mts";

export { DocumentError } from "./markdown.mts";
export type { AssetType, CiteSource, ImageAsset, Resolvers } from "./markdown.mts";

export const DOCUMENT_KINDS = ["lesson", "reference", "index", "evidence", "decision", "note"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const BLOCK_TYPES = [
  "prose", "code", "mermaid", "quiz", "gallery", "diff-images", "callout", "steps", "predict", "terms", "compare", "sources", "next",
  "options", "evidence", "course", "details", "quote",
] as const;

export type EvidenceStatus = "done" | "fail" | "ask" | "todo" | "blocked";
export type OptionStatus = "chosen" | "rejected" | "open";
export type CalloutVariant = "note" | "warn" | "win";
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
  | { type: "next"; rows: { label: string; html: string }[] }
  | { type: "options"; options: { title: string; status: OptionStatus; reason: string }[] }
  | { type: "evidence"; rows: { claim: string; status: EvidenceStatus; proof: string | null; output: string | null; image: GalleryImage | null }[] }
  | { type: "course"; groups: { title: string; items: CourseItem[] }[] }
  | { type: "details"; summary: string; blocks: Block[] }
  | { type: "quote"; html: string; source: string | null };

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
  warnings: string[];
  sourcesBlocks: Extract<Block, { type: "sources" }>[];
  quizBlocks: Extract<Block, { type: "quiz" }>[];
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

const IDENTITY_RESOLVERS: Resolvers = { image: (source) => ({ thumb: source, original: source, type: "image" }), documentLink: (href) => href };
const FENCE = /^\s*(`{3,}|~{3,})\s*(.*)$/;
const HEADING = /^(#{1,6})\s+(.*?)\s*$/;
const KEY_VALUE = /^([^\s:][^:]*?)\s*:\s*(.*)$/;
const IMAGE_LINE = /^!\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))+)\)\s*$/;
const STEP_START = /^(?:[-*]|\d+[.)])\s+(.*)$/;
const EVIDENCE_STATUSES: readonly string[] = ["done", "fail", "ask", "todo", "blocked"];
const OPTION_STATUSES: readonly string[] = ["chosen", "rejected", "open"];
const CALLOUT_VARIANTS: readonly string[] = ["note", "warn", "win"];
const VERDICTS: readonly string[] = ["pass", "fail", "mixed"];
const DECISION_STATUSES: readonly string[] = ["proposed", "accepted", "rejected", "superseded"];
const COURSE_STATUSES: readonly string[] = ["ready", "planned"];
const BLOCK_VALUE = "|";
const CODE_OPTION = /(\w+)=(?:"([^"]*)"|(\S+))/g;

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

export function parseDocument(text: string, resolvers: Resolvers = IDENTITY_RESOLVERS): ParsedDocument | null {
  const header = readDocumentHeader(text);
  if (!header) {
    return null;
  }
  const lines = toLines(text);
  const bodyStart = lines.findIndex((line, index) => index > 0 && line.text.trim() === "---") + 1;
  const context: ParseContext = { resolvers, sources: [], warnings: [], sourcesBlocks: [], quizBlocks: [] };
  const { lede, intro, bands } = parseBody(lines.slice(bodyStart), context);
  const sources = uniqueSources(context.sources);
  for (const block of context.sourcesBlocks) {
    block.sources = sources;
  }
  markQuizPositions(context.quizBlocks);
  return { ...header, lede, intro, bands, sources, warnings: context.warnings };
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

function parseBody(lines: SourceLine[], context: ParseContext): { lede: string; intro: Block[]; bands: Band[] } {
  const ledeLines: SourceLine[] = [];
  const intro: Block[] = [];
  const bands: Band[] = [];
  const usedIds = new Set<string>(["top"]);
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

function splitLabel(text: string): [string, string | null] {
  const at = text.lastIndexOf(" | ");
  return at === -1 ? [text.trim(), null] : [text.slice(0, at).trim(), text.slice(at + 3).trim()];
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

function slugify(text: string): string {
  return plainText(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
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
    if (block.type === "quiz" || block.type === "steps" || block.type === "callout") {
      throw new DocumentError(`a ${block.type} block cannot sit inside another block`, item.line);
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
    throw new DocumentError(`callout must be note, warn or win, found "${variant}"`, item.line);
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

function splitCells(text: string): string[] {
  const inner = text.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "");
  return inner.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, "|").trim());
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
  return { type: "next", rows: record.fields.map((row) => ({ label: row.key, html: renderInline(row.lines.join(" ").trim(), context, row.line) })) };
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
