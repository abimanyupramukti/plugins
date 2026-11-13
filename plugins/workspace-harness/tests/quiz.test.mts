import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseDocument } from "../core/document.mts";
import { loadTemplateScripts } from "./load-template-scripts.mts";

interface Question {
  prompt: string;
  options: { key: string; html: string }[];
  answer: string;
  feedback: string;
}

type Scores = { date: string; correct: number; total: number }[];

interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const quiz = await loadTemplateScripts<{
  answerQuestion(questions: Question[], answers: (string | null)[], index: number, option: string): (string | null)[];
  createAnswers(questions: Question[]): (string | null)[];
  optionState(question: Question, picked: string | null, option: string): string;
  quizProgress(questions: Question[], answers: (string | null)[]): { answered: number; correct: number; total: number; done: boolean };
  quizStorageKey(documentId: string): string;
  readScores(storage: Storage, documentId: string): Scores;
  saveScore(storage: Storage, documentId: string, scores: Scores, progress: { correct: number; total: number }, date: string): Scores;
  writeScores(storage: Storage, documentId: string, scores: Scores): boolean;
  lastScoreText(scores: Scores): string;
  scoreLine(progress: { answered: number; correct: number; total: number; done: boolean }, earlier: Scores): string;
  renderQuestion(question: Question, index: number, picked: string | null): string;
}>(["quiz.js"], ["answerQuestion", "createAnswers", "optionState", "quizProgress", "quizStorageKey", "readScores", "saveScore", "writeScores", "lastScoreText", "scoreLine", "renderQuestion"]);

const QUESTIONS: Question[] = [
  { prompt: "One?", options: [{ key: "a", html: "x" }, { key: "b", html: "y" }], answer: "a", feedback: "f1" },
  { prompt: "Two?", options: [{ key: "a", html: "x" }, { key: "b", html: "y" }], answer: "b", feedback: "f2" },
];

function memoryStorage(): Storage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return { values, getItem: (key) => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value) };
}

const brokenStorage: Storage = {
  getItem() {
    throw new Error("blocked");
  },
  setItem() {
    throw new Error("blocked");
  },
};

const HEADER = "---\nkind: lesson\nid: l-1\ntitle: L\n---\n\n## Check\n\n";
const parse = (quizBody: string) => parseDocument(`${HEADER}\`\`\`quiz\n${quizBody}\n\`\`\`\n`);

test("the build rejects a question with no answer or no feedback", () => {
  assert.throws(() => parse("question: Q?\na: one\nb: two\nfeedback: f"), /quiz question 1 has no answer/);
  assert.throws(() => parse("question: Q?\na: one\nb: two\nanswer: a"), /quiz question 1 has no feedback/);
  assert.throws(() => parse("question: Q?\na: one\nb: two\nanswer: c\nfeedback: f"), /not one of its options/);
});

test("the build warns when option word counts differ and stays quiet when they match", () => {
  assert.equal(parse("question: Q?\na: one two\nb: three four\nc: five six\nd: seven eight\nanswer: a\nfeedback: f")?.warnings.length, 0);
  const warnings = parse("question: Q?\na: one two three\nb: four\nanswer: a\nfeedback: f\n---\nquestion: R?\na: one\nb: two three\nanswer: b\nfeedback: f")?.warnings ?? [];
  assert.equal(warnings.length, 2);
  assert.match(warnings[0] ?? "", /quiz question 1 options have different word counts \(3, 1\)/);
  assert.match(warnings[1] ?? "", /quiz question 2/);
});

test("a question takes one try: the first pick locks it", () => {
  const first = quiz.answerQuestion(QUESTIONS, quiz.createAnswers(QUESTIONS), 0, "b");
  assert.deepEqual(first, ["b", null]);
  assert.equal(quiz.answerQuestion(QUESTIONS, first, 0, "a"), first);
  assert.equal(quiz.answerQuestion(QUESTIONS, first, 5, "a"), first);
  assert.equal(quiz.answerQuestion(QUESTIONS, first, 1, "z"), first);
});

