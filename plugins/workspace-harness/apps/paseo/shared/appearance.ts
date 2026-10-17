import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

/** Paseo's own Code size bounds and default, from Settings → Appearance → Fonts. */
export const MIN_CODE_FONT_SIZE = 9;
export const MAX_CODE_FONT_SIZE = 22;
export const DEFAULT_CODE_FONT_SIZE = 12;
/** The font stack Paseo uses when its Code font field is empty. */
export const DEFAULT_MONO_FONT_STACK =
  "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";

/** Mirrors Paseo's Code font and Code size, which plugins cannot read. */
export const appearance = defineSettings({
  id: "appearance",
  scope: "host",
  version: 1,
  schema: z.object({
    /** Empty means the system default, as in Paseo. */
    codeFontFamily: z.string().default(""),
    codeFontSize: z.number().int().min(MIN_CODE_FONT_SIZE).max(MAX_CODE_FONT_SIZE).default(DEFAULT_CODE_FONT_SIZE),
  }),
});

/** Paseo sets code line height to one and a half times the code size. */
export function codeLineHeight(fontSize: number): number {
  return Math.round(1.5 * fontSize);
}

/** Parses a typed Code size, or returns null when it is not a whole number in Paseo's range. */
export function parseCodeFontSize(text: string): number | null {
  const size = Number(text.trim());
  if (!Number.isInteger(size) || size < MIN_CODE_FONT_SIZE || size > MAX_CODE_FONT_SIZE) {
    return null;
  }
  return size;
}
