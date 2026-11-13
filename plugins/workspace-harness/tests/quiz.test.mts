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
type Attempt = { answers: (string | null)[]; scores: Scores };

interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const quiz = await loadTemplateScripts<{
  answerQuestion(questions: Question[], answers: (string | null)[], index: number, option: string): (string | null)[];
  createAnswers(questions: Question[]): (string | null)[];
  quizAnswersKey(documentId: string): string;
  restoreAnswers(questions: Question[], savedPicks: unknown): (string | null)[];
  savedPicks(answers: (string | null)[]): Record<string, string>;
  finishedAttempt(questions: Question[], before: (string | null)[], after: (string | null)[]): boolean;
  readAnswers(storage: Storage, documentId: string, questions: Question[]): (string | null)[];
  writeAnswers(storage: Storage, documentId: string, answers: (string | null)[]): boolean;
  recordPick(storage: Storage, documentId: string, questions: Question[], attempt: Attempt, index: number, option: string, date: string): Attempt;
  retakeQuiz(storage: Storage, documentId: string, questions: Question[], attempt: Attempt): Attempt;
  scoresBeforeAttempt(scores: Scores, progress: { done: boolean }): Scores;
  optionState(question: Question, picked: string | null, option: string): string;
  quizProgress(questions: Question[], answers: (string | null)[]): { answered: number; correct: number; total: number; done: boolean };
  quizStorageKey(documentId: string): string;
  readScores(storage: Storage, documentId: string): Scores;
  saveScore(storage: Storage, documentId: string, scores: Scores, progress: { correct: number; total: number }, date: string): Scores;
  writeScores(storage: Storage, documentId: string, scores: Scores): boolean;
  lastScoreText(scores: Scores): string;
  scoreLine(progress: { answered: number; correct: number; total: number; done: boolean }, earlier: Scores): string;
  renderQuestion(question: Question, index: number, picked: string | null): string;
}>(["quiz.js"], ["answerQuestion", "createAnswers", "quizAnswersKey", "restoreAnswers", "savedPicks", "finishedAttempt", "readAnswers", "writeAnswers", "recordPick", "retakeQuiz", "scoresBeforeAttempt", "optionState", "quizProgress", "quizStorageKey", "readScores", "saveScore", "writeScores", "lastScoreText", "scoreLine", "renderQuestion"]);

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

const freshAttempt = (storage: Storage): Attempt => ({ answers: quiz.readAnswers(storage, "q", QUESTIONS), scores: quiz.readScores(storage, "q") });
const pick = (storage: Storage, attempt: Attempt, index: number, option: string, date = "2026-11-13") => quiz.recordPick(storage, "q", QUESTIONS, attempt, index, option, date);

test("each pick is saved under the document id as a map from question index to option", () => {
  assert.equal(quiz.quizAnswersKey("l-1"), "quiz-answers:l-1");
  const storage = memoryStorage();
  const attempt = pick(storage, freshAttempt(storage), 1, "a");
  assert.deepEqual(attempt.answers, [null, "a"]);
  assert.equal(storage.values.get("quiz-answers:q"), '{"1":"a"}');
  assert.deepEqual(quiz.savedPicks(["b", null]), { 0: "b" });
});

test("reloading restores the picks, and so the states and the running score", () => {
  const storage = memoryStorage();
  pick(storage, pick(storage, freshAttempt(storage), 0, "b"), 1, "b");
  const restored = freshAttempt(storage);
  assert.deepEqual(restored.answers, ["b", "b"]);
  assert.deepEqual(quiz.quizProgress(QUESTIONS, restored.answers), { answered: 2, correct: 1, total: 2, done: true });
  assert.equal(quiz.optionState(QUESTIONS[0] as Question, restored.answers[0] ?? null, "b"), "wrong");
});

test("saved picks that no longer fit the quiz are dropped, the rest are kept", () => {
  assert.deepEqual(quiz.restoreAnswers(QUESTIONS, { 0: "a", 1: "z", 7: "a", "-1": "a", x: "a" }), ["a", null]);
  assert.deepEqual(quiz.restoreAnswers(QUESTIONS, { 0: "c" }), [null, null]);
  for (const garbage of [null, undefined, 3, "text", []]) {
    assert.deepEqual(quiz.restoreAnswers(QUESTIONS, garbage), [null, null]);
  }
  const storage = memoryStorage();
  storage.setItem("quiz-answers:q", "not json");
  assert.deepEqual(quiz.readAnswers(storage, "q", QUESTIONS), [null, null]);
});

