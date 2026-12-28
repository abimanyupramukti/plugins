import { escapeHtml } from "./highlight.mts";

export interface SourceLine {
  text: string;
  number: number;
}

export interface CiteSource {
  label: string;
  url: string;
}

export type AssetType = "image" | "gif" | "video";

export interface ImageAsset {
  thumb: string | null;
  original: string;
  type: AssetType;
}

export interface Resolvers {
  image(source: string): ImageAsset;
  documentLink(href: string): string | null;
  scene(source: string): string | null;
}

export interface InlineContext {
  resolvers: Resolvers;
  sources: CiteSource[];
  warnings: string[];
  codeSpans?: string[];
  partWords?: PartWord[] | null;
}

export interface PartWord {
  part: string;
  line: number;
}

export class DocumentError extends Error {
  readonly line: number;

  constructor(message: string, line: number) {
    super(`line ${line}: ${message}`);
    this.line = line;
  }
}

const URL = String.raw`((?:[^()\s]|\([^()\s]*\))+)`;
const CODE_SPAN = String.raw`(?<!\x60)(\x60+)(?!\x60)([\s\S]+?)(?<!\x60)\1(?!\x60)`;
const TERM_TIP = String.raw`\[([^\]]+)\]\{([^{}]+)\}`;
const SPAN = new RegExp(String.raw`${CODE_SPAN}|!\[([^\]]*)\]\(${URL}\)|\[([^\]]+)\]\(${URL}\)(\{cite\})?|${TERM_TIP}`, "g");
const CODE_SPANS = new RegExp(CODE_SPAN, "g");
const LIST_ITEM = /^\s{0,3}([-*]|\d+[.)])\s+(.*)$/;
const PIPE = /(?<!\\)\|/;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const STASH_OPEN = "\u0001";
const STASH_CLOSE = "\u0002";
const STASH_REFERENCE = new RegExp(`${STASH_OPEN}(\\d+)${STASH_CLOSE}`, "g");

export function renderInline(text: string, context: InlineContext, line: number, lineOfLink: (url: string) => number = () => line): string {
  const stash: string[] = [];
  const keep = (html: string) => `${STASH_OPEN}${stash.push(html) - 1}${STASH_CLOSE}`;
  try {
    const stashed = text.replace(SPAN, (_match, run?: string, code?: string, alt?: string, source?: string, label?: string, url?: string, cite?: string, term?: string, meaning?: string) => {
      if (code !== undefined) {
        const content = codeContent(run ?? "", code);
        context.codeSpans?.push(content);
        return keep(`<code>${escapeHtml(content)}</code>`);
      }
      if (source !== undefined) {
        return keep(assetTileHtml(context.resolvers.image(source), alt ?? ""));
      }
      if (term !== undefined) {
        return keep(renderTermTip(term, meaning ?? "", context, line));
      }
      return keep(renderLink(label ?? "", url ?? "", cite !== undefined, context, lineOfLink(url ?? "")));
    });
    const emphasised = escapeHtml(stashed)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(?<![*\w])\*(?![\s*])(.+?)(?<![\s*])\*(?![*\w])/g, "<em>$1</em>")
      .replace(/==(.+?)==/g, "<mark>$1</mark>");
    return emphasised.replace(STASH_REFERENCE, (_match, index: string) => stash[Number(index)] ?? "");
  } catch (error) {
    throw error instanceof DocumentError ? error : new DocumentError(error instanceof Error ? error.message : String(error), line);
  }
}

export function renderProse(lines: SourceLine[], context: InlineContext): string {
  const html: string[] = [];
  let paragraph: SourceLine[] = [];
  let list: { ordered: boolean; items: SourceLine[][] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      html.push(`<p>${inline(paragraph)}</p>`);
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list) {
      const tag = list.ordered ? "ol" : "ul";
      html.push(`<${tag}>${list.items.map((item) => `<li>${inline(item)}</li>`).join("")}</${tag}>`);
      list = null;
    }
  };
  const inline = (parts: SourceLine[]) => {
    const first = parts[0]?.number ?? 0;
    const lineOfLink = (url: string) => parts.find((part) => part.text.includes(`](${url})`))?.number ?? first;
    return renderInline(parts.map((part) => part.text.trim()).join(" "), context, first, lineOfLink);
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line) {
      continue;
    }
    if (startsTable(line.text, lines[index + 1]?.text)) {
      flushParagraph();
      flushList();
      let end = index + 2;
      while (PIPE.test(lines[end]?.text ?? "")) {
        end += 1;
      }
      html.push(renderTable(line, lines.slice(index + 2, end), context));
      index = end - 1;
      continue;
    }
    if (line.text.trim() === "") {
      flushParagraph();
      flushList();
      continue;
    }
    const item = LIST_ITEM.exec(line.text);
    if (item?.[1]) {
      flushParagraph();
      const ordered = /\d/.test(item[1]);
      if (list && list.ordered !== ordered) {
        flushList();
      }
      list ??= { ordered, items: [] };
      list.items.push([{ text: item[2] ?? "", number: line.number }]);
    } else if (list) {
      list.items.at(-1)?.push(line);
    } else {
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();
  return html.join("");
}

export function withoutCodeSpans(text: string): string {
  return text.replace(CODE_SPANS, " ");
}

export function splitLabel(text: string): [string, string | null] {
  const at = text.lastIndexOf(" | ");
  return at === -1 ? [text.trim(), null] : [text.slice(0, at).trim(), text.slice(at + 3).trim()];
}

