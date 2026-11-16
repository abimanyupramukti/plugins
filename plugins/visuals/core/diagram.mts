import { PeleError, render } from "./vendor/pele.mjs";

export class DiagramError extends Error {
  readonly line: number;

  constructor(message: string, line: number) {
    super(message);
    this.line = line;
  }
}

export function renderDiagram(source: string): string {
  try {
    return render(source).svg;
  } catch (error) {
    if (error instanceof PeleError) {
      throw new DiagramError(firstLine(error.message), Math.max(1, error.line ?? 1));
    }
    throw error;
  }
}

function firstLine(message: string): string {
  return message.split("\n")[0] ?? message;
}