test("the finishing pick, and only that pick, adds one entry to the score history", () => {
  assert.equal(quiz.finishedAttempt(QUESTIONS, ["a", null], ["a", "b"]), true);
  assert.equal(quiz.finishedAttempt(QUESTIONS, [null, null], ["a", null]), false);
  assert.equal(quiz.finishedAttempt(QUESTIONS, ["a", "b"], ["a", "b"]), false);
  const storage = memoryStorage();
  const half = pick(storage, freshAttempt(storage), 0, "a");
  assert.equal(half.scores.length, 0);
  assert.equal(storage.values.has("quiz-scores:q"), false);
  const done = pick(storage, half, 1, "b");
  assert.deepEqual(done.scores, [{ date: "2026-11-13", correct: 2, total: 2 }]);
  assert.equal(pick(storage, done, 1, "a"), done);
  assert.equal(quiz.readScores(storage, "q").length, 1);
  assert.equal(freshAttempt(storage).scores.length, 1);
});

test("a finished attempt shows the one before it as the last time, and shows itself after a retake", () => {
  const earlier = [{ date: "2026-11-01", correct: 1, total: 2 }];
  const storage = memoryStorage();
  storage.setItem("quiz-scores:q", JSON.stringify(earlier));
  const done = pick(storage, pick(storage, freshAttempt(storage), 0, "a"), 1, "b", "2026-11-13");
  const progress = quiz.quizProgress(QUESTIONS, done.answers);
  assert.deepEqual(quiz.scoresBeforeAttempt(done.scores, progress), earlier);
  assert.equal(quiz.scoreLine(progress, quiz.scoresBeforeAttempt(freshAttempt(storage).scores, progress)), "You got 2 of 2. Last time (2026-11-01): 1 of 2. Retake it in a few days to check it has stuck.");
  const again = quiz.retakeQuiz(storage, "q", QUESTIONS, done);
  const reopened = quiz.quizProgress(QUESTIONS, again.answers);
  assert.equal(quiz.scoreLine(reopened, quiz.scoresBeforeAttempt(again.scores, reopened)), "0 of 2 answered. Last time (2026-11-13): 2 of 2.");
});

test("a retake after a finished attempt clears the picks and keeps the history", () => {
  const storage = memoryStorage();
  const done = pick(storage, pick(storage, freshAttempt(storage), 0, "a"), 1, "b");
  const again = quiz.retakeQuiz(storage, "q", QUESTIONS, done);
  assert.deepEqual(again.answers, [null, null]);
  assert.deepEqual(again.scores, done.scores);
  assert.deepEqual(freshAttempt(storage).answers, [null, null]);
  assert.equal(quiz.readScores(storage, "q").length, 1);
  const second = pick(storage, pick(storage, again, 0, "b"), 1, "b", "2026-11-20");
  assert.deepEqual(second.scores.map((score) => [score.date, score.correct]), [["2026-11-13", 2], ["2026-11-20", 1]]);
});

test("a retake left half done adds nothing to the history and is restored on reload", () => {
  const storage = memoryStorage();
  const done = pick(storage, pick(storage, freshAttempt(storage), 0, "a"), 1, "b");
  const half = pick(storage, quiz.retakeQuiz(storage, "q", QUESTIONS, done), 0, "b");
  assert.equal(quiz.readScores(storage, "q").length, 1);
  assert.deepEqual(half.scores, done.scores);
  const reloaded = freshAttempt(storage);
  assert.deepEqual(reloaded.answers, ["b", null]);
  assert.equal(reloaded.scores.length, 1);
  const retakenAgain = quiz.retakeQuiz(storage, "q", QUESTIONS, reloaded);
  assert.equal(quiz.readScores(storage, "q").length, 1);
  assert.deepEqual(retakenAgain.answers, [null, null]);
});

test("when storage fails the quiz still works for the session", () => {
  assert.deepEqual(quiz.readAnswers(brokenStorage, "q", QUESTIONS), [null, null]);
  assert.equal(quiz.writeAnswers(brokenStorage, "q", ["a", null]), false);
  const start: Attempt = { answers: [null, null], scores: [] };
  const done = quiz.recordPick(brokenStorage, "q", QUESTIONS, quiz.recordPick(brokenStorage, "q", QUESTIONS, start, 0, "a", "d"), 1, "b", "d");
  assert.deepEqual(done.scores, [{ date: "d", correct: 2, total: 2 }]);
  assert.deepEqual(quiz.retakeQuiz(brokenStorage, "q", QUESTIONS, done).answers, [null, null]);
});

test("the quiz footer carries a Retake button that stays hidden until a question is answered", async () => {
  const quizSource = await readFile(join(dirname(fileURLToPath(import.meta.url)), "..", "skills", "visualize", "template", "quiz.js"), "utf8");
  assert.match(quizSource, /<button type="button" class="btn" data-retake hidden>Retake<\/button>/);
  assert.match(quizSource, /retakeButton\.hidden = progress\.answered === 0/);
});
