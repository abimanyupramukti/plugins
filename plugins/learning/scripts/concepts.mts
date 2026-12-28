import { readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { type ConceptNote, latestEvidence, parseNote, reviewList, standing, withStanding } from "../core/concept-notes.mts";
import { localToday, readNotes } from "../core/note-files.mts";

const USAGE = `Usage:
  concepts.mts review <concept folder> [--topic <name>] [--skip <topic>]... [--today YYYY-MM-DD]
  concepts.mts list <concept folder> [--topic <name>]
  concepts.mts update <note.md>...`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    topic: { type: "string" },
    skip: { type: "string", multiple: true },
    today: { type: "string" },
  },
});
const [command, ...paths] = positionals;

if (command === "review" && paths.length === 1) {
  await printReview(paths[0]);
} else if (command === "list" && paths.length === 1) {
  await printList(paths[0]);
} else if (command === "update" && paths.length > 0) {
  await updateNotes(paths);
} else {
  console.error(USAGE);
  process.exit(1);
}

async function printReview(folder: string): Promise<void> {
  const items = reviewList(await notesIn(folder), { today: values.today ?? localToday(), topic: values.topic, skipTopics: values.skip });
  if (items.length === 0) {
    console.log("Nothing is due.");
  }
  for (const item of items) {
    console.log(`${item.reason}\t${item.due ?? "-"}\t${item.status}\t${item.note.topic}\t${item.note.file}`);
    for (const entry of latestEvidence(item.note)) {
      console.log(`\tlast: ${entry.date} (${entry.label ?? "unlabelled"}) ${entry.text}`);
    }
  }
}

async function printList(folder: string): Promise<void> {
  for (const note of await notesIn(folder)) {
    if (values.topic === undefined || isTopic(note, values.topic)) {
      const { status, due } = standing(note);
      console.log(`${status}\t${due ?? "-"}\t${note.topic}\t${note.file}`);
    }
  }
}

async function notesIn(folder: string): Promise<ConceptNote[]> {
  const { notes, problems } = await readNotes(folder);
  problems.forEach((problem) => console.error(`skipped ${problem}`));
  const topic = values.topic;
  if (topic !== undefined && !notes.some((note) => isTopic(note, topic))) {
    console.error(`No topic is called "${topic}". Topics: ${[...new Set(notes.map((note) => note.topic))].sort().join(", ")}`);
    process.exit(1);
  }
  return notes;
}

function isTopic(note: ConceptNote, topic: string): boolean {
  return note.topic.toLowerCase() === topic.toLowerCase();
}

async function updateNotes(files: readonly string[]): Promise<void> {
  for (const file of files) {
    const text = await readFile(file, "utf8");
    const note = parseNote(basename(file), text);
    const { status, due } = standing(note);
    await writeFile(file, withStanding(text, note), "utf8");
    console.log(`${note.file}: ${note.status} → ${status}, next check ${due ?? "not planned"}`);
  }
}
