import assert from "node:assert/strict";
import { test } from "node:test";
import { DiagramError, renderDiagram } from "../core/diagram.mts";

test("a flowchart renders to inline SVG that takes its colours from CSS variables", () => {
  const svg = renderDiagram("flowchart LR\n  A[Compile] --> B{Conforms?}\n  B -->|yes| C[Ship]\n  B -->|no| D[Fix]");
  assert.ok(svg.startsWith("<svg"));
  assert.ok(svg.includes("pele-flowchart"));
  for (const label of ["Compile", "Conforms?", "Ship", "Fix"]) {
    assert.ok(svg.includes(label), label);
  }
  assert.ok(svg.includes("var(--pele-fg"));
  assert.ok(!/<script/i.test(svg));
});

test("a sequence diagram renders its participants and messages", () => {
  const svg = renderDiagram("sequenceDiagram\n  participant Siri\n  participant App\n  Siri->>App: perform()\n  App-->>Siri: result");
  assert.ok(svg.includes("pele-sequence"));
  for (const label of ["Siri", "App", "perform()", "result"]) {
    assert.ok(svg.includes(label), label);
  }
});

test("a syntax error names the line inside the diagram", () => {
  assert.throws(
    () => renderDiagram("flowchart LR\n  A --> B\n  B [[["),
    (error: unknown) => error instanceof DiagramError && error.line === 3 && /Parse error/.test(error.message),
  );
});

test("text that is not a diagram fails too", () => {
  assert.throws(() => renderDiagram("not a diagram"), DiagramError);
});
