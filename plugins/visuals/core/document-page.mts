import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { assembleDocumentTemplate } from "./assemble.mts";
import { type AssetReport, createResolvers, documentPagePath, findContextRoot, inlinedSizeWarning, visualsDirOf } from "./assets.mts";
import { ensureContextDir } from "./context-dir.mts";
import { IconError, readCourseIcon } from "./course-icon.mts";
import {
  type Band,
  type Block,
  type CourseItem,
  documentHeaderOrNull,
  DocumentError,
  type DocumentKind,
  type ParsedDocument,
  type Resolvers,
  parseDocument,
  readDocumentHeader,
} from "./document.mts";
import { escapeHtml } from "./highlight.mts";
import { escapeAttribute, renderInline } from "./markdown.mts";
import { DEFAULT_EMOJIS } from "./page-emoji.mts";
import { fillTemplate } from "./visualize.mts";

export type Tone = "accent" | "blue" | "green" | "rust" | "ochre" | "plum" | "grey";

export interface HeroData {
  tags: { text: string; tone: Tone | null }[];
  note: string | null;
  lede: string;
  stats: { value: string; label: string }[];
  rows: { label: string; items: string[]; style?: "numbered" | "text" }[];
}

export type HelperItem =
  | { kind: "html"; html: string }
  | { kind: "copy"; value: string; shown: string }
  | { kind: "legend"; entries: { tone: Tone; text: string; hollow: boolean }[] }
  | { kind: "progress"; ids: string[] }
  | { kind: "scores"; items: { id: string; number: number | null }[] };

export interface DocumentPage {
  kind: DocumentKind;
  id: string;
  title: string;
  mark: string;
  icon: string | null;
  emoji: string;
  crumb: { path: string; name: string };
  hero: HeroData;
  bands: Band[];
  helper: { label: string; items: HelperItem[] }[];
  source: { file: string; path: string };
  pageUrl: string;
  updatedAt: string;
}

export interface BuiltDocument {
  source: string;
  path: string;
  warnings: string[];
}

const PLACEHOLDER = "__DOC_DATA__";
const KIND_LABELS: Record<DocumentKind, string> = {
  lesson: "Lesson",
  reference: "Reference",
  index: "Course map",
  evidence: "Evidence",
  decision: "Decision",
  note: "Note",
};
const VERDICT_TONES: Record<string, Tone> = { pass: "green", fail: "rust", mixed: "ochre" };
const DECISION_TONES: Record<string, Tone> = { accepted: "green", proposed: "ochre", rejected: "rust", superseded: "grey" };
const SKIPPED_DIRECTORIES = /(^|[\\/])(\.[^\\/]+|_[^\\/]*|node_modules)([\\/]|$)/;
const QUIZ_LEGEND: HelperItem = {
  kind: "legend",
  entries: [
    { tone: "green", text: "Right answer", hollow: false },
    { tone: "rust", text: "Your wrong pick", hollow: false },
    { tone: "grey", text: "Not answered yet", hollow: true },
  ],
};

export async function writeDocumentPage(sourcePath: string): Promise<BuiltDocument> {
  const text = await readFile(sourcePath, "utf8");
  const header = readDocumentHeader(text);
  if (!header) {
    throw notADocument(sourcePath);
  }
  const root = findContextRoot(sourcePath);
  const pagePath = documentPagePath(visualsDirOf(root), sourcePath, header);
  const report: AssetReport = { warnings: [], inlinedBytes: 0 };
  const resolvers = createResolvers(sourcePath, pagePath, { report });
  try {
    const parsed = parseDocument(text, resolvers, sourcePath);
    if (!parsed) {
      throw notADocument(sourcePath);
    }
    const page = await buildDocumentPage(parsed, { sourcePath, pagePath, root, resolvers });
    const html = fillTemplate(await assembleDocumentTemplate(), PLACEHOLDER, page);
    await ensureContextDir(root);
    await mkdir(dirname(pagePath), { recursive: true });
    await writeFile(pagePath, html, "utf8");
    return { source: sourcePath, path: pagePath, warnings: [...parsed.warnings, ...report.warnings, inlinedSizeWarning(report.inlinedBytes)].filter((warning): warning is string => warning !== null) };
  } catch (error) {
    if (error instanceof IconError) {
      throw new Error(`${sourcePath} could not draw its course icon: ${error.message}`);
    }
    throw error instanceof DocumentError ? new Error(`${sourcePath} ${error.message}`) : error;
  }
}

