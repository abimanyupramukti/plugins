import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { type ConceptNote, parseNote } from "./concept-notes.mts";

const CONCEPT_PROPERTY = /^---\n(?:(?!---\n).*\n)*?concept:/;

export interface NoteFolder {
  notes: ConceptNote[];
  problems: string[];
}

export async function readNotes(folder: string): Promise<NoteFolder> {
  const names = (await readdir(folder)).filter((name) => name.endsWith(".md")).sort();
  const texts = await Promise.all(names.map(async (name) => ({ name, text: await readFile(join(folder, name), "utf8") })));
  const notes: ConceptNote[] = [];
  const problems: string[] = [];
  for (const { name, text } of texts.filter((file) => CONCEPT_PROPERTY.test(file.text))) {
    try {
      notes.push(parseNote(name, text));
    } catch (error) {
      problems.push((error as Error).message);
    }
  }
  return { notes, problems };
}

export function localToday(now = new Date()): string {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}
