import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { COMPONENTS } from "../core/components.mts";

const TEMPLATE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "template");
const MARKUP_FILES = ["core.html", "plan.html", "doc.html", "core.js", "sidebars.js", "quiz.js", "gallery.js", "viewer.js", "explain.js", "sim-kit.js", "sim.js", "blocks.js", "plan.js", "doc.js"];
const RAW_PX = /(?<![\w.])-?(?!0px)\d*\.?\d+px\b/;
const RAW_COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(/i;
const INTERACTIVE = /(?:^|[\s>+~(,])(?:button|summary|input|select|textarea|a)(?=$|[\s.:#[>+~),])|\.btn\b|\.item\b|\[role="?(?:button|tab|radio|link)/;
const TAP_SIZE = /var\(--(?:ctl|row|tap)\)/;
const STATE = /\.on\b|\[aria-(?:pressed|current|checked|selected)|:checked|\.primary\b|\.active\b/;
const STATE_PAINT = new Set(["background", "background-color", "color", "border-color"]);
const STATE_VALUE = /var\(--(?:pick-[\w-]+|accent)\)|^(?:none|transparent|inherit|currentColor)$/;
const TEXT_TAGS = new Set(["p", "li", "dd", "dt", "figcaption", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "td", "th", "code"]);
const TEXT_CLASSES = ["text", "prose"];

interface Declaration {
  file: string;
  selector: string;
  property: string;
  value: string;
}

interface CssRule {
  prelude: string;
  body: string;
}

async function styleSheets(): Promise<{ file: string; css: string }[]> {
  const shell = await readFile(join(TEMPLATE_DIR, "core.html"), "utf8");
  const shellCss = [...shell.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((match) => match[1]).join("\n");
  const names = (await readdir(join(TEMPLATE_DIR, "components"))).filter((name) => name.endsWith(".css")).sort();
  const components = await Promise.all(names.map(async (name) => ({ file: `components/${name}`, css: await readFile(join(TEMPLATE_DIR, "components", name), "utf8") })));
  return [{ file: "core.html", css: shellCss }, ...components];
}

function topLevelRules(css: string): CssRule[] {
  const rules: CssRule[] = [];
  let depth = 0;
  let preludeStart = 0;
  let bodyStart = 0;
  for (let index = 0; index < css.length; index += 1) {
    if (css[index] === "{") {
      if (depth === 0) {
        bodyStart = index + 1;
      }
      depth += 1;
    } else if (css[index] === "}") {
      depth -= 1;
      if (depth === 0) {
        rules.push({ prelude: css.slice(preludeStart, bodyStart - 1).trim().replace(/\s+/g, " "), body: css.slice(bodyStart, index) });
        preludeStart = index + 1;
      }
    }
  }
  return rules;
}

function declarationsOf(file: string, css: string): Declaration[] {
  return topLevelRules(css).flatMap(({ prelude, body }) => {
    if (prelude.startsWith(":root")) {
      return [];
    }
    if (prelude.startsWith("@")) {
      return declarationsOf(file, body);
    }
    return body
      .split(";")
      .map((part) => part.trim())
      .filter((part) => part.includes(":"))
      .map((part) => {
        const colon = part.indexOf(":");
        return { file, selector: prelude, property: part.slice(0, colon).trim(), value: part.slice(colon + 1).trim().replace(/\s+/g, " ") };
      });
  });
}

async function allDeclarations(): Promise<Declaration[]> {
  return (await styleSheets()).flatMap(({ file, css }) => declarationsOf(file, css));
}

async function markupSources(): Promise<{ file: string; source: string }[]> {
  return Promise.all(MARKUP_FILES.map(async (file) => {
    const source = await readFile(join(TEMPLATE_DIR, file), "utf8");
    return { file, source: file === "core.html" ? source.replace(/<style>[\s\S]*?<\/style>/g, "") : source };
  }));
}

const show = (declaration: Declaration) => `${declaration.file}: ${declaration.selector} { ${declaration.property}: ${declaration.value} }`;

test("styles take every size and spacing from tokens, never raw px", async () => {
  const offenders = (await allDeclarations()).filter((declaration) => !declaration.property.startsWith("--") && RAW_PX.test(declaration.value)).map(show);
  assert.deepEqual(offenders, [], `Move these values into a :root token:\n${offenders.join("\n")}`);
});

test("styles take every colour from tokens, never a raw colour", async () => {
  const offenders = (await allDeclarations()).filter((declaration) => !declaration.property.startsWith("--") && RAW_COLOUR.test(declaration.value)).map(show);
  assert.deepEqual(offenders, [], `Move these colours into a :root token:\n${offenders.join("\n")}`);
});

test("touch screens get 44px controls through one token step", async () => {
  const shell = await readFile(join(TEMPLATE_DIR, "core.html"), "utf8");
  assert.match(shell, /@media \(pointer: coarse\) \{\s*:root \{ --ctl: var\(--tap\); \}/);
  assert.match(shell, /--tap: 44px;/);
  const offenders = (await allDeclarations())
    .filter((declaration) => INTERACTIVE.test(declaration.selector) && !/(?:::(?:before|after)|\bsvg)$/.test(declaration.selector) && /^(?:min-)?height$/.test(declaration.property))
    .filter((declaration) => !TAP_SIZE.test(declaration.value) && !/^(?:auto|100%|fit-content)$/.test(declaration.value))
    .map(show);
  assert.deepEqual(offenders, [], `Size these controls with var(--ctl), var(--row) or var(--tap):\n${offenders.join("\n")}`);
});

test("every state looks the same everywhere, through the --pick tokens", async () => {
  const offenders = (await allDeclarations())
    .filter((declaration) => STATE.test(declaration.selector) && STATE_PAINT.has(declaration.property))
    .filter((declaration) => !STATE_VALUE.test(declaration.value))
    .map(show);
  assert.deepEqual(offenders, [], `Paint these states with var(--pick-on), var(--pick-on-ink), var(--pick-soft) or var(--accent):\n${offenders.join("\n")}`);
});

test("inline styles in markup only set custom properties to tokens", async () => {
  const offenders: string[] = [];
  for (const { file, source } of await markupSources()) {
    for (const [, style] of source.matchAll(/style="([^"]*)"/g)) {
      const parts = style.split(";").map((part) => part.trim()).filter(Boolean);
      for (const part of parts) {
        const literal = part.replace(/\$\{[^}]*\}/g, "");
        if (!part.startsWith("--") || RAW_PX.test(literal) || RAW_COLOUR.test(literal)) {
          offenders.push(`${file}: style="${style}"`);
        }
      }
    }
  }
  assert.deepEqual(offenders, [], `Use a class, or a custom property set to a token:\n${offenders.join("\n")}`);
});

test("rich text always lands in a text block, so it wraps inside any layout", async () => {
  const offenders: string[] = [];
  for (const { file, source } of await markupSources()) {
    for (const match of source.matchAll(/<([a-z][a-z0-9]*)((?:\s[^<>]*)?)>\s*\$\{\s*([\w.]*(?:html|Html))\s*\}/g)) {
      const [, tag, attributes, expression] = match;
      const classes = /class="([^"]*)"/.exec(attributes)?.[1].split(/\s+/) ?? [];
      if (!TEXT_TAGS.has(tag) && !classes.some((name) => TEXT_CLASSES.includes(name))) {
        offenders.push(`${file}: <${tag}${attributes}>\${${expression}}`);
      }
    }
  }
  assert.deepEqual(offenders, [], `Wrap this html in class="text" (or a p, li, td):\n${offenders.join("\n")}`);
});

test("every class the markup uses is defined in the styles", async () => {
  const defined = new Set((await styleSheets()).flatMap(({ css }) => [...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((match) => match[1])));
  const offenders: string[] = [];
  for (const { file, source } of await markupSources()) {
    const staticClasses = [...source.matchAll(/class="([^"]*)"/g)].flatMap((match) => match[1].replace(/\$\{[^}]*\}/g, " ").split(/\s+/));
    const scriptClasses = [...source.matchAll(/classList\.(?:add|remove|toggle|contains)\("([\w-]+)"/g)].map((match) => match[1]);
    for (const name of new Set([...staticClasses, ...scriptClasses].filter(Boolean))) {
      if (!defined.has(name)) {
        offenders.push(`${file}: .${name}`);
      }
    }
  }
  assert.deepEqual(offenders, [], `Define these classes in a component file, or use a layout block:\n${offenders.join("\n")}`);
});

test("every layout block is in the component catalog", async () => {
  const layout = await readFile(join(TEMPLATE_DIR, "components", "layout.css"), "utf8");
  const blocks = new Set([...layout.matchAll(/^\s*\.([\w-]+)\s*[{,]/gm)].map((match) => match[1]));
  const catalog = COMPONENTS.map((component) => component.markup).join("\n");
  for (const block of blocks) {
    assert.match(catalog, new RegExp(`class="[^"]*\\b${block}\\b`), `.${block} has no catalog entry`);
  }
});

test("stacked rows of panels keep the rule between them", async () => {
  const declarations = await allDeclarations();
  assert.ok(declarations.some(({ selector, property, value }) => selector === ".cells" && property === "border-top" && value === "var(--bw) solid var(--frame)"));
  const offenders = declarations
    .filter(({ selector, property }) => selector.split(",").some((part) => /\.cells(?:\.[\w-]+)?$/.test(part.trim())) && /^border(?:-top)?(?:-width|-style)?$/.test(property))
    .filter(({ value }) => /^(?:0|none)\b/.test(value))
    .map(show);
  assert.deepEqual(offenders, [], `Leave the .cells border-top in place:\n${offenders.join("\n")}`);
});

test("panel shadows never darken the row above", async () => {
  const shell = await readFile(join(TEMPLATE_DIR, "core.html"), "utf8");
  const shadows = [...shell.matchAll(/--shadow: ([^;]+);/g)].map((match) => match[1]);
  assert.ok(shadows.length > 0);
  for (const layer of shadows.flatMap((shadow) => shadow.split(/,\s*(?![^(]*\))/))) {
    const [, offsetY = 0, blur = 0, spread = 0] = layer.replace(/rgba?\(.*$/, "").trim().split(/\s+/).map((length) => parseFloat(length));
    assert.ok(blur + spread <= offsetY, `"${layer}" reaches ${blur + spread - offsetY}px above its panel`);
  }
});

test("text and quotes fill their panel", async () => {
  const offenders = (await allDeclarations())
    .filter((declaration) => /\.(?:prose|quote)(?! img)\b/.test(declaration.selector) && declaration.property === "max-width")
    .map(show);
  assert.deepEqual(offenders, [], `Remove the width limit:\n${offenders.join("\n")}`);
});
