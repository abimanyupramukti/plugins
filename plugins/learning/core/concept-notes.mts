export type Status = "new" | "shaky" | "known";
export type Label = "knew" | "reasoned" | "learned" | "shifted" | "wrong";

export interface Evidence {
  date: string;
  label: Label | null;
  text: string;
}

export interface ConceptNote {
  file: string;
  concept: string;
  topic: string;
  status: Status;
  lastReviewed: string;
  evidence: Evidence[];
}

export interface Standing {
  status: Status;
  due: string | null;
}

interface AnswerDay {
  date: string;
  right: boolean;
  shown: boolean;
}

export interface ReviewItem extends Standing {
  note: ConceptNote;
  reason: "due" | "untested";
}

export interface ReviewOptions {
  today: string;
  topic?: string;
  skipTopics?: readonly string[];
  untestedLimit?: number;
}

const STATUSES: ReadonlySet<string> = new Set(["new", "shaky", "known"]);
const RIGHT_LABELS: ReadonlySet<Label> = new Set<Label>(["knew", "reasoned"]);
const EARLIER_KNOWN_TEXT = "Marked known before checks began.";
const FIRST_ANSWER_LINE = /^- \d{4}-\d{2}-\d{2} \((?:knew|reasoned|learned|shifted|wrong)\): .*$/m;
const EVIDENCE_LINE = /^- (\d{4}-\d{2}-\d{2})(?: \(([^)]*)\))?: (.*)$/;
const LABEL = /^(?:knew|reasoned|learned|shifted|wrong)$/;
const FRONTMATTER = /^---\n([\s\S]*?)\n---\n/;
const EVIDENCE_SECTION = /^## Evidence[ \t]*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m;
const DAYS_TO_KNOWN = 2;
const RETRY_GAP = 1;
const SHAKY_GAP = 7;
const FIRST_KNOWN_GAP = 30;
const LATER_KNOWN_GAP = 90;
const DEFAULT_UNTESTED_LIMIT = 2;
const DAY_MS = 86_400_000;

export function parseNote(file: string, text: string): ConceptNote {
  const properties = FRONTMATTER.exec(text)?.[1] ?? "";
  const status = property(properties, "status");
  if (!STATUSES.has(status)) {
    throw new Error(`${file}: status must be new, shaky or known, not "${status}"`);
  }
  return {
    file,
    concept: property(properties, "concept"),
    topic: property(properties, "topic"),
    status: status as Status,
    lastReviewed: property(properties, "last_reviewed"),
    evidence: parseEvidence(text),
  };
}

export function standing(note: ConceptNote): Standing {
  const days = answerDays(withEarlierKnown(note).evidence);
  const last = days.at(-1);
  if (!last) {
    return { status: note.status, due: null };
  }
  const status = statusFrom(days);
  return { status, due: addDays(last.date, gap(status, last, rightStreak(days))) };
}

export function withStanding(text: string, note: ConceptNote): string {
  const newest = note.evidence.at(-1)?.date;
  const updated = setProperty(withEarlierKnownLine(text, note), "status", standing(note).status);
  return newest ? setProperty(updated, "last_reviewed", newest) : updated;
}

export function latestEvidence(note: ConceptNote): Evidence[] {
  const newest = note.evidence.at(-1)?.date;
  return note.evidence.filter((entry) => entry.date === newest);
}

export function reviewList(notes: readonly ConceptNote[], options: ReviewOptions): ReviewItem[] {
  const eligible = notes.filter((note) => isInScope(note, options));
  const due = eligible
    .map((note) => ({ note, ...standing(note), reason: "due" as const }))
    .filter((item) => item.due !== null && item.due <= options.today)
    .sort((a, b) => String(a.due).localeCompare(String(b.due)) || a.note.file.localeCompare(b.note.file));
  const startedTopics = new Set(notes.filter(isTested).map((note) => note.topic));
  const untested = eligible
    .filter((note) => !isTested(note) && note.status !== "known" && (options.topic !== undefined || startedTopics.has(note.topic)))
    .sort((a, b) => a.lastReviewed.localeCompare(b.lastReviewed) || a.file.localeCompare(b.file))
    .slice(0, options.untestedLimit ?? DEFAULT_UNTESTED_LIMIT)
    .map((note) => ({ note, ...standing(note), reason: "untested" as const }));
  return [...due, ...untested];
}