test("options turn green for the right answer, rust for the wrong pick, and stay grey otherwise", () => {
  const [question] = QUESTIONS;
  assert.ok(question);
  assert.deepEqual(["a", "b"].map((key) => quiz.optionState(question, null, key)), ["idle", "idle"]);
  assert.deepEqual(["a", "b"].map((key) => quiz.optionState(question, "b", key)), ["correct", "wrong"]);
  assert.deepEqual(["a", "b"].map((key) => quiz.optionState(question, "a", key)), ["correct", "idle"]);
  const html = quiz.renderQuestion(question, 0, "b");
  assert.ok(html.includes('<button data-option="a" class="correct" disabled>'));
  assert.ok(html.includes('<button data-option="b" class="wrong" disabled>'));
  assert.ok(quiz.renderQuestion(question, 0, null).includes('<button data-option="a" class="idle">'));
});

test("progress counts answers and is done when every question is answered", () => {
  assert.deepEqual(quiz.quizProgress(QUESTIONS, [null, null]), { answered: 0, correct: 0, total: 2, done: false });
  assert.deepEqual(quiz.quizProgress(QUESTIONS, ["a", null]), { answered: 1, correct: 1, total: 2, done: false });
  assert.deepEqual(quiz.quizProgress(QUESTIONS, ["a", "a"]), { answered: 2, correct: 1, total: 2, done: true });
});

test("the score line reads like the hand-built quiz and shows the last score", () => {
  const progress = (answered: number, correct: number) => ({ answered, correct, total: 6, done: answered === 6 });
  assert.equal(quiz.scoreLine(progress(2, 1), []), "2 of 6 answered.");
  assert.equal(quiz.scoreLine(progress(6, 5), []), "You got 5 of 6. Retake it in a few days to check it has stuck.");
  const earlier = [{ date: "2026-11-01", correct: 3, total: 6 }, { date: "2026-11-08", correct: 4, total: 6 }];
  assert.equal(quiz.lastScoreText(earlier), " Last time (2026-11-08): 4 of 6.");
  assert.equal(quiz.scoreLine(progress(6, 5), earlier), "You got 5 of 6. Last time (2026-11-08): 4 of 6. Retake it in a few days to check it has stuck.");
});

test("scores are stored under the frontmatter id, not the page path", () => {
  assert.equal(quiz.quizStorageKey("app-intents-0001"), "quiz-scores:app-intents-0001");
  const storage = memoryStorage();
  const saved = quiz.saveScore(storage, "app-intents-0001", [], { correct: 4, total: 6 }, "2026-11-13");
  assert.deepEqual([...storage.values.keys()], ["quiz-scores:app-intents-0001"]);
  assert.deepEqual(saved, [{ date: "2026-11-13", correct: 4, total: 6 }]);
  assert.deepEqual(quiz.readScores(storage, "app-intents-0001"), saved);
  const second = quiz.saveScore(storage, "app-intents-0001", saved, { correct: 6, total: 6 }, "2026-11-20");
  assert.equal(second.length, 2);
  assert.equal(quiz.readScores(storage, "app-intents-0001").at(-1)?.correct, 6);
});

test("malformed stored scores are ignored", () => {
  const storage = memoryStorage();
  storage.setItem(quiz.quizStorageKey("x"), '[{"date":"d","correct":1,"total":2},{"nope":true},3]');
  assert.deepEqual(quiz.readScores(storage, "x"), [{ date: "d", correct: 1, total: 2 }]);
  storage.setItem(quiz.quizStorageKey("x"), "not json");
  assert.deepEqual(quiz.readScores(storage, "x"), []);
});

test("when storage fails the score still shows", () => {
  const saved = quiz.saveScore(brokenStorage, "x", [], { correct: 2, total: 2 }, "2026-11-13");
  assert.deepEqual(saved, [{ date: "2026-11-13", correct: 2, total: 2 }]);
  assert.equal(quiz.writeScores(brokenStorage, "x", saved), false);
  assert.deepEqual(quiz.readScores(brokenStorage, "x"), []);
  assert.equal(quiz.writeScores(null as never, "x", saved), false);
  assert.equal(quiz.scoreLine({ answered: 2, correct: 2, total: 2, done: true }, []), "You got 2 of 2. Retake it in a few days to check it has stuck.");
});

test("the question grid has two columns and one at 700px", async () => {
  const css = await readFile(join(dirname(fileURLToPath(import.meta.url)), "..", "skills", "visualize", "template", "components", "quiz.css"), "utf8");
  assert.match(css, /\.quiz-grid \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /@media \(max-width: 700px\) \{\n    \.quiz-grid \{ grid-template-columns: minmax\(0, 1fr\); \}/);
});
