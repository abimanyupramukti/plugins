import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { assembleDocumentTemplate } from "../core/assemble.mts";
import { BLOCK_TYPES, parseDocument } from "../core/document.mts";

const VISUALS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const DESIGN = await readFile(join(VISUALS_DIR, "references", "design.md"), "utf8");
const DOCUMENTS_DIR = join(VISUALS_DIR, "references", "documents");
const DOCUMENT_FILES = (await readdir(DOCUMENTS_DIR)).filter((name) => name.endsWith(".md")).sort();
const BLOCK_FILES = DOCUMENT_FILES.filter((name) => name.startsWith("blocks-"));
const readDocumentsFile = (name: string) => readFile(join(DOCUMENTS_DIR, name), "utf8");
const DOCUMENTS = (await Promise.all(DOCUMENT_FILES.map(readDocumentsFile))).join("\n");
const BLOCKS = new Map(await Promise.all(BLOCK_FILES.map(async (name) => [name, await readDocumentsFile(name)] as const)));
const INDEX = await readDocumentsFile("index.md");

const HEADER = "---\nkind: note\nid: n-1\ntitle: A note\n---\n";
const FENCE_NAME = /`{3,}([a-z][a-z-]*)/g;

interface CompositeRow {
  name: string;
  fences: string[];
}

function compositeRows(design: string): CompositeRow[] {
  const section = design.split("### Composites")[1]?.split("### Adding a composite")[0] ?? "";
  return section
    .split("\n")
    .filter((line) => line.startsWith("|") && !/^\|[-| ]+\|$/.test(line) && !line.startsWith("| Composite |"))
    .map((line) => {
      const [name = "", syntax = ""] = line.split("|").slice(1).map((cell) => cell.trim());
      return { name, fences: [...syntax.matchAll(FENCE_NAME)].map((match) => match[1] as string) };
    });
}

function sectionHeadings(text: string): string[] {
  return text
    .split("\n")
    .filter((line) => line.startsWith("## ") && line !== "## Contents")
    .map((line) => line.slice(3));
}

function markdownExamples(documents: string): string[] {
  const examples: string[] = [];
  let fence = "";
  let body: string[] = [];
  for (const line of documents.split("\n")) {
    if (fence === "") {
      const opening = /^(`{3,})markdown$/.exec(line);
      fence = opening?.[1] ?? "";
      body = [];
    } else if (line === fence) {
      examples.push(body.join("\n"));
      fence = "";
    } else {
      body.push(line);
    }
  }
  return examples;
}

function parseExample(example: string): void {
  const text = example.startsWith("---\n") ? example : `${HEADER}\n## S\n\n${example}\n`;
  assert.ok(parseDocument(text), example);
}

function rendererKey(type: string): RegExp {
  return new RegExp(`const BLOCK_RENDERERS = \\{[^}]*\\n  ${type.includes("-") ? `"${type}"` : type}: `);
}

test("every block composite in design.md has a section in a documents/blocks-*.md file", () => {
  const section = [...BLOCKS.values()].join("\n");
  const missing = compositeRows(DESIGN)
    .flatMap((row) => row.fences.map((fence) => ({ row: row.name, fence })))
    .filter(({ fence }) => !new RegExp(`^\`{3,}${fence}\\b`, "m").test(section));
  assert.deepEqual(missing, []);
});

test("every block composite in design.md is a parser block type with a renderer in the assembled page", async () => {
  const template = await assembleDocumentTemplate();
  const lacking = compositeRows(DESIGN)
    .flatMap((row) => row.fences.map((fence) => ({ row: row.name, type: BLOCK_TYPES.includes(fence as never) ? fence : "code" })))
    .filter(({ type }) => !rendererKey(type).test(template));
  assert.deepEqual(lacking, []);
});

test("every stylesheet in template/components is part of the assembled page", async () => {
  const template = await assembleDocumentTemplate();
  const stylesheets = (await readdir(join(VISUALS_DIR, "template", "components"))).filter((name) => name.endsWith(".css"));
  const left = [];
  for (const name of stylesheets) {
    const css = await readFile(join(VISUALS_DIR, "template", "components", name), "utf8");
    if (!template.includes(css)) {
      left.push(name);
    }
  }
  assert.deepEqual(left, []);
});

test("documents/index.md lists every block section with its file", () => {
  const unlisted = [...BLOCKS].flatMap(([file, text]) =>
    sectionHeadings(text).filter((heading) => !INDEX.includes(`\`${file}\` §${heading}`)).map((heading) => `${file} §${heading}`),
  );
  assert.deepEqual(unlisted, []);
});

test("every markdown example in the documents references builds into a document", () => {
  const examples = markdownExamples(DOCUMENTS);
  assert.ok(examples.length > 10, `found ${examples.length} examples`);
  for (const example of examples) {
    parseExample(example);
  }
});

test("a fenced block the parser rejects is caught", () => {
  assert.throws(() => parseExample("```evidence\nstatus: done\n```"), /claim/);
});