export async function writeAllDocuments(directory: string): Promise<{ built: BuiltDocument[]; failed: { source: string; message: string }[] }> {
  const built: BuiltDocument[] = [];
  const failed: { source: string; message: string }[] = [];
  for (const source of await markdownFiles(directory)) {
    try {
      if (await readHeaderOf(source)) {
        built.push(await writeDocumentPage(source));
      }
    } catch (error) {
      failed.push({ source, message: error instanceof Error ? error.message : String(error) });
    }
  }
  return { built, failed };
}

function notADocument(sourcePath: string): Error {
  return new Error(`${sourcePath} has no kind: in its frontmatter, so it is not a document`);
}

function capitalize(word: string): string {
  return `${word.slice(0, 1).toUpperCase()}${word.slice(1)}`;
}

interface BuildContext {
  sourcePath: string;
  pagePath: string;
  root: string;
  resolvers: Resolvers;
}

async function buildDocumentPage(parsed: ParsedDocument, context: BuildContext): Promise<DocumentPage> {
  const inline = (text: string) => renderInline(text, { resolvers: context.resolvers, sources: [] }, 1);
  const course = parsed.kind === "index" ? await courseItems(context) : null;
  const bands = [
    ...(introFitsLede(parsed) ? [] : [introductionBand(parsed.intro)]),
    ...(course && course.groups.length > 0 ? [courseBand(course.groups)] : []),
    ...parsed.bands,
  ];
  const kindLabel = KIND_LABELS[parsed.kind];
  const file = relative(context.root, context.sourcePath);
  return {
    kind: parsed.kind,
    id: parsed.id,
    title: parsed.title,
    mark: parsed.course ?? kindLabel,
    icon: parsed.course === null ? null : await readCourseIcon(context.sourcePath, context.root),
    emoji: text(parsed.meta, "emoji") ?? DEFAULT_EMOJIS[parsed.kind],
    crumb: { path: `${parsed.course ?? kindLabel} / `, name: parsed.kind === "lesson" ? lessonLabel(parsed.number) : parsed.title },
    hero: heroFor(parsed, bands, course?.lessons ?? [], inline),
    bands,
    helper: [{ label: "Source file", items: [{ kind: "copy", value: context.sourcePath, shown: file }] }, ...helperFor(parsed, bands, course?.lessons ?? [], inline)],
    source: { file, path: context.sourcePath },
    pageUrl: pathToFileURL(context.pagePath).href,
    updatedAt: (await stat(context.sourcePath)).mtime.toISOString(),
  };
}

function lessonLabel(number: number | null): string {
  return number === null ? "Lesson" : `Lesson ${String(number).padStart(4, "0")}`;
}

function allBlocks(bands: Band[]): Block[] {
  return bands.flatMap((band) => band.cells.flatMap((cell) => cell.blocks));
}

function countOf(blocks: Block[], type: Block["type"]): number {
  return blocks.filter((block) => block.type === type).length;
}

function list(meta: ParsedDocument["meta"], key: string): string[] {
  const value = meta[key];
  return Array.isArray(value) ? value : typeof value === "string" && value !== "" ? [value] : [];
}

function text(meta: ParsedDocument["meta"], key: string): string | null {
  const value = meta[key];
  return typeof value === "string" && value !== "" ? value : null;
}

function countStat(value: number, label: string): { value: string; label: string }[] {
  return value > 0 ? [{ value: String(value), label }] : [];
}

function headerGoal(parsed: ParsedDocument): string | null {
  switch (parsed.kind) {
    case "lesson":
      return text(parsed.meta, "win");
    case "index":
      return text(parsed.meta, "mission");
    default:
      return null;
  }
}

function introFitsLede(parsed: ParsedDocument): boolean {
  return parsed.intro.length === 0 || (headerGoal(parsed) === null && parsed.intro.every((block) => block.type === "prose"));
}

