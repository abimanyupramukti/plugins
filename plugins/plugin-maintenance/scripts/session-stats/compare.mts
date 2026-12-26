import { readFile } from "node:fs/promises";
import { rounded } from "./requests.mts";
import type { Report } from "./report.mts";

export async function compareWithSaved(path: string, current: Report) {
  const saved = JSON.parse(await readFile(path, "utf8")) as Partial<Report>;
  if (saved.scoresVersion !== current.scoresVersion || saved.scores === undefined) {
    throw new Error(`${path} was scored differently; score its window again with --until`);
  }
  if (saved.window?.days !== current.window.days) {
    throw new Error(`${path} covers ${saved.window?.days} days, not ${current.window.days}`);
  }
  const before: Record<string, number | null> = saved.scores;
  return {
    window: saved.window,
    requests: { before: saved.requests ?? null, now: current.requests },
    requestsWithChecks: { before: saved.requestsWithChecks ?? null, now: current.requestsWithChecks },
    scores: Object.fromEntries(
      Object.entries(current.scores).map(([name, now]) => {
        const earlier = before[name] ?? null;
        return [name, { before: earlier, now, change: earlier === null || now === null ? null : rounded(now - earlier) }];
      }),
    ),
  };
}
