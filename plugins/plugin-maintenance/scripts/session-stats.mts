#!/usr/bin/env node
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { claudeCodeReader } from "./session-stats/claude-code.mts";
import { compareWithSaved } from "./session-stats/compare.mts";
import { buildReport } from "./session-stats/report.mts";

const { values } = parseArgs({
  options: {
    days: { type: "string", default: "7" },
    until: { type: "string" },
    compare: { type: "string" },
    text: { type: "boolean", default: false },
    root: { type: "string", default: join(homedir(), ".claude", "projects") },
  },
});

const days = Number(values.days);
if (!(days > 0)) {
  process.stderr.write(`--days must be a positive number, got ${values.days}\n`);
  process.exit(2);
}

const until = values.until === undefined ? Date.now() : Date.parse(values.until);
if (Number.isNaN(until)) {
  process.stderr.write(`--until must be a date, got ${values.until}\n`);
  process.exit(2);
}

const report = await buildReport(claudeCodeReader, values.root, days, until, { withText: values.text });
const comparison = values.compare === undefined ? {} : { comparison: await compareWithSaved(values.compare, report) };
process.stdout.write(`${JSON.stringify({ ...report, ...comparison }, null, 2)}\n`);
