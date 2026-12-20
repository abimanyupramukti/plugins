import type { Band, Block } from "./document.mts";
import { escapeHtml } from "./highlight.mts";

export interface BriefPoint {
  label: string;
  html: string;
}

export const BRIEF_SIZE = 3;
const LABELLED_POINT = /^([^:]{1,32}):\s+(\S.*)$/;
const LONGEST_GIST = 150;

export function splitBriefPoint(point: string): { label: string; text: string } | null {
  const match = LABELLED_POINT.exec(point);
  return match?.[1] && match[2] ? { label: match[1].trim(), text: match[2] } : null;
}

export function briefFromBands(bands: Band[]): BriefPoint[] {
  return bands
    .flatMap((band) => {
      const html = firstGist(band.cells.flatMap((cell) => cell.blocks));
      return html === null ? [] : [{ label: band.title, html }];
    })
    .slice(0, BRIEF_SIZE);
}

function firstGist(blocks: Block[]): string | null {
  for (const block of blocks) {
    const gist = gistOf(block);
    if (gist) {
      return gist;
    }
  }
  return null;
}

function gistOf(block: Block): string | null {
  switch (block.type) {
    case "prose":
    case "quote":
      return firstSentence(block.html);
    case "callout":
      return firstGist(block.blocks);
    case "explain":
      return escapeHtml(block.scene.parts.map((part) => part.name).join(" → "));
    case "evidence":
      return block.rows[0] ? firstSentence(`<p>${block.rows[0].claim}</p>`) : null;
    case "options": {
      const chosen = block.options.find((option) => option.status === "chosen");
      return chosen ? `${chosen.title}: ${chosen.reason}` : null;
    }
    case "course":
      return block.groups[0] ? escapeHtml(block.groups[0].items.slice(0, BRIEF_SIZE).map((item) => item.title).join(", ")) : null;
    default:
      return null;
  }
}

function firstSentence(html: string): string | null {
  const withoutNotes = html.replace(/<span class="tip-text"[^>]*>.*?<\/span>/gs, "").replace(/<a class="cite"[^>]*>.*?<\/a>/gs, "");
  const paragraphs = [...withoutNotes.matchAll(/<(p|li)\b[^>]*>(.*?)<\/\1>/gs)].map((match) => (match[2] ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim());
  const paragraph = paragraphs.find((text) => text !== "" && !text.endsWith(":"));
  if (!paragraph) {
    return null;
  }
  const sentence = /^.*?[.!?](?=\s|$)/.exec(paragraph)?.[0] ?? paragraph;
  return sentence.length <= LONGEST_GIST ? sentence : `${sentence.slice(0, sentence.lastIndexOf(" ", LONGEST_GIST))}…`;
}
