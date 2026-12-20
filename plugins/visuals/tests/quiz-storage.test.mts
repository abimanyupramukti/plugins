import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeDocumentPage } from "../core/document-page.mts";
import { loadTemplateScripts } from "./load-template-scripts.mts";

interface Question {
  prompt: string;
  options: { key: string; html: string }[];
  answer: string;
  feedback: string;
}

interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const TESTS_DIR = dirname(fileURLToPath(import.meta.url));
const COMPONENTS_DIR = join(TESTS_DIR, "..", "template", "components");

const quiz = await loadTemplateScripts<{
  storageAvailable(storage: Storage | null): boolean;
  formatQuizResult(page: { id: string; title: string }, questions: Question[], answers: (string | null)[], date: string): string;
  plainText(html: string): string;
  renderQuiz(block: { title: string | null; offset: number; last: boolean; questions: Question[] }): string;
}>(["core.js", "quiz.js"], ["storageAvailable", "formatQuizResult", "plainText", "renderQuiz"]);

function memoryStorage(): Storage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return { values, getItem: (key) => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value), removeItem: (key) => void values.delete(key) };
}

const throwing = () => {
  throw new DOMException("The document is sandboxed and lacks the 'allow-same-origin' flag.", "SecurityError");
};
const blockedStorage: Storage = { getItem: throwing, setItem: throwing, removeItem: throwing };
const forgetfulStorage: Storage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };

const question = (prompt: string, answer: string): Question => ({ prompt, options: [{ key: "a", html: "x" }, { key: "b", html: "y" }], answer, feedback: "f" });
const QUESTIONS = [question("What does <code>perform()</code> return?", "a"), question("Which runs in the background &amp; why?", "b"), question("Third?", "a")];
const PAGE = { id: "app-intents-0002", title: "Running in the app or in the background" };

test("storage counts as available only when a write reads back, and the probe is cleaned up", () => {
  const storage = memoryStorage();
  assert.equal(quiz.storageAvailable(storage), true);
  assert.equal(storage.values.size, 0);
  assert.equal(quiz.storageAvailable(blockedStorage), false);
  assert.equal(quiz.storageAvailable(forgetfulStorage), false);
  assert.equal(quiz.storageAvailable(null), false);
});

test("the result names the page, the score, each question marked right or wrong, and the date", () => {
  assert.equal(
    quiz.formatQuizResult(PAGE, QUESTIONS, ["a", "a", "a"], "2026-11-13"),
    [
      "Running in the app or in the background (app-intents-0002)",
      "Score: 2/3 · 2026-11-13",
      "1. ✓ right: What does perform() return?",
      "2. ✗ wrong: Which runs in the background & why?",
      "3. ✓ right: Third?",
    ].join("\n"),
  );
  assert.match(quiz.formatQuizResult(PAGE, QUESTIONS, ["a", null, null], "2026-11-13"), /Score: 1\/3[\s\S]*2\. – not answered: Which/);
});

test("prompts become plain text: inline tags dropped, block tags spaced, entities decoded, whitespace folded", () => {
  assert.equal(quiz.plainText("<p>Run <code>ls\n -la</code> &lt;here&gt; &quot;now&quot; &#39;ok&#39;</p>"), `Run ls -la <here> "now" 'ok'`);
  assert.equal(quiz.plainText("Before <strong>the user opens the app</strong>, can it?"), "Before the user opens the app, can it?");
  assert.equal(quiz.plainText('What prints?<div class="qblock"><pre><code>let a = 1</code></pre></div>'), "What prints? let a = 1");
});

test("the storage warning is drawn once, before the first quiz block, and starts hidden", () => {
  const first = quiz.renderQuiz({ title: null, offset: 0, last: false, questions: [QUESTIONS[0] as Question] });
  const last = quiz.renderQuiz({ title: null, offset: 1, last: true, questions: [QUESTIONS[1] as Question] });
  assert.match(first, /^<div class="cells quiz-storage" data-storage-warning hidden>.*<div class="callout warn"><span class="tag">Warning<\/span>/);
  assert.ok(first.includes('<textarea class="quiz-page-path" readonly rows="2" aria-label="Page path" data-page-path></textarea>'));
  assert.ok(!last.includes("data-storage-warning"));
  assert.ok(last.includes('<button type="button" class="btn" data-copy="" data-copy-result hidden><span>Copy result</span>'));
  assert.ok(last.includes('<textarea class="quiz-result" readonly hidden aria-label="Quiz result"></textarea>'));
});

test("the page embeds its own file URL so the warning can hand it to another browser", async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "quiz-storage-")));
  await mkdir(join(root, ".context"), { recursive: true });
  await cp(join(TESTS_DIR, "fixtures", "documents"), join(root, "course"), { recursive: true });
  const { path } = await writeDocumentPage(join(root, "course", "lesson-0001.md"));
  const html = await readFile(path, "utf8");
  assert.ok(html.includes(`"pageUrl":"${pathToFileURL(path).href}"`));
});

test("print hides the warning and the quiz buttons, and the footer wraps its actions under the score", async () => {
  const css = await readFile(join(COMPONENTS_DIR, "quiz.css"), "utf8");
  assert.match(css, /@media print \{\n    \.quiz-storage, \.quiz-actions, \.quiz-result \{ display: none; \}/);
  assert.match(css, /\.quiz-score \{ flex: 1 1 var\(--grid-min\);/);
  assert.match(quiz.renderQuiz({ title: null, offset: 0, last: true, questions: [QUESTIONS[0] as Question] }), /<footer class="l-split"/);
});