export function slugify(text: string): string {
  return plainText(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function decodedUrlPart(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export function sectionAnchor(fragment: string): string {
  return `#${slugify(splitLabel(decodedUrlPart(fragment))[0]) || fragment}`;
}

export function splitCells(text: string): string[] {
  const inner = text.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "");
  return inner.split(PIPE).map((cell) => cell.replace(/\\\|/g, "|").trim());
}

function startsTable(header: string, rule: string | undefined): boolean {
  return rule !== undefined && PIPE.test(header) && PIPE.test(rule) && TABLE_RULE.test(rule) && splitCells(header).length === splitCells(rule).length;
}

function renderTable(header: SourceLine, rows: SourceLine[], context: InlineContext): string {
  const headings = splitCells(header.text);
  const row = (tag: "th" | "td", cells: string[], line: number) => `<tr>${cells.map((cell) => `<${tag}>${renderInline(cell, context, line)}</${tag}>`).join("")}</tr>`;
  const body = rows.map((line) => {
    const cells = splitCells(line.text);
    if (cells.length !== headings.length) {
      throw new DocumentError(`this table row has ${cells.length} cells but the header has ${headings.length}; write a pipe inside a cell as \\|`, line.number);
    }
    return row("td", cells, line.number);
  });
  return `<div class="table-scroll"><table class="table"><thead>${row("th", headings, header.number)}</thead><tbody>${body.join("")}</tbody></table></div>`;
}

export function plainText(markdown: string): string {
  const code: string[] = [];
  const stashed = markdown.replace(CODE_SPANS, (_match, run: string, content: string) => `${STASH_OPEN}${code.push(codeContent(run, content)) - 1}${STASH_CLOSE}`);
  const stripped = stashed.replace(/!?\[([^\]]*)\]\([^)]*\)(\{cite\})?/g, "$1").replace(new RegExp(TERM_TIP, "g"), "$1").replace(/\*\*|==|(?<![*\w])\*|\*(?![*\w])/g, "");
  return stripped.replace(STASH_REFERENCE, (_match, index: string) => code[Number(index)] ?? "").trim();
}

function codeContent(run: string, content: string): string {
  const padded = run.length > 1 && content.startsWith(" ") && content.endsWith(" ") && content.trim() !== "";
  return padded ? content.slice(1, -1) : content;
}

function assetTileHtml(asset: ImageAsset, caption: string): string {
  const attributes = `data-asset data-type="${asset.type}" data-original="${escapeAttribute(asset.original)}" data-caption="${escapeAttribute(caption)}"`;
  const picture = asset.thumb === null ? "" : `<img src="${escapeAttribute(asset.thumb)}" alt="${escapeAttribute(caption)}">`;
  return `<button type="button" class="zoom inline${asset.thumb === null ? " plain" : ""}" ${attributes} aria-label="Open ${escapeAttribute(caption || asset.type)}">${picture}</button>`;
}

export function escapeAttribute(text: string): string {
  return escapeHtml(text).replace(/"/g, "&quot;");
}

function renderPartWord(label: string, part: string, context: InlineContext, line: number): string {
  if (!context.partWords) {
    throw new DocumentError(`[${label}](part:${part}) points at a part of a figure, so it only works inside a sim block`, line);
  }
  context.partWords.push({ part, line });
  return `<span class="sim-word" tabindex="0" data-sim-part="${escapeAttribute(part)}">${renderInline(label, context, line)}</span>`;
}

function renderLink(label: string, url: string, cite: boolean, context: InlineContext, line: number): string {
  if (url.startsWith("part:")) {
    return renderPartWord(label, url.slice("part:".length), context, line);
  }
  const absolute = /^[a-z][a-z0-9+.-]*:/i.test(url);
  if ((absolute && !/^(https?|mailto):/i.test(url)) || url.startsWith("//")) {
    throw new DocumentError(`link "${url}" is not http, https or mailto`, line);
  }
  const href = linkTarget(url, absolute, context);
  if (href === null) {
    context.warnings.push(`line ${line}: link [${label}](${url}) goes to a note with no kind:, so no page is built for it; shown as plain text`);
    return cite ? `[${escapeHtml(label)}]` : renderInline(label, context, line);
  }
  const external = /^https?:/i.test(url);
  const attributes = `href="${escapeAttribute(href.replace(/"/g, "%22"))}"${external ? ' target="_blank" rel="noopener"' : ""}`;
  if (cite) {
    context.sources.push({ label, url });
    return `<a class="cite" ${attributes}>[${escapeHtml(label)}]</a>`;
  }
  return `<a ${attributes}>${renderInline(label, context, line)}</a>`;
}

function linkTarget(url: string, absolute: boolean, context: InlineContext): string | null {
  if (url.startsWith("#")) {
    return sectionAnchor(url.slice(1));
  }
  return !absolute && /\.md(#.*)?$/i.test(url) ? context.resolvers.documentLink(url) : url;
}

function renderTermTip(term: string, meaning: string, context: InlineContext, line: number): string {
  if (meaning.trim() === "" || meaning.trim() === "cite") {
    throw new DocumentError(`term "${term}" needs its meaning: [${term}]{plain words}; a citation is [${term}](url){cite}`, line);
  }
  return `<span class="tip" tabindex="0"><dfn>${renderInline(term, context, line)}</dfn><span class="tip-text" role="tooltip">${renderInline(meaning.trim(), context, line)}</span></span>`;
}
