import assert from "node:assert/strict";
import { test } from "node:test";
import { DocumentError, type Block, parseDocument } from "../core/document.mts";

const HEADER = "---\nkind: note\nid: n-1\ntitle: A note\n---\n";

function blocksOf(body: string): Block[] {
  return (parseDocument(HEADER + body)?.bands ?? []).flatMap((band) => band.cells.flatMap((cell) => cell.blocks));
}

function lineOfFailure(body: string, pattern: RegExp): number {
  try {
    parseDocument(HEADER + body);
  } catch (error) {
    assert.ok(error instanceof DocumentError, String(error));
    assert.match(error.message, pattern);
    return error.line;
  }
  assert.fail("expected the document to fail");
}

test("details holds a summary and a markdown body with code, and quote an optional source", () => {
  const [details, quote, bare] = blocksOf([
    "## S", "",
    "````details",
    "summary: Why does `$IPA` split?",
    "",
    "Because of **word splitting**:",
    "",
    "```sh",
    "ls $IPA",
    "```",
    "````", "",
    "```quote",
    "Quoting tells bash to treat characters as plain text.",
    "",
    "Second paragraph.",
    "source: [Bash manual](https://www.gnu.org/software/bash/manual/)",
    "```", "",
    "```quote",
    "Only the words.",
    "```", "",
  ].join("\n")) as [Extract<Block, { type: "details" }>, Extract<Block, { type: "quote" }>, Extract<Block, { type: "quote" }>];
  assert.equal(details.type, "details");
  assert.equal(details.summary, "Why does <code>$IPA</code> split?");
  assert.deepEqual(details.blocks.map((block) => block.type), ["prose", "code"]);
  assert.equal(quote.html, "<p>Quoting tells bash to treat characters as plain text.</p><p>Second paragraph.</p>");
  assert.equal(quote.source, '<a href="https://www.gnu.org/software/bash/manual/" target="_blank" rel="noopener">Bash manual</a>');
  assert.deepEqual([bare.html, bare.source], ["<p>Only the words.</p>", null]);
});

test("details and quote fail with their line when they cannot work", () => {
  assert.equal(lineOfFailure("## S\n\n````details\nno summary here\n````\n", /starts with "summary: …"/), 8);
  assert.equal(lineOfFailure("## S\n\n````details\nsummary: Only this\n````\n", /no body below its summary/), 8);
  assert.equal(lineOfFailure("## S\n\n```quote\nsource: nobody\n```\n", /the quote has no text/), 8);
  assert.equal(lineOfFailure("## S\n\n```quote\nText\nsource: [x](javascript:alert(1))\n```\n", /not http, https or mailto/), 10);
});
