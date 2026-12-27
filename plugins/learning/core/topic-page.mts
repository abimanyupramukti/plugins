import type { Standing } from "./concept-notes.mts";

export interface Source {
  label: string;
  url: string;
}

export interface Idea {
  name: string;
  note?: string;
  question: string;
  code?: string;
  tried: boolean;
  answer?: string;
  before?: string;
  picture?: string;
  pictureLabel?: string;
  sources?: Source[];
}

export interface Topic {
  title: string;
  ideas: Idea[];
}

export interface PageParts {
  template: string;
  tokens: string;
  script: string;
  pictures: ReadonlyMap<string, string>;
  standings: ReadonlyMap<string, Standing>;
}

const ANSWER_FIELDS = ["answer", "before", "picture", "pictureLabel", "sources"] as const;
const REMOTE_RESOURCE = /(?:\bsrc\s*=|\bhref\s*=|url\(|@import|\bfetch\(|\bimport\b)[^>\n]*?(?:https?:)?\/\//i;
const VIEWPORT_HEIGHT = /\d(?:[sld]?vh|vmax|vmin|[sld]?vb)\b/;
const PICTURE_POLICY =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:";
const PICTURE_HEAD = `<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${PICTURE_POLICY}">`;
const REPORT_HEIGHT =
  "<script>new ResizeObserver(() => parent.postMessage({ pictureHeight: document.documentElement.offsetHeight }, '*')).observe(document.documentElement);</script>";

export function parseTopic(json: string): Topic {
  const topic = JSON.parse(json) as Topic;
  if (!topic.title || !Array.isArray(topic.ideas) || topic.ideas.length === 0) {
    throw new Error("The topic needs a title and at least one idea");
  }
  topic.ideas.forEach(checkIdea);
  return topic;
}

export function checkPicture(name: string, html: string): void {
  if (REMOTE_RESOURCE.test(html)) {
    throw new Error(`${name}: a picture must not load anything from the internet`);
  }
  if (VIEWPORT_HEIGHT.test(html)) {
    throw new Error(`${name}: use pixel heights, because the page sets the picture's height from its content`);
  }
}

export function buildPage(topic: Topic, parts: PageParts): string {
  const slots: Record<string, string> = {
    title: escapeHtml(topic.title),
    tokens: parts.tokens,
    standings: topic.ideas.map((idea) => standingRow(idea, parts.standings)).join("\n"),
    ideas: topic.ideas.map((idea, index) => ideaSection(topic, idea, index, parts)).join("\n"),
    script: parts.script,
  };
  return parts.template.replace(/\{\{(\w+)\}\}/g, (_, slot: string) => slots[slot]);
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function checkIdea(idea: Idea): void {
  if (!idea.name || !idea.question || typeof idea.tried !== "boolean") {
    throw new Error(`Idea "${idea.name ?? ""}" needs a name, a question and tried: true or false`);
  }
  const revealed = ANSWER_FIELDS.filter((field) => idea[field] !== undefined);
  if (!idea.tried && revealed.length > 0) {
    throw new Error(`"${idea.name}" isn't tried yet, so it can't have: ${revealed.join(", ")}`);
  }
  if (idea.tried && !idea.answer) {
    throw new Error(`"${idea.name}" is tried, so it needs an answer`);
  }
  if (idea.picture && !idea.pictureLabel) {
    throw new Error(`"${idea.name}" has a picture, so it needs a pictureLabel that says what the picture shows`);
  }
  const unsafe = idea.sources?.find((source) => !/^https?:\/\//.test(source.url));
  if (unsafe) {
    throw new Error(`"${idea.name}": the source "${unsafe.label}" needs an http or https link`);
  }
}

function standingRow(idea: Idea, standings: PageParts["standings"]): string {
  const standing = idea.note ? standings.get(idea.note) : undefined;
  const status = standing?.status ?? "new";
  return `<tr><th scope="row">${inline(idea.name)}</th><td><span class="status ${status}">${status}</span></td><td>${standing?.due ?? "Not planned yet"}</td></tr>`;
}

function ideaSection(topic: Topic, idea: Idea, index: number, parts: PageParts): string {
  const code = idea.code ? `<pre><code>${escapeHtml(idea.code)}</code></pre>` : "";
  const body = idea.tried ? triedBody(idea, parts.pictures) : predictForm(topic, idea, index);
  return `<section class="idea"><h2>${inline(idea.name)}</h2><p class="question">${inline(idea.question)}</p>${code}${body}</section>`;
}

function predictForm(topic: Topic, idea: Idea, index: number): string {
  const intro = `${topic.title} · ${idea.name}\nQuestion: ${idea.question}`;
  return `<div class="predict" data-key="${escapeHtml(`${topic.title}/${idea.name}`)}" data-intro="${escapeHtml(intro)}">
<label for="predict-${index}">Your answer, in your own words</label>
<textarea id="predict-${index}" rows="4"></textarea>
<div class="actions"><button type="button">Copy for the chat</button><span role="status"></span></div>
</div>`;
}

function triedBody(idea: Idea, pictures: PageParts["pictures"]): string {
  const answer = idea.before
    ? `<dl class="shift"><div><dt>Before</dt><dd>${inline(idea.before)}</dd></div><div><dt>Now</dt><dd>${inline(idea.answer ?? "")}</dd></div></dl>`
    : `<p class="answer">${inline(idea.answer ?? "")}</p>`;
  return `<details><summary>Show the answer</summary>${answer}${pictureFrame(idea, pictures)}${sourceList(idea.sources ?? [])}</details>`;
}

function pictureFrame(idea: Idea, pictures: PageParts["pictures"]): string {
  if (!idea.picture) {
    return "";
  }
  const html = pictures.get(idea.picture);
  if (html === undefined) {
    throw new Error(`"${idea.name}": the picture ${idea.picture} is missing`);
  }
  return `<iframe class="picture" sandbox="allow-scripts" title="${escapeHtml(idea.pictureLabel ?? "")}" data-picture="${escapeHtml(`${PICTURE_HEAD}<body>${html}${REPORT_HEIGHT}`)}"></iframe>`;
}

function sourceList(sources: readonly Source[]): string {
  if (sources.length === 0) {
    return "";
  }
  return `<p class="sources">Source: ${sources.map((source) => `<a href="${escapeHtml(source.url)}">${escapeHtml(source.label)}</a>`).join(", ")}</p>`;
}

function inline(text: string): string {
  return escapeHtml(text).replace(/`([^`]+)`/g, "<code>$1</code>");
}
