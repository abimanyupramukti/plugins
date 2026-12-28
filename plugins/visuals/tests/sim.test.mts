import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { writeDocumentPage } from "../core/document-page.mts";
import { type Block, DocumentError, parseDocument, type Resolvers, type Sim } from "../core/document.mts";
import { rehearseScene } from "../core/sim-scene.mts";
import { loadTemplateScripts } from "./load-template-scripts.mts";

const HEADER = "---\nkind: lesson\nid: l-1\ntitle: A lesson\n---\n\n## S\n\n";
const SCENE = `({
  draw(kit) {
    this.block = kit.group(kit.svg, "mark", "mark");
    kit.box(this.block, kit.iso(200, 200), { x: 0, y: 0, width: 10, depth: 10, height: 5 });
  },
  length(mode) { return mode === "one" ? 9 : 4; },
  paint(kit, time) { kit.move(this.block, time, 0); return [time, "ready"]; },
})`;

const SIM = [
  "```sim",
  "title: Moving a block",
  "scene: block.js",
  "size: 400x400",
  "text: |",
  "  Follow the [block](part:mark).",
  "modes: one = One at a time | all = All at once",
  "reads: Seconds | State",
  "question: What changes?",
  "a: Nothing",
  "b: It's **faster**",
  "answer: b",
  "truth: It took 4 seconds.",
  "after: 3",
  "explain: Because `all` starts together.",
  "```",
];

const resolversFor = (scene: string): Resolvers => ({ image: (source) => ({ thumb: null, original: source, type: "image" }), documentLink: (href) => href, scene: () => scene });
const parse = (lines: string[], scene = SCENE) => parseDocument(`${HEADER}${lines.join("\n")}\n`, resolversFor(scene));
const simOf = (lines: string[], scene = SCENE): Sim => {
  const block = parse(lines, scene)?.bands[0]?.cells[0]?.blocks[0] as Extract<Block, { type: "sim" }>;
  assert.equal(block.type, "sim");
  return block.sim;
};
const change = (from: string, to: string | null) => SIM.flatMap((line) => (line === from ? (to === null ? [] : [to]) : [line]));
const lineOf = (text: string) => HEADER.split("\n").length + SIM.indexOf(text);
const failsAt = (lines: string[], line: number, message: RegExp, scene = SCENE) =>
  assert.throws(() => parse(lines, scene), (error) => error instanceof DocumentError && error.line === line && message.test(error.message));

test("a sim block parses into its figure, modes and question", () => {
  const sim = simOf(SIM);
  assert.equal(sim.title, "Moving a block");
  assert.deepEqual(sim.size, { width: 400, height: 400 });
  assert.deepEqual(sim.modes, [{ id: "one", label: "One at a time" }, { id: "all", label: "All at once" }]);
  assert.deepEqual(sim.reads, ["Seconds", "State"]);
  assert.deepEqual(sim.question?.options, [{ key: "a", text: "Nothing" }, { key: "b", text: "It's faster" }]);
  assert.equal(sim.question?.after, 3);
  assert.match(sim.text, /<span class="sim-word" tabindex="0" data-sim-part="mark">block<\/span>/);
});

test("a sim block needs no question", () => {
  const end = SIM.indexOf("question: What changes?");
  assert.equal(simOf([...SIM.slice(0, end), "```"]).question, null);
});

