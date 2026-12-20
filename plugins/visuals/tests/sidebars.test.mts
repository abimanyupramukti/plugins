import assert from "node:assert/strict";
import { test } from "node:test";
import { assembleDocumentTemplate, assemblePlanTemplate } from "../core/assemble.mts";
import { loadTemplateScripts } from "./load-template-scripts.mts";

interface FakeButton {
  title: string;
  innerHTML: string;
  offsetParent: object | null;
  pressed: string;
  onclick: () => void;
  click(): void;
  setAttribute(name: string, value: string): void;
}

const { hydrateSidebars, toggleSidebarsIfOffered } = await loadTemplateScripts<{
  hydrateSidebars: (button: FakeButton) => void;
  toggleSidebarsIfOffered: (button: FakeButton) => void;
}>(["sidebars.js"], ["hydrateSidebars", "toggleSidebarsIfOffered"]);

function fakeButton(): FakeButton {
  return {
    title: "",
    innerHTML: "",
    offsetParent: {},
    pressed: "",
    onclick: () => {},
    click() {
      this.onclick();
    },
    setAttribute(_name, value) {
      this.pressed = value;
    },
  };
}

function fakePage(setItem: (key: string, value: string) => void, dataset: Record<string, string> = {}) {
  Object.defineProperty(globalThis, "document", { value: { documentElement: { dataset } }, configurable: true });
  Object.defineProperty(globalThis, "localStorage", { value: { setItem }, configurable: true });
  return dataset;
}

test("the button hides both sidebars, shows them again and remembers the choice", () => {
  const saved: Record<string, string> = {};
  const dataset = fakePage((key, value) => { saved[key] = value; });
  const button = fakeButton();
  hydrateSidebars(button);
  assert.deepEqual([button.title, button.pressed], ["Hide sidebars (B)", "false"]);
  button.click();
  assert.deepEqual([dataset.sidebars, saved["plan-sidebars"], button.title, button.pressed], ["hidden", "hidden", "Show sidebars (B)", "true"]);
  button.click();
  assert.deepEqual([dataset.sidebars, saved["plan-sidebars"], button.pressed], ["shown", "shown", "false"]);
});

test("the sidebars still toggle when the browser blocks storage", () => {
  const dataset = fakePage(() => { throw new Error("blocked"); });
  const button = fakeButton();
  hydrateSidebars(button);
  button.click();
  assert.equal(dataset.sidebars, "hidden");
});

test("the key does nothing while the button is hidden on a narrow window", () => {
  const dataset = fakePage(() => {});
  const button = { ...fakeButton(), offsetParent: null };
  hydrateSidebars(button);
  toggleSidebarsIfOffered(button);
  assert.equal(dataset.sidebars, undefined);
});

test("plan and document pages both carry the button, its key and the remembered state", async () => {
  for (const template of [await assemblePlanTemplate(), await assembleDocumentTemplate()]) {
    assert.ok(template.includes('id="sidebars"'));
    assert.ok(template.includes("Show / hide sidebars"));
    assert.ok(template.indexOf('getItem("plan-sidebars")') < template.indexOf("<body>"));
  }
});
