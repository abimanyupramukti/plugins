import assert from "node:assert/strict";
import { test } from "node:test";
import { hasAgentCallWithoutModel } from "../core/workflow-models.mts";

const denied: ReadonlyArray<readonly [string, string]> = [
  ["call without options", "await agent('find bugs')"],
  ["options without a model", "await agent('x', { label: 'a', effort: 'low' })"],
  ["one bad call among good ones", "agent('a', { model: 'haiku' }); agent('b', { label: 'b' })"],
  ["nested parentheses in the prompt", "agent(build(join(a, b), ')'), { label: tag(1) })"],
  ["model only inside the prompt", "agent('use { model: x }', { label: 'a' })"],
  ["model only in a nested object", "agent('a', { schema: { model: 'string' } })"],
  ["template literal prompt", "agent(`review ${files.map((f) => `(${f})`).join(', ')}, model: x`)"],
  ["call inside a template substitution", "log(`result ${await agent('a')}`)"],
  ["call after a regex with a quote", "const q = /[\"']/g\nawait agent('a')"],
  ["call after a comment with a quote", "// don't stop\nawait agent('a')"],
  ["undefined options", "agent('a', undefined)"],
  ["trailing comma", "agent('a',)"],
];

const allowed: ReadonlyArray<readonly [string, string]> = [
  ["call with a model", "agent('a', { model: 'haiku', effort: 'low' })"],
  ["quoted model key", "agent('a', { 'model': 'haiku' })"],
  ["shorthand model", "agent('a', { label, model })"],
  ["options in a variable", "agent('a', options)"],
  ["options from a function", "agent('a', optionsFor(stage))"],
  ["spread inside options", "agent('a', { ...fast, label: 'a' })"],
  ["spread arguments", "agent(...args)"],
  ["call inside a string", "log('agent(x)')"],
  ["call inside a template literal", "log(`then agent('x') runs`)"],
  ["call inside comments", "// agent('a')\n/* agent('b') */"],
  ["method with the same name", "registry.agent('a'); registry?.agent('b')"],
  ["passing agent without calling it", "pipeline(items, agent)"],
  ["inherit marker", "// model: inherit on purpose\nawait agent('a')"],
  ["unfinished script", "agent('a'"],
  ["script without agents", "return args"],
];

for (const [name, script] of denied) {
  test(`denies a ${name}`, () => {
    assert.equal(hasAgentCallWithoutModel(script), true);
  });
}

for (const [name, script] of allowed) {
  test(`allows a ${name}`, () => {
    assert.equal(hasAgentCallWithoutModel(script), false);
  });
}
