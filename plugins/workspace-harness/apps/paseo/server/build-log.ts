// Reads build progress out of xcodebuild output, line by line, so a log can be followed as it grows.
// Handles raw xcodebuild output and the xcbeautify format.
import type { BuildProgress } from "../shared/progress";

const MAX_ERRORS = 3;
const MESSAGE_LENGTH = 240;

/** `SwiftCompile normal arm64 /path/File.swift (in target 'App' from project 'App')`; batch lines have no path. */
const COMPILE_STEP = /^(?:SwiftCompile|CompileSwift|CompileC) \S+ \S+ (\/.+?) \(in target '([^']+)'/;
/** `SwiftCompile normal arm64 Compiling\ A.swift, B.swift …`, which lists files compiled one by one after it. */
const COMPILE_BATCH = /^(?:SwiftCompile|CompileSwift|CompileC) /;
/** Any other build step that names its target, such as `Ld`, `CodeSign` or `PhaseScriptExecution`. */
const BUILD_STEP = /^([A-Z][A-Za-z]+) (.+?) \(in target '([^']+)'/;
/** xcbeautify: `[App] Compiling File.swift`. */
const BEAUTIFIED_STEP = /^\[([^\]]+)\] ([A-Z][a-z]+(?: [a-z]+)?) (.+)$/;
const DIAGNOSTIC = /^(?:(\/[^:]+):(?:(\d+):(?:\d+:)?)? )?(error|warning): (.+)$/;
const BEAUTIFIED_DIAGNOSTIC = /^(❌|⚠️)\s+(.+)$/u;
const RESULT = /\*\* ((?:BUILD|TEST|ARCHIVE|CLEAN|ANALYZE)[A-Z ]* (?:SUCCEEDED|FAILED|INTERRUPTED)) \*\*/;
const TEST_SUMMARY = /^\s*(Executed \d+ tests?, with \d+ failures?.*|Test run with \d+ tests? .+)$/;

export class BuildLogReader {
  private seen = false;
  private compileSteps = 0;
  private currentStep: string | null = null;
  private result: string | null = null;
  private tests: string | null = null;
  private readonly errors = new Set<string>();
  private readonly warnings = new Set<string>();

  read(line: string): void {
    const compile = COMPILE_STEP.exec(line);
    if (compile) {
      this.seen = true;
      this.compileSteps += 1;
      this.currentStep = `Compiling ${basename(compile[1] ?? "")} · ${compile[2]}`;
      return;
    }
    if (COMPILE_BATCH.test(line)) {
      return;
    }
    const step = BUILD_STEP.exec(line);
    if (step) {
      this.seen = true;
      // The step's first word is its subject; words after it, like `normal` on `Ld`, are variants.
      const subject = /^(?:\\.|\S)+/.exec(step[2] ?? "")?.[0] ?? "";
      this.currentStep = `${step[1]} ${basename(subject)} · ${step[3]}`;
      return;
    }
    const beautified = BEAUTIFIED_STEP.exec(line);
    if (beautified) {
      this.seen = true;
      if (beautified[2] === "Compiling") {
        this.compileSteps += 1;
      }
      this.currentStep = `${beautified[2]} ${beautified[3]} · ${beautified[1]}`;
      return;
    }
    const diagnostic = DIAGNOSTIC.exec(line);
    if (diagnostic) {
      const where = diagnostic[1] ? `${basename(diagnostic[1])}${diagnostic[2] ? `:${diagnostic[2]}` : ""}: ` : "";
      this.addDiagnostic(diagnostic[3] === "error", `${where}${diagnostic[4]}`);
      return;
    }
    const beautifiedDiagnostic = BEAUTIFIED_DIAGNOSTIC.exec(line);
    if (beautifiedDiagnostic) {
      this.addDiagnostic(beautifiedDiagnostic[1] === "❌", beautifiedDiagnostic[2] ?? "");
      return;
    }
    const result = RESULT.exec(line);
    if (result) {
      this.seen = true;
      this.result = result[1] ?? null;
      return;
    }
    const tests = TEST_SUMMARY.exec(line);
    if (tests) {
      this.tests = tests[1]?.trim() ?? null;
    }
  }

  /** Null until the output looks like a build. */
  progress(): BuildProgress | null {
    if (!this.seen) {
      return null;
    }
    return {
      currentStep: this.currentStep,
      compileSteps: this.compileSteps,
      errors: this.errors.size,
      warnings: this.warnings.size,
      firstErrors: [...this.errors].slice(0, MAX_ERRORS),
      result: this.result,
      tests: this.tests,
    };
  }

  /** xcodebuild repeats a diagnostic for each architecture and summary, so each is counted once. */
  private addDiagnostic(isError: boolean, message: string): void {
    const text = message.trim().slice(0, MESSAGE_LENGTH);
    (isError ? this.errors : this.warnings).add(text);
  }
}

/** The last path component, with xcodebuild's shell escaping (`My\ App.app`) undone. */
function basename(path: string): string {
  return (path.split("/").filter(Boolean).at(-1) ?? path).replace(/\\(.)/g, "$1");
}