test("a sim block written wrong fails at its line", () => {
  failsAt(change("title: Moving a block", null), lineOf("title: Moving a block"), /no title/);
  failsAt(change("size: 400x400", "size: 4000x400"), lineOf("size: 400x400"), /size/);
  failsAt(change("modes: one = One at a time | all = All at once", "modes: One | Two"), lineOf("modes: one = One at a time | all = All at once"), /id = Label/);
  failsAt(change("modes: one = One at a time | all = All at once", "modes: one = One | one = Two"), lineOf("modes: one = One at a time | all = All at once"), /same id/);
  failsAt(change("answer: b", "answer: c"), lineOf("answer: b"), /not one of the options/);
  failsAt(change("a: Nothing", "b: Nothing"), lineOf("question: What changes?"), /repeats an option letter/);
  failsAt(change("reads: Seconds | State", "reads: Seconds | "), lineOf("reads: Seconds | State"), /empty entry/);
  failsAt(change("truth: It took 4 seconds.", "truth: |"), lineOf("truth: It took 4 seconds."), /one sentence/);
  failsAt(change("after: 3", "after: soon"), lineOf("after: 3"), /seconds/);
  failsAt(change("after: 3", "after: 5"), lineOf("after: 3"), /stops at 4 s/);
  failsAt(change("question: What changes?", null), lineOf("question: What changes?"), /no question/);
  failsAt(change("  Follow the [block](part:mark).", "  Follow the [block](part:tile)."), lineOf("  Follow the [block](part:mark)."), /no part "tile"; it has mark/);
});

test("one-line text stays one paragraph", () => {
  const sim = simOf(change("text: |", "text: Look at the [block](part:mark) now.").filter((line) => !line.startsWith("  Follow")));
  assert.match(sim.text, /^<p>Look at the <span[^>]*>block<\/span> now\.<\/p>$/);
  assert.match(sim.question?.explain ?? "", /^<p>Because <code>/);
});

test("a part word outside a sim block fails", () => {
  assert.throws(() => parseDocument(`${HEADER}See [it](part:mark).\n`), /only works inside a sim block/);
});

test("the rehearsal refuses a scene that would break on the page", () => {
  const paint = (body: string) => `({ draw(kit) { this.line = kit.line(kit.svg, []); }, paint(kit, time, mode) { ${body} } })`;
  assert.throws(() => rehearseScene(paint("return [1];"), ["one"], 2), /returns 1 values in "one", but reads: names 2/);
  assert.throws(() => rehearseScene(paint("kit.points(this.line, [[time / 0, 1 - undefined]]); return [1];"), ["one"], 1), /broken number/);
  assert.throws(() => rehearseScene(paint("if (time > 1) { missing(); } return [1];"), ["one"], 1), /missing is not defined/);
  assert.throws(() => rehearseScene(paint("return [Math.random()];"), ["one"], 1), /line 1 uses Math\.random/);
  assert.throws(() => rehearseScene(paint("document.title = 1; return [1];"), ["one"], 1), /uses document/);
  assert.throws(() => rehearseScene(`({ draw(kit) { kit.shape(kit.svg, [], "red"); }, paint() { return [1]; } })`, ["one"], 1), /"red" is not a look/);
  assert.throws(() => rehearseScene(`({ draw() {}, length() { return this.x / 2; }, paint() { return [1]; } })`, ["one"], 1), /length returns NaN/);
  assert.throws(() => rehearseScene(`({ draw() {}, length() { return 4.3; }, paint(kit, time) { if (time > 4.1) { throw new Error("late"); } return [1]; } })`, ["one"], 1), /late/);
  assert.doesNotThrow(() => rehearseScene(`({ draw(kit) { kit.text(kit.svg, [1, 1], "Date of the import #100"); }, paint() { return [1]; } })`, ["one"], 1));
  assert.throws(() => rehearseScene("({ draw() {} })", ["one"], 1), /not an object with draw/);
  assert.throws(() => rehearseScene("({ draw( })", ["one"], 1));
  assert.throws(() => rehearseScene(paint("while (true) {}"), ["one"], 1), /timed out/);
});

test("a scene can't reach Node while it is rehearsed", () => {
  const reach = `({ draw(kit) { const make = kit.group["con" + "structor"]; make("return this")(); }, paint() { return [1]; } })`;
  assert.throws(() => rehearseScene(reach, ["one"], 1), /Code generation from strings disallowed/);
});