function heroFor(parsed: ParsedDocument, bands: Band[], lessons: CourseItem[], inline: (text: string) => string): HeroData {
  const blocks = allBlocks(bands);
  const kindTag = { text: KIND_LABELS[parsed.kind], tone: "accent" as const };
  const goal = headerGoal(parsed);
  const introLede = introFitsLede(parsed) ? parsed.lede : "";
  const base: HeroData = { tags: [kindTag], note: parsed.course, lede: introLede, stats: [], rows: [] };
  const evidenceRows = blocks.flatMap((block) => (block.type === "evidence" ? block.rows : []));
  const options = blocks.flatMap((block) => (block.type === "options" ? block.options : []));
  switch (parsed.kind) {
    case "lesson": {
      const ideas = list(parsed.meta, "ideas");
      const abstract = text(parsed.meta, "abstract");
      return {
        tags: [{ text: lessonLabel(parsed.number), tone: "accent" }],
        note: parsed.minutes === null ? null : `About ${parsed.minutes} minutes`,
        lede: goal ? `<p><strong>Goals:</strong> ${inline(goal)}</p>` : introLede,
        stats: [],
        rows: [
          ...(abstract ? [{ label: "Abstract", items: [inline(abstract)], style: "text" as const }] : []),
          ...(ideas.length > 0 ? [{ label: "Ideas", items: ideas.map(inline), style: "numbered" as const }] : []),
        ],
      };
    }
    case "reference":
      return { ...base, stats: [...countStat(bands.length, "Sections"), ...countStat(countOf(blocks, "code"), "Code samples"), ...countStat(countOf(blocks, "terms") + countOf(blocks, "compare"), "Tables")] };
    case "index": {
      const planned = lessons.filter((lesson) => lesson.status === "planned").length;
      return { ...base, lede: goal ? `<p>${inline(goal)}</p>` : introLede, stats: [...countStat(lessons.length, "Lessons"), ...countStat(lessons.length - planned, "Ready"), ...countStat(planned, "Planned")] };
    }
    case "evidence": {
      const verdict = text(parsed.meta, "verdict");
      const pr = text(parsed.meta, "pr");
      const branch = text(parsed.meta, "branch");
      return {
        ...base,
        tags: [kindTag, ...(verdict ? [{ text: capitalize(verdict), tone: VERDICT_TONES[verdict] ?? null }] : [])],
        stats: [...countStat(evidenceRows.length, "Claims"), ...countStat(evidenceRows.filter((row) => row.status === "done").length, "Proven"), ...countStat(evidenceRows.filter((row) => row.status === "fail").length, "Failed")],
        rows: [...(pr ? [{ label: "Pull request", items: [prLink(pr)] }] : []), ...(branch ? [{ label: "Branch", items: [`<code>${escapeHtml(branch)}</code>`] }] : [])],
      };
    }
    case "decision": {
      const status = text(parsed.meta, "status");
      const chosen = options.filter((option) => option.status === "chosen");
      return {
        ...base,
        tags: [kindTag, ...(status ? [{ text: capitalize(status), tone: DECISION_TONES[status] ?? null }] : [])],
        note: text(parsed.meta, "date"),
        stats: countStat(options.length, "Options"),
        rows: chosen.length > 0 ? [{ label: "Chosen", items: chosen.map((option) => option.title) }] : [],
      };
    }
    case "note": {
      const source = text(parsed.meta, "source");
      return {
        ...base,
        note: text(parsed.meta, "date"),
        stats: [...countStat(parsed.sources.length, "Sources"), ...countStat(countOf(blocks, "code"), "Code samples")],
        rows: source ? [{ label: "Source", items: [inline(source)] }] : [],
      };
    }
  }
}

function prLink(pr: string): string {
  return /^https?:\/\//.test(pr)
    ? `<a href="${escapeAttribute(pr)}" target="_blank" rel="noopener">${escapeHtml(`#${pr.split("/").filter(Boolean).at(-1) ?? pr}`)}</a>`
    : escapeHtml(pr);
}

