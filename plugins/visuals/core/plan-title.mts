export function planTitle(text: string): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("<!--"));
  const heading = lines.find((line) => line.startsWith("#"));
  const title = (heading ?? lines[0])?.replace(/^#+\s*/, "").trim();
  return title || null;
}
