// Turns migration autopilot on and off and records progress for the Stop hook.
//   node state.mts on --scope item --target "Palette" --plan <link> --log <link> --next "<line>"
//   node state.mts progress --mark <row # or sha> --next "<line>"
//   node state.mts hard-stop --reason "<why>"
//   node state.mts off
//   node state.mts show
import { existsSync, rmSync } from "node:fs";
import { parseArgs } from "node:util";
import { type AutopilotState, ensureIgnored, readState, type Scope, statePath, writeState } from "./state-file.mts";

const SCOPES: Scope[] = ["slice", "item", "migration"];

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    scope: { type: "string" },
    target: { type: "string" },
    plan: { type: "string" },
    log: { type: "string" },
    next: { type: "string" },
    mark: { type: "string" },
    reason: { type: "string" },
  },
});

const command = positionals[0];
const cwd = process.cwd();
const path = statePath(cwd);

function fail(message: string): never {
  console.error(`autopilot: ${message}`);
  process.exit(1);
}

function current(): AutopilotState {
  return readState(path) ?? fail(`autopilot is off (no ${path})`);
}

switch (command) {
  case "on": {
    const scope = (values.scope ?? "item") as Scope;
    if (!SCOPES.includes(scope)) {
      fail(`--scope must be one of ${SCOPES.join(", ")}`);
    }
    if (!values.plan) {
      fail("--plan <plan file link> is required; autopilot never charts");
    }
    ensureIgnored(cwd);
    const state: AutopilotState = {
      scope,
      target: values.target ?? "",
      planFile: values.plan,
      logDoc: values.log ?? "",
      startedAt: new Date().toISOString(),
      progress: "on",
      lastProgress: null,
      next: values.next ?? "",
      idle: 0,
      hardStop: null,
    };
    writeState(path, state);
    console.log(`autopilot on: ${scope} ${state.target}`.trim());
    break;
  }
  case "progress": {
    const state = current();
    if (!values.mark) {
      fail("--mark <row # or sha> is required");
    }
    state.progress = values.mark;
    state.idle = 0;
    if (values.next) {
      state.next = values.next;
    }
    writeState(path, state);
    console.log(`progress ${state.progress}; next: ${state.next}`);
    break;
  }
  case "hard-stop": {
    const state = current();
    state.hardStop = values.reason ?? "hard stop";
    writeState(path, state);
    console.log(`autopilot hard stop: ${state.hardStop}`);
    break;
  }
  case "off": {
    if (existsSync(path)) {
      rmSync(path);
    }
    console.log("autopilot off");
    break;
  }
  case "show": {
    const state = readState(path);
    console.log(state ? JSON.stringify(state, null, 2) : "autopilot off");
    break;
  }
  default:
    fail("usage: state.mts on|progress|hard-stop|off|show [options]");
}
