import assert from "node:assert/strict";
import { test } from "node:test";
import { parseNote, reviewList, type Standing, standing, withStanding } from "../core/concept-notes.mts";

const noteText = (evidence: readonly string[], status = "new", topic = "Graphics") => `---
concept: "shader"
topic: ${topic}
status: ${status}
created: 2026-12-01
last_reviewed: 2026-12-01
---
## In one line

One function per pixel.

## Evidence

${evidence.map((line) => `- ${line}`).join("\n")}

## Source

- 2026-01-01 (knew): not evidence
`;

const note = (evidence: readonly string[], status?: string, topic?: string, file = "Shader.md") => parseNote(file, noteText(evidence, status, topic));

const cases: ReadonlyArray<readonly [string, string[], string, Standing]> = [
  ["knew once", ["2026-12-10 (knew): a"], "new", { status: "shaky", due: "2026-12-17" }],
  ["reasoned once", ["2026-12-10 (reasoned): a"], "new", { status: "shaky", due: "2026-12-17" }],
  ["learned only", ["2026-12-10 (learned): a"], "new", { status: "new", due: "2026-12-11" }],
  ["shifted only", ["2026-12-10 (shifted): a"], "new", { status: "shaky", due: "2026-12-11" }],
  ["wrong only", ["2026-12-10 (wrong): a"], "new", { status: "new", due: "2026-12-11" }],
  ["two right answers on one day", ["2026-12-10 (knew): a", "2026-12-10 (reasoned): b"], "new", { status: "shaky", due: "2026-12-17" }],
  ["right answers on two days", ["2026-12-10 (reasoned): a", "2026-12-17 (knew): b"], "shaky", { status: "known", due: "2027-01-16" }],
  ["right answers on three days", ["2026-10-01 (knew): a", "2026-10-08 (knew): b", "2026-11-07 (knew): c"], "shaky", { status: "known", due: "2027-02-05" }],
  ["wrong after known", ["2026-12-01 (knew): a", "2026-12-08 (knew): b", "2026-12-20 (wrong): c"], "shaky", { status: "shaky", due: "2026-12-21" }],
  ["right then wrong on one day", ["2026-12-10 (reasoned): a", "2026-12-10 (wrong): b"], "new", { status: "shaky", due: "2026-12-11" }],
  ["an old known note answered right", ["2026-09-30: showed it", "2026-12-10 (knew): a"], "known", { status: "known", due: "2027-01-09" }],
  ["shifted then right on the same day", ["2026-12-10 (shifted): a", "2026-12-10 (reasoned): b"], "new", { status: "shaky", due: "2026-12-11" }],
  ["an old known note with no evidence answered right", ["2026-12-10 (reasoned): a"], "known", { status: "known", due: "2027-01-09" }],
  ["an old note without labels", ["2026-09-30: met it"], "shaky", { status: "shaky", due: null }],
  ["an old note with another remark in brackets", ["2026-11-27 (starting-point record): moved it"], "known", { status: "known", due: null }],
];

for (const [name, evidence, status, expected] of cases) {
  test(`standing after ${name}`, () => {
    assert.deepEqual(standing(note(evidence, status)), expected);
  });
}

test("update writes the status and the newest date, and nothing else", () => {
  const text = noteText(["2026-12-10 (reasoned): a", "2026-12-17 (knew): b"], "shaky");
  assert.equal(
    withStanding(text, parseNote("Shader.md", text)),
    text.replace("status: shaky", "status: known").replace("last_reviewed: 2026-12-01", "last_reviewed: 2026-12-17"),
  );
});

for (const [name, evidence, status] of [
  ["an old shaky note", ["2026-09-30: met it", "2026-12-10 (knew): a", "2026-12-17 (knew): b"], "shaky"],
  ["an old known note answered right", ["2026-09-30: showed it", "2026-12-10 (knew): a"], "known"],
  ["an old known note answered wrong", ["2026-09-30: showed it", "2026-12-10 (wrong): a"], "known"],
] as const) {
  test(`updating twice changes nothing more for ${name}`, () => {
    const text = noteText(evidence, status);
    const before = parseNote("Shader.md", text);
    const once = withStanding(text, before);
    const after = parseNote("Shader.md", once);
    assert.deepEqual(standing(after), standing(before));
    assert.equal(withStanding(once, after), once);
  });
}

test("a review puts due concepts first, then two old notes from started topics", () => {
  const notes = [
    note(["2026-12-01: met it"], "new", "Graphics", "Old A.md"),
    note(["2026-12-01: met it"], "new", "Graphics", "Old B.md"),
    note(["2026-12-01: met it"], "new", "Graphics", "Old C.md"),
    note(["2026-12-01: met it"], "new", "Git", "Other Topic.md"),
    note(["2026-12-10 (shifted): a"], "shaky", "Graphics", "Due.md"),
    note(["2026-12-20 (knew): a"], "shaky", "Graphics", "Later.md"),
  ];
  const files = (options: Parameters<typeof reviewList>[1]) => reviewList(notes, options).map((item) => `${item.reason} ${item.note.file}`);
  assert.deepEqual(files({ today: "2026-12-21" }), ["due Due.md", "untested Old A.md", "untested Old B.md"]);
  assert.deepEqual(files({ today: "2026-12-21", skipTopics: ["graphics"] }), []);
  assert.deepEqual(files({ today: "2026-12-21", topic: "git" }), ["untested Other Topic.md"]);
});

test("a note with an unknown status is refused by name", () => {
  assert.throws(() => note([], "learned"), /Shader\.md: status must be/);
});
