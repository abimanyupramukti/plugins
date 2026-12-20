import { existsSync, realpathSync } from "node:fs";
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { COMPONENTS } from "../core/components.mts";
import { COMPONENTS_CSS_PATH, TOKENS_CSS_PATH } from "../core/tokens.mts";

const PHONE = { width: 393, height: 852 };
const PAGE_TIMEOUT_MS = 20_000;
const SETTLE_MS = 600;
const PAGE_ONLY_COMPONENTS = new Set(["Page"]);
const PLAYWRIGHT_BROWSERS = join(homedir(), "Library", "Caches", "ms-playwright");
const USAGE = "Run with: npx -y -p playwright-core@1.56.1 node scripts/phone-check.mts [page.html ...]";

interface Overflow {
  element: string;
  overBy: number;
}

const playwright = loadPlaywright();
const pages = process.argv.slice(2).map((path) => resolve(process.cwd(), path));
const targets = pages.length > 0 ? pages : [await writeCatalogPage()];
const browser = await playwright.webkit.launch(await webkitLaunchOptions());
let failed = false;
for (const target of targets) {
  const context = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const tab = await context.newPage();
  await tab.goto(`file://${target}`, { waitUntil: "load", timeout: PAGE_TIMEOUT_MS });
  await tab.waitForTimeout(SETTLE_MS);
  const overflows: Overflow[] = await tab.evaluate(findOverflows);
  console.log(`${overflows.length === 0 ? "pass" : "FAIL"} ${target}`);
  overflows.forEach(({ element, overBy }) => console.log(`     ${element} sticks out ${overBy}px`));
  failed ||= overflows.length > 0;
  await context.close();
}
await browser.close();
process.exit(failed ? 1 : 0);

function findOverflows(): Overflow[] {
  const TOLERANCE_PX = 1;
  const scrollsSideways = (element: Element) => ["auto", "scroll"].includes(getComputedStyle(element).overflowX);
  const insideScroller = (element: Element) => {
    for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      if (scrollsSideways(parent)) {
        return true;
      }
    }
    return false;
  };
  const isShown = (element: Element) => {
    const style = getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden" && style.transform === "none" && !["absolute", "fixed"].includes(style.position) && element.getBoundingClientRect().width > 0;
  };
  const describe = (element: Element) => {
    const owner = element.closest("[data-component]")?.getAttribute("data-component");
    const classes = [...element.classList].map((name) => `.${name}`).join("");
    const text = (element.textContent ?? "").trim().slice(0, 40);
    return `${owner ? `${owner}: ` : ""}<${element.tagName.toLowerCase()}${classes}> "${text}"`;
  };
  const sticksOut = (element: Element) => {
    const box = element.getBoundingClientRect();
    const frame = element.parentElement === document.body ? { left: 0, right: document.documentElement.clientWidth } : element.parentElement!.getBoundingClientRect();
    const style = getComputedStyle(element);
    const bleedRight = Math.max(0, -parseFloat(style.marginRight));
    const bleedLeft = Math.max(0, -parseFloat(style.marginLeft));
    return Math.round(Math.max(box.right - frame.right - bleedRight, frame.left - box.left - bleedLeft));
  };
  return [...document.body.querySelectorAll("*")]
    .filter((element) => isShown(element) && !insideScroller(element))
    .map((element) => ({ element, overBy: sticksOut(element) }))
    .filter(({ overBy }) => overBy > TOLERANCE_PX)
    .filter(({ element }, _, all) => !all.some((other) => other.element !== element && other.element.contains(element)))
    .map(({ element, overBy }) => ({ element: describe(element), overBy }));
}

async function writeCatalogPage(): Promise<string> {
  const styles = (await Promise.all([TOKENS_CSS_PATH, COMPONENTS_CSS_PATH].map((path) => readFile(path, "utf8")))).join("\n");
  const sections = COMPONENTS.filter((component) => !PAGE_ONLY_COMPONENTS.has(component.name))
    .map((component) => `<section class="band" data-component="${component.name}">${component.markup}</section>`)
    .join("\n");
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${styles}</style></head><body><main class="wrap">${sections}</main></body></html>`;
  const path = join(await mkdtemp(join(tmpdir(), "phone-check-")), "catalog.html");
  await writeFile(path, html);
  return path;
}

function loadPlaywright(): typeof import("playwright-core") {
  const bin = process.env.PATH?.split(delimiter).map((dir) => join(dir, "playwright-core")).find((path) => existsSync(path));
  if (!bin) {
    console.error(`playwright-core is not on PATH. ${USAGE}`);
    process.exit(2);
  }
  const packageDir = dirname(realpathSync(bin));
  return createRequire(join(packageDir, "package.json"))(packageDir);
}

async function webkitLaunchOptions(): Promise<{ executablePath?: string }> {
  if (existsSync(playwright.webkit.executablePath())) {
    return {};
  }
  const installed = existsSync(PLAYWRIGHT_BROWSERS) ? (await readdir(PLAYWRIGHT_BROWSERS)).filter((name) => name.startsWith("webkit-")).sort() : [];
  const newest = installed.at(-1);
  if (!newest) {
    console.error("No WebKit build found. Install one with: npx -y playwright-core@1.56.1 install webkit");
    process.exit(2);
  }
  return { executablePath: join(PLAYWRIGHT_BROWSERS, newest, "pw_run.sh") };
}