test("the example scene in the reference runs", async () => {
  const reference = await readFile(new URL("../references/documents/blocks-sim.md", import.meta.url), "utf8");
  const example = /```js\n([\s\S]*?)```/.exec(reference)?.[1] ?? "";
  assert.deepEqual(rehearseScene(example, ["one"], 1), { parts: new Set(["mark"]), lengths: new Map([["one", 4]]) });
});

test("the page holds the figure, a closed explanation and the scene", async () => {
  const root = await mkdtemp(join(tmpdir(), "sim-"));
  await mkdir(join(root, ".context"));
  await writeFile(join(root, "block.js"), SCENE);
  await writeFile(join(root, "lesson.md"), `${HEADER}${SIM.join("\n")}\n`);
  const { path: pagePath } = await writeDocumentPage(join(root, "lesson.md"));
  assert.match(await readFile(pagePath, "utf8"), /"type":"sim"/);
  await assert.rejects(async () => {
    await writeFile(join(root, "lost.md"), `${HEADER}${change("scene: block.js", "scene: lost.js").join("\n")}\n`);
    await writeDocumentPage(join(root, "lost.md"));
  }, /Scene not found/);
});

interface SimScripts extends Record<string, unknown> {
  renderSimBlock: (block: { sim: Sim }) => string;
  isSimModeOpen: (sim: Sim, index: number, guessed: boolean) => boolean;
  simTimeAfter: (time: number, elapsed: number, speed: number, length: number) => number;
  simVerdict: (question: Sim["question"], chosen: number) => string;
  simLockText: (sim: Sim, guessed: boolean) => string;
}

const scripts = await loadTemplateScripts<SimScripts>(
  ["core.js", "gallery.js", "sim-kit.js", "sim.js"],
  ["renderSimBlock", "isSimModeOpen", "simTimeAfter", "simVerdict", "simLockText"],
);

test("the markup offers every option plus I'm not sure, and hides the answer", () => {
  const html = scripts.renderSimBlock({ sim: simOf(SIM) });
  assert.equal(html.match(/data-sim-guess=/g)?.length, 3);
  assert.match(html, /I&#39;m not sure|I'm not sure/);
  assert.match(html, /data-sim-answer hidden/);
  assert.match(html, /viewBox="0 0 400 400" role="img" aria-label="Moving a block"/);
  assert.match(html, /role="radio" aria-checked="true"[^>]*data-value="one"/);
});

test("the first mode is open before a guess, and the rest open after it", () => {
  const sim = simOf(SIM);
  assert.deepEqual([0, 1].map((index) => scripts.isSimModeOpen(sim, index, false)), [true, false]);
  assert.equal(scripts.isSimModeOpen(sim, 1, true), true);
  assert.equal(scripts.isSimModeOpen({ ...sim, question: null }, 1, false), true);
  assert.equal(scripts.isSimModeOpen({ ...sim, modes: sim.modes.slice(0, 1) }, 0, false), false);
  assert.equal(scripts.simLockText(sim, false), "“All at once” opens after your guess.");
  assert.equal(scripts.simLockText(sim, true), "");
  assert.equal(scripts.simLockText({ ...sim, modes: sim.modes.slice(0, 1) }, false), "Play opens after your guess.");
});

test("time follows the speed, stops at the end and never runs backwards", () => {
  assert.equal(scripts.simTimeAfter(1, 0.04, 0, 9), 1.04);
  assert.equal(scripts.simTimeAfter(1, 0.04, 1, 9), 1.08);
  assert.equal(scripts.simTimeAfter(1, 5, 0, 9), 1.05);
  assert.equal(scripts.simTimeAfter(8.99, 0.04, 0, 9), 9);
  assert.equal(scripts.simTimeAfter(0, -0.01, 0, 9), 0);
});

test("the verdict repeats the guess without scolding", () => {
  const { question } = simOf(SIM);
  assert.equal(scripts.simVerdict(question, 1), "Your guess was right.");
  assert.equal(scripts.simVerdict(question, 0), "You guessed “Nothing”.");
  assert.equal(scripts.simVerdict(question, 2), "You weren't sure.");
});
