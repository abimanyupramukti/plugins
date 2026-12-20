import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { writeDocumentPage } from "../core/document-page.mts";
import { DEFAULT_EMOJIS, isSingleEmoji } from "../core/page-emoji.mts";
import { parsePlan } from "../core/visualize.mts";

const EMOJI_FROM_A_FUTURE_UNICODE = "\u{1FAFF}";

async function emojiOf(frontmatter: string): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "page-emoji-"));
  await mkdir(join(root, ".context"));
  const source = join(root, "page.md");
  await writeFile(source, `---\nkind: note\nid: n\ntitle: T\n${frontmatter}---\n\nText.\n`);
  const html = await readFile((await writeDocumentPage(source)).path, "utf8");
  const json = /id="doc-data">([\s\S]*?)<\/script>/.exec(html)?.[1];
  assert.ok(json);
  return (JSON.parse(json) as { emoji: string }).emoji;
}

test("any single emoji counts, with joined, flag, keycap and not yet released ones", () => {
  for (const emoji of ["🧊", "👩‍💻", "👍🏽", "🇮🇩", "1️⃣", "⚖️", EMOJI_FROM_A_FUTURE_UNICODE, ...Object.values(DEFAULT_EMOJIS)]) {
    assert.ok(isSingleEmoji(emoji), emoji);
  }
  for (const other of ["", "a", "1", "🧊🧊", "🧊 ice", "<b>"]) {
    assert.ok(!isSingleEmoji(other), other);
  }
});

test("a document shows its own emoji, or its kind's default", async () => {
  assert.equal(await emojiOf("emoji: 🧊\n"), "🧊");
  assert.equal(await emojiOf(""), DEFAULT_EMOJIS.note);
  await assert.rejects(emojiOf("emoji: ice\n"), /emoji must be one emoji, found "ice"/);
});

test("a plan shows its own emoji, or the plan default when it has none or an invalid one", () => {
  assert.equal(parsePlan("# P\nOutcome: x\nEmoji: 🚢\n").emoji, "🚢");
  assert.equal(parsePlan("# P\nOutcome: x\n").emoji, DEFAULT_EMOJIS.plan);
  assert.equal(parsePlan("# P\nEmoji: ship\n").emoji, DEFAULT_EMOJIS.plan);
});
