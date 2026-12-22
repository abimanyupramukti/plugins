import { type Band, DocumentError, type Resolvers, parseSections } from "./document.mts";
import type { SourceLine } from "./markdown.mts";

export type PlanSlot = "why" | "how" | "decisions" | "rest";

export interface PlanBand extends Band {
  slot: PlanSlot;
}

export interface PlanSection {
  heading: string;
  headingLine?: number;
  lines: SourceLine[];
}

const SLOT_HEADINGS: [PlanSlot, RegExp][] = [
  ["why", /^(why|context|background|problem|goal|introduction)\b/i],
  ["how", /^(how it works|design|architecture|approach)\b/i],
  ["decisions", /^(decisions?|decided|answered|what the user chose)\b/i],
];
const SLOT_ORDER: PlanSlot[] = ["why", "how", "decisions", "rest"];
const PREAMBLE_HEADING = "Introduction";
const HEADER_FIELD = /^\s*(?:\*\*)?(?:outcome|problem|idea|result|type|emoji)(?:\*\*)?\s*:/i;
const SECTION_HEADING = /^##\s+(.*?)\s*$/;
const DEEP_HEADING = /^#{4,}\s+(.*?)\s*$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/;
const FENCE = /^\s*(`{3,}|~{3,})/;
const RAW_FENCE = "~".repeat(12);
const STATIC_IDS = ["needs", "flow", "changes", "steps", "activity"];

export function parsePlanBands(sections: PlanSection[], resolvers: Resolvers, promptOrigin: string): { bands: PlanBand[]; warnings: string[] } {
  const asWritten = new Set<PlanSection>();
  const warnings: string[] = [];
  for (;;) {
    const lines = sections.flatMap((section) => sectionLines(section, asWritten.has(section)));
    try {
      const parsed = parseSections(lines, { resolvers, promptOrigin, reservedIds: STATIC_IDS });
      const bands = parsed.bands.map((band) => ({ ...band, slot: slotOf(band.title) }));
      return { bands, warnings: [...warnings, ...parsed.warnings] };
    } catch (error) {
      const broken = sections.filter((section) => !asWritten.has(section) && isCauseOf(error, section));
      if (broken.length === 0) {
        throw error;
      }
      broken.forEach((section) => asWritten.add(section));
      warnings.push(`${error instanceof Error ? error.message : String(error)}; shown as written: ${broken.map((section) => section.heading).join(", ")}`);
    }
  }
}

export function splitSections(lines: SourceLine[]): PlanSection[] {
  const preamble: PlanSection = { heading: PREAMBLE_HEADING, lines: [] };
  const sections: PlanSection[] = [];
  for (const { line, fenced } of withFences(lines)) {
    const heading = fenced ? null : SECTION_HEADING.exec(line.text);
    if (heading) {
      sections.push({ heading: heading[1] ?? "", headingLine: line.number, lines: [] });
    } else if (sections.length > 0) {
      sections.at(-1)?.lines.push(line);
    } else if (!/^#\s/.test(line.text) && !HEADER_FIELD.test(line.text)) {
      preamble.lines.push(line);
    }
  }
  return [preamble, ...sections].filter((section) => section.lines.some((line) => line.text.trim() !== ""));
}

export function inPageOrder(bands: PlanBand[]): PlanBand[] {
  return SLOT_ORDER.flatMap((slot) => bands.filter((band) => band.slot === slot));
}

function isCauseOf(error: unknown, section: PlanSection): boolean {
  if (error instanceof DocumentError) {
    const first = section.lines[0]?.number ?? 0;
    const last = section.lines.at(-1)?.number ?? 0;
    return error.line >= first && error.line <= last;
  }
  return section.lines.some((line) => line.text.includes("!["));
}

function slotOf(title: string): PlanSlot {
  return SLOT_HEADINGS.find(([, heading]) => heading.test(title))?.[0] ?? "rest";
}

function sectionLines(section: PlanSection, asWritten: boolean): SourceLine[] {
  const number = section.lines[0]?.number ?? 0;
  const heading = { text: `## ${section.heading}`, number: section.headingLine ?? number };
  if (asWritten) {
    return [heading, { text: `${RAW_FENCE}text`, number }, ...section.lines, { text: RAW_FENCE, number: section.lines.at(-1)?.number ?? number }];
  }
  return [heading, ...withPlainTables(section.lines)];
}

function withPlainTables(lines: SourceLine[]): SourceLine[] {
  const marked = withFences(lines);
  const result: SourceLine[] = [];
  for (let index = 0; index < marked.length; index += 1) {
    const { line, fenced } = marked[index];
    if (fenced) {
      result.push(line);
      continue;
    }
    const next = marked[index + 1];
    if (TABLE_ROW.test(line.text) && next && TABLE_RULE.test(next.line.text)) {
      const end = marked.findIndex((candidate, at) => at > index && !TABLE_ROW.test(candidate.line.text));
      const rows = marked.slice(index, end === -1 ? undefined : end).map((row) => row.line);
      result.push({ text: "```compare", number: line.number }, ...rows, { text: "```", number: rows.at(-1)?.number ?? line.number });
      index += rows.length - 1;
      continue;
    }
    const deep = DEEP_HEADING.exec(line.text);
    result.push(...(deep ? [{ ...line, text: "" }, { ...line, text: `**${deep[1]}**` }, { ...line, text: "" }] : [line]));
  }
  return result;
}

function withFences(lines: SourceLine[]): { line: SourceLine; fenced: boolean }[] {
  let open: string | null = null;
  return lines.map((line) => {
    const fence = FENCE.exec(line.text)?.[1];
    const wasOpen = open !== null;
    if (fence && open === null) {
      open = fence;
    } else if (fence && open !== null && fence[0] === open[0] && fence.length >= open.length && line.text.trim() === fence) {
      open = null;
    }
    return { line, fenced: wasOpen || open !== null };
  });
}
