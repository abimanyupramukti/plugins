import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { buildPage, checkPicture, type Idea, parseTopic } from "../core/topic-page.mts";

const root = new URL("../", import.meta.url);
const untried: Idea = { name: "Shader calls", question: "How many calls for `10 × 10` pixels?", tried: false };
const tried: Idea = { ...untried, tried: true, answer: "One per pixel, so 100." };

const read = (path: string) => readFile(new URL(path, root), "utf8");
const topicJson = (idea: Idea) => JSON.stringify({ title: "Shaders", ideas: [idea] });

async function page(idea: Idea, pictures: ReadonlyArray<[string, string]> = []): Promise<string> {
  return buildPage(parseTopic(topicJson(idea)), {
    template: await read("template/page.html"),
    tokens: "",
    script: "",
    pictures: new Map(pictures),
    standings: new Map([["Shader.md", { status: "shaky", due: "2026-12-29" }]]),
  });
}

for (const field of ["answer", "before", "picture", "pictureLabel"] as const) {
  test(`an untried idea with ${field} is refused`, () => {
    assert.throws(() => parseTopic(topicJson({ ...untried, [field]: "x" })), new RegExp(`isn't tried yet, so it can't have: ${field}`));
  });
}

test("an untried idea with sources is refused, because a link can hold the answer", () => {
  assert.throws(() => parseTopic(topicJson({ ...untried, sources: [{ label: "Docs", url: "https://example.com" }] })), /can't have: sources/);
});

test("an untried idea asks for a typed answer", async () => {
  const html = await page(untried);
  assert.match(html, /<textarea/);
  assert.match(html, /<code>10 × 10<\/code>/);
});

test("a tried idea keeps its answer closed and has no form", async () => {
  const html = await page(tried);
  assert.match(html, /<details><summary>Show the answer<\/summary><p class="answer">One per pixel, so 100\./);
  assert.doesNotMatch(html, /<textarea/);
});

test("a tried idea without an answer is refused", () => {
  assert.throws(() => parseTopic(topicJson({ ...untried, tried: true })), /needs an answer/);
});

test("a shifted answer shows the old belief before the new one", async () => {
  const html = await page({ ...tried, before: "One call draws everything." });
  assert.ok(html.indexOf("One call draws everything.") < html.indexOf("One per pixel, so 100."));
});

test("status and next check come from the concept note", async () => {
  const html = await page({ ...tried, note: "Shader.md" });
  assert.match(html, /shaky<\/span><\/td><td>2026-12-29/);
});

test("a picture needs a label and its file", async () => {
  assert.throws(() => parseTopic(topicJson({ ...tried, picture: "a.html" })), /needs a pictureLabel/);
  await assert.rejects(page({ ...tried, picture: "a.html", pictureLabel: "A" }), /a\.html is missing/);
});

test("text and pictures can't break out of their place", async () => {
  const html = await page({ ...tried, answer: "<script>x</script> $& {{title}}", picture: "a.html", pictureLabel: 'A "b"' }, [["a.html", '<p title="q">$&</p>']]);
  assert.match(html, /&lt;script&gt;x&lt;\/script&gt; \$&amp; \{\{title\}\}/);
  assert.match(html, /&lt;p title=&quot;q&quot;&gt;\$&amp;&lt;\/p&gt;/);
});

for (const html of ['<script src="https://cdn.example/x.js"></script>', '<img src="//example.com/a.png">', "<style>a{background:url(https://example.com/a.png)}</style>", '<script>fetch("https://example.com")</script>']) {
  test(`a picture that loads from the internet is refused: ${html.slice(0, 24)}`, () => {
    assert.throws(() => checkPicture("a.html", html), /must not load anything/);
  });
}

test("an SVG namespace is not a download, and viewport heights are refused", () => {
  assert.doesNotThrow(() => checkPicture("a.html", '<svg xmlns="http://www.w3.org/2000/svg"></svg>'));
  assert.throws(() => checkPicture("a.html", "<style>div{height:50vh}</style>"), /pixel heights/);
});

test("a source must be a web link", () => {
  assert.throws(() => parseTopic(topicJson({ ...tried, sources: [{ label: "Docs", url: "javascript:alert(1)" }] })), /http or https/);
});

test("the colours match the visuals plugin", async () => {
  assert.equal(await read("assets/tokens.css"), await read("../visuals/assets/tokens.css"));
});
