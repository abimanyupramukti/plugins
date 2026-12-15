#!/usr/bin/env node
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { claudeCodeReader } from "./session-stats/claude-code.mts";
import { buildReport } from "./session-stats/report.mts";

const { values } = parseArgs({
  options: {
    days: { type: "string", default: "7" },
    root: { type: "string", default: join(homedir(), ".claude", "projects") },
  },
});

const days = Number(values.days);
if (!(days > 0)) {
  process.stderr.write(`--days must be a positive number, got ${values.days}\n`);
  process.exit(2);
}

const report = await buildReport(claudeCodeReader, values.root, days);
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