function helperFor(parsed: ParsedDocument, bands: Band[], lessons: CourseItem[], inline: (text: string) => string): { label: string; items: HelperItem[] }[] {
  const html = (items: string[]): HelperItem[] => items.map((item) => ({ kind: "html", html: item }));
  const links = list(parsed.meta, "links").map(inline);
  const blocks = allBlocks(bands);
  const sections: { label: string; items: HelperItem[] }[] = [];
  switch (parsed.kind) {
    case "lesson": {
      const example = text(parsed.meta, "example");
      sections.push({ label: "Course", items: html(links) });
      sections.push({ label: "Example file", items: example ? [{ kind: "copy", value: example, shown: example }] : [] });
      sections.push({ label: "Quiz colours", items: countOf(blocks, "quiz") > 0 ? [QUIZ_LEGEND] : [] });
      break;
    }
    case "reference":
      sections.push({ label: "Lessons it serves", items: html(links) });
      break;
    case "index":
      sections.push({ label: "Progress", items: lessons.length > 0 ? [{ kind: "progress", ids: lessons.map((lesson) => lesson.id) }] : [] });
      sections.push({ label: "Last scores", items: lessons.length > 0 ? [{ kind: "scores", items: lessons.map((lesson) => ({ id: lesson.id, number: lesson.number })) }] : [] });
      break;
    case "evidence": {
      const build = text(parsed.meta, "build");
      sections.push({ label: "Build", items: build ? html([escapeHtml(build)]) : [] });
      sections.push({ label: "Devices", items: html(list(parsed.meta, "devices").map(escapeHtml)) });
      break;
    }
    case "decision": {
      const options = blocks.flatMap((block) => (block.type === "options" ? block.options : []));
      sections.push({ label: "Options", items: options.length > 0 ? html([`${options.length} ${options.length === 1 ? "option" : "options"}`]) : [] });
      sections.push({ label: "Links", items: html(links) });
      break;
    }
    case "note":
      sections.push({ label: "Sources", items: html(parsed.sources.map((source) => `<a href="${escapeAttribute(source.url)}" target="_blank" rel="noopener">${escapeHtml(source.label)}</a>`)) });
      sections.push({ label: "Files", items: list(parsed.meta, "files").map((file): HelperItem => ({ kind: "copy", value: file, shown: file })) });
      break;
  }
  return sections.filter((section) => section.items.length > 0);
}

function introductionBand(blocks: Block[]): Band {
  return {
    id: "page-introduction",
    title: "Introduction",
    titleHtml: "Introduction",
    label: null,
    cells: [{ title: null, titleHtml: null, label: null, beside: false, wide: false, blocks }],
  };
}

function courseBand(groups: { title: string; items: CourseItem[] }[]): Band {
  const lessons = groups.find((group) => group.title === "Lessons")?.items.length ?? 0;
  return {
    id: "course-map",
    title: "Course map",
    titleHtml: "Course map",
    label: `${lessons} ${lessons === 1 ? "lesson" : "lessons"}`,
    cells: [{ title: null, titleHtml: null, label: null, beside: false, wide: false, blocks: [{ type: "course", groups }] }],
  };
}

async function courseItems(context: BuildContext): Promise<{ lessons: CourseItem[]; groups: { title: string; items: CourseItem[] }[] }> {
  const visualsDir = visualsDirOf(context.root);
  const lessons: CourseItem[] = [];
  const references: CourseItem[] = [];
  for (const file of await markdownFiles(dirname(context.sourcePath))) {
    if (file === context.sourcePath) {
      continue;
    }
    const header = documentHeaderOrNull(await readFile(file, "utf8"));
    if (header?.kind !== "lesson" && header?.kind !== "reference") {
      continue;
    }
    const status = header.meta.status;
    (header.kind === "lesson" ? lessons : references).push({
      id: header.id,
      number: header.number,
      title: header.title,
      status: typeof status === "string" ? status : "ready",
      minutes: header.minutes,
      href: relative(dirname(context.pagePath), documentPagePath(visualsDir, file, header)),
    });
  }
  const byNumber = (a: CourseItem, b: CourseItem) => (a.number ?? Infinity) - (b.number ?? Infinity) || a.title.localeCompare(b.title);
  lessons.sort(byNumber);
  references.sort(byNumber);
  return {
    lessons,
    groups: [
      { title: "Lessons", items: lessons },
      { title: "Reference", items: references },
    ].filter((group) => group.items.length > 0),
  };
}

async function readHeaderOf(file: string): Promise<ReturnType<typeof readDocumentHeader>> {
  try {
    return readDocumentHeader(await readFile(file, "utf8"));
  } catch (error) {
    throw error instanceof DocumentError ? new Error(`${file} ${error.message}`) : error;
  }
}

async function markdownFiles(directory: string): Promise<string[]> {
  const names = await readdir(directory, { recursive: true });
  return names
    .filter((name) => name.endsWith(".md") && !SKIPPED_DIRECTORIES.test(dirname(name)))
    .map((name) => join(directory, name))
    .sort();
}