function isInScope(note: ConceptNote, options: ReviewOptions): boolean {
  return options.topic === undefined ? !options.skipTopics?.some((topic) => sameTopic(topic, note.topic)) : sameTopic(options.topic, note.topic);
}

function sameTopic(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

function isTested(note: ConceptNote): boolean {
  return note.evidence.some((entry) => entry.label !== null);
}

function answerDays(evidence: readonly Evidence[]): AnswerDay[] {
  const days = new Map<string, AnswerDay>();
  for (const { date, label } of evidence) {
    if (label !== null) {
      const day = days.get(date) ?? { date, right: true, shown: false };
      days.set(date, { date, right: day.right && RIGHT_LABELS.has(label), shown: day.shown || label === "shifted" || RIGHT_LABELS.has(label) });
    }
  }
  return [...days.values()];
}

function statusFrom(days: readonly AnswerDay[]): Status {
  const rightDays = days.filter((day) => day.right).length;
  if (rightDays >= DAYS_TO_KNOWN && days.at(-1)?.right) {
    return "known";
  }
  return days.some((day) => day.shown) ? "shaky" : "new";
}

function gap(status: Status, last: AnswerDay, streak: number): number {
  if (!last.right) {
    return RETRY_GAP;
  }
  if (status !== "known") {
    return SHAKY_GAP;
  }
  return streak > DAYS_TO_KNOWN ? LATER_KNOWN_GAP : FIRST_KNOWN_GAP;
}

function rightStreak(days: readonly AnswerDay[]): number {
  return days.length - 1 - days.findLastIndex((day) => !day.right);
}

function withEarlierKnown(note: ConceptNote): ConceptNote {
  const earlier = earlierKnown(note);
  return earlier ? { ...note, evidence: [earlier, ...note.evidence] } : note;
}

function earlierKnown(note: ConceptNote): Evidence | null {
  const firstAnswer = note.evidence.find((entry) => entry.label !== null);
  if (note.status !== "known" || !firstAnswer || note.lastReviewed >= firstAnswer.date) {
    return null;
  }
  return { date: note.lastReviewed || addDays(firstAnswer.date, -1), label: "knew", text: EARLIER_KNOWN_TEXT };
}

function withEarlierKnownLine(text: string, note: ConceptNote): string {
  const earlier = earlierKnown(note);
  return earlier ? text.replace(FIRST_ANSWER_LINE, (line) => `- ${earlier.date} (${earlier.label}): ${earlier.text}\n${line}`) : text;
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function parseEvidence(text: string): Evidence[] {
  const section = EVIDENCE_SECTION.exec(text)?.[1] ?? "";
  return section
    .split("\n")
    .flatMap((line) => {
      const match = EVIDENCE_LINE.exec(line);
      return match ? [{ date: match[1], label: toLabel(match[2]), text: match[3] }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

function toLabel(value: string | undefined): Label | null {
  return value !== undefined && LABEL.test(value) ? (value as Label) : null;
}

function property(properties: string, name: string): string {
  const value = new RegExp(`^${name}:[ \\t]*(.*)$`, "m").exec(properties)?.[1] ?? "";
  return value.replace(/\s+#.*$/, "").trim().replace(/^(["'])(.*)\1$/, "$2");
}

function setProperty(text: string, name: string, value: string): string {
  return text.replace(FRONTMATTER, (frontmatter) => frontmatter.replace(new RegExp(`^${name}:.*$`, "m"), `${name}: ${value}`));
}
