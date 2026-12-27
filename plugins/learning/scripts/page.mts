import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { parseNote, type Standing, standing } from "../core/concept-notes.mts";
import { buildPage, checkPicture, parseTopic, type Topic } from "../core/topic-page.mts";

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "..");

const { values, positionals } = parseArgs({ allowPositionals: true, options: { notes: { type: "string" } } });

if (positionals.length !== 1) {
  console.error("Usage: page.mts <topic folder>/topic.json [--notes <concept folder>]");
  process.exit(1);
}

const topicFile = resolve(positionals[0]);
const folder = dirname(topicFile);
const topic = parseTopic(await readFile(topicFile, "utf8"));
const [template, script, tokens, pictures, standings] = await Promise.all([
  readFile(join(PLUGIN, "template", "page.html"), "utf8"),
  readFile(join(PLUGIN, "template", "page.js"), "utf8"),
  readFile(join(PLUGIN, "assets", "tokens.css"), "utf8"),
  readPictures(topic),
  readStandings(topic),
]);
const output = join(dirname(folder), `${basename(folder)}.html`);
await writeFile(output, buildPage(topic, { template, tokens, script, pictures, standings }), "utf8");
console.log(output);

async function readPictures({ ideas }: Topic): Promise<Map<string, string>> {
  const names = ideas.flatMap((idea) => (idea.picture ? [idea.picture] : []));
  return new Map(
    await Promise.all(
      names.map(async (name): Promise<[string, string]> => {
        const html = await readFile(join(folder, name), "utf8");
        checkPicture(name, html);
        return [name, html];
      }),
    ),
  );
}

async function readStandings({ ideas }: Topic): Promise<Map<string, Standing>> {
  const linked = ideas.flatMap(({ name, note }) => (note ? [{ name, note }] : []));
  if (linked.length > 0 && !values.notes) {
    throw new Error("The topic names concept notes, so pass their folder with --notes");
  }
  return new Map(
    await Promise.all(
      linked.map(async ({ name, note }): Promise<[string, Standing]> => [note, standing(parseNote(note, await readNote(name, note)))]),
    ),
  );
}

async function readNote(idea: string, note: string): Promise<string> {
  try {
    return await readFile(join(String(values.notes), note), "utf8");
  } catch {
    throw new Error(`"${idea}": there is no concept note called ${note}. Leave note out until it exists`);
  }
}
