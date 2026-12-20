const PLAN = __PLAN_DATA__;
window.UI = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const STATUS = {
    fail: "Failed", ask: "Waiting for you", todo: "Not started", blocked: "Blocked", done: "Done",
  };

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "style") for (const [p, val] of Object.entries(v)) el.style.setProperty(p, val);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid instanceof Node ? kid : String(kid));
    }
    return el;
  }

  function rich(text) {
    return String(text).split("`").map((part, i) => (i % 2 ? h("code", null, part) : part));
  }

  function svg(tag, attrs) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  }

  function icon(status, size = 14) {
    const c = `var(--st-${status})`;
    const root = svg("svg", { viewBox: "0 0 14 14", width: size, height: size, class: "st", "aria-hidden": "true" });
    if (status === "done" || status === "fail") {
      root.append(
        svg("circle", { cx: 7, cy: 7, r: 6, fill: c }),
        svg("path", {
          d: status === "done" ? "M4.3 7.2l1.8 1.8 3.6-3.8" : "M5 5l4 4M9 5l-4 4",
          fill: "none", stroke: "var(--st-on)", "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round",
        }),
      );
    } else {
      const ring = { cx: 7, cy: 7, r: 5.5, fill: "none", stroke: c, "stroke-width": 1.5 };
      if (status === "blocked") ring["stroke-dasharray"] = "2 2";
      root.append(svg("circle", ring));
      if (status === "ask") root.append(svg("path", { d: "M7 7V1.5A5.5 5.5 0 0 1 12.5 7z", fill: c }));
    }
    return root;
  }

  const count = (plan, s) => plan.steps.filter(x => x.status === s).length;
  const mount = (id, ...nodes) => document.getElementById(id).replaceChildren(...nodes.flat(Infinity).filter(n => n != null && n !== false));

  return { h, rich, icon, mount, count, STATUS };
})();
const { h, rich, icon, mount, count, STATUS } = UI;
const P = PLAN;
const $ = id => document.getElementById(id);
const num = id => id.replace(/\D/g, "");
const stepName = id => `Step ${num(id)}`;
const qName = id => `Question ${num(id)}`;
const shortPath = f => f.split("/").slice(-2).join("/");
const breakable = path => path.split(/(?<=[/-])/).flatMap((part, i, all) => i < all.length - 1 ? [part, h("wbr")] : [part]);
const svg = d => new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">${d}</svg>`, "image/svg+xml").documentElement;
const COPY = '<rect x="5" y="5" width="8.5" height="8.5" rx="1"/><path d="M10.5 5V3a.5.5 0 0 0-.5-.5H3a.5.5 0 0 0-.5.5v7a.5.5 0 0 0 .5.5h2"/>', CHECK = '<path d="M3 8.5l3 3 7-7"/>';
function copyButton(value, ...content) {
  const b = h("button", { class: content.length ? "copy" : "copy bare", title: `Copy ${value}`, "aria-label": `Copy ${value}`, onclick: e => {
    e.stopPropagation();
    navigator.clipboard?.writeText(value);
    b.classList.add("done"); b.lastChild.replaceWith(svg(CHECK)); b.title = "Copied";
    setTimeout(() => { b.classList.remove("done"); b.lastChild.replaceWith(svg(COPY)); b.title = `Copy ${value}`; }, 1400);
  } }, ...content, svg(COPY));
  return b;
}
const copyable = (value, shown) => copyButton(value, h("span", null, shown ?? value));
const tag = (text, c) => h("span", { class: "tag", style: c ? { "--c": c } : null }, text);
const label = text => h("span", { class: "label" }, text);
const row = (cls, ...kids) => h("div", { class: `row ${cls || ""}` }, ...kids);
const text = (t, sub) => h("div", null, h("div", { class: "t" }, t), sub ? h("div", { class: "muted" }, sub) : null);
const labelColor = { Plan: "var(--green)", Suggestion: "var(--ochre)" };
const answers = P.open.filter(q => q.kind === "answer");
const done = count(P, "done");

document.title = `${P.title} · plan`;
$("steps").hidden = P.steps.length === 0;
$("questions").hidden = P.open.length === 0;
$("changes").hidden = P.changes.length === 0;
$("flow").hidden = !P.flow;
$("activity").hidden = P.activity.length === 0;

const planName = P.slug.replace(/^\d{4}-\d{2}-\d{2}-/, "");
document.documentElement.dataset.kind = "plan";
document.querySelector(".mark i").textContent = P.emoji;
$("crumb").title = `${P.repo} / plans / ${planName}`;
mount("crumb", h("span", { class: "path" }, `${P.repo} / plans / `), planName);
mount("kicker", P.label ? tag(P.label, labelColor[P.label]) : null);
mount("title", P.title);
if (P.title.length > 36) $("title").classList.add("long");
mount("outcome", P.outcome);
if (P.steps.length) mount("meta", [P.branch ? ["Branch", copyable(P.branch)] : null, ["Steps", P.steps.length], ["Questions", P.open.length]]
  .filter(Boolean).map(([k, v]) => h("div", null, label(k), h("span", { class: "t" }, typeof v === "object" ? v : String(v)))));

const BAND_PLACES = [["flow", ["why", "how", "decisions"]], ["activity", ["rest"]]];
BAND_PLACES.forEach(([before, slots]) => {
  const bands = slots.flatMap(slot => P.bands.filter(band => band.slot === slot));
  $(before).insertAdjacentHTML("beforebegin", bands.map(renderBand).join(""));
});

const STACK_ORDER = ["done", "fail", "ask", "blocked", "todo"];
const stack = STACK_ORDER.map(st => [st, count(P, st)]).filter(([, n]) => n);
const hatched = st => st === "todo" || st === "blocked";
const allDone = P.steps.length > 0 && done === P.steps.length;
if (P.steps.length === 0) mount("prog", h("header", null, h("h3", null, "At a glance")), h("div", { class: "body" },
  h("div", { class: "big", style: { "--c": "var(--accent)" } }, h("span", { class: "num" }, String(P.bands.length)), h("span", { class: "muted" }, P.bands.length === 1 ? "section" : "sections"))));
else mount("prog",
  h("header", null, h("h3", null, "Steps proven"), allDone ? tag("All proven", "var(--green)") : tag("Not proven yet", "var(--rust)")),
  h("div", { class: "body" },
    h("div", { class: "big" }, h("span", { class: "num" }, String(done), h("small", null, ` / ${P.steps.length}`)),
      h("span", { class: "muted" }, "steps have proof they’re done")),
    h("div", { class: "stack", role: "img", "aria-label": stack.map(([st, n]) => `${n} ${STATUS[st]}`).join(", ") },
      stack.map(([st, n]) => h("i", { class: hatched(st) ? "hatch" : null, title: `${n} ${STATUS[st]}`, style: { "--n": n, "--c": `var(--st-${st})` } }))),
    h("div", { class: "counts" }, stack.map(([st, n]) => h("span", null, icon(st, 12), h("b", null, String(n)), h("span", { class: "muted" }, STATUS[st]))))));

const replies = new Map();
const replyText = () => [`About the plan "${P.title}" (${P.path}):`, ...[...replies.values()].map(reply => `- ${reply}`)].join("\n");
async function copyReply() {
  const copied = await copyText(replyText());
  const amount = `${replies.size} ${replies.size === 1 ? "reply" : "replies"}`;
  mount("replyTitle", copied ? `Copied ${amount}. Paste to your agent.` : `${amount}. Select the text below and copy it.`);
}
function chooseReply(key, reply, group, button) {
  const undo = button.getAttribute("aria-pressed") === "true" && replies.get(key) === reply;
  group.querySelectorAll(".btn").forEach(other => other.setAttribute("aria-pressed", String(other === button && !undo)));
  if (undo) replies.delete(key); else replies.set(key, reply);
  $("reply").hidden = replies.size === 0;
  mount("replyText", replyText());
  if (replies.size) copyReply();
}
function actions(key, options, answer) {
  const group = h("div", { class: "acts" }, options.map(([name, reply]) =>
    h("button", { class: "btn", type: "button", "aria-pressed": "false", onclick: e => chooseReply(key, reply, group, e.currentTarget) }, name)));
  if (answer) {
    const input = h("input", { type: "text", placeholder: "Your answer", "aria-label": answer.label });
    const send = h("button", { class: "btn", type: "submit", "aria-pressed": "false" }, "Answer");
    group.append(h("form", { onsubmit: e => {
      e.preventDefault();
      if (input.value.trim()) chooseReply(key, answer.reply(input.value.trim()), group, send); else input.focus();
    } }, input, send));
  }
  return group;
}
$("replyCopy").addEventListener("click", copyReply);

const needs = [
  ...P.drift.map(f => ({ key: `drift-${f}`, target: true, c: "var(--plum)", k: "File not in plan", n: "1", t: "Changed, but no step lists it", sub: [h("code", null, breakable(shortPath(f))), " ", copyButton(f)], acts: [["Add to plan", `Add ${f} to the plan step it belongs to.`], ["Ask why", `Tell me why ${f} changed. No step lists it.`]] })),
  ...P.steps.filter(s => s.status === "fail").map(s => ({ key: `step-${s.id}`, c: "var(--rust)", k: `${stepName(s.id)} failed`, n: "✕", t: s.title, sub: s.result ? rich(s.result) : null, acts: [["Fix it", `${s.id} "${s.title}" failed. Find the cause, fix it and run its check again.`], ["Re-run check", `${s.id} "${s.title}" failed. Run its check again without changing anything.`]] })),
  ...P.steps.filter(s => s.status === "ask").map(s => ({ key: `step-${s.id}`, c: "var(--ochre)", k: `${stepName(s.id)} needs your OK`, n: "OK?", t: s.title, sub: s.result ? rich(s.result) : "Waiting for you to confirm", acts: [["Approve", `${s.id} "${s.title}" is approved.`], ["Not yet", `${s.id} "${s.title}" is not approved yet. Ask me what is missing.`]] })),
];
$("needs").hidden = needs.length + P.open.length === 0;
$("needGrid").hidden = needs.length === 0;
const NEED_COLUMNS = 12, NEEDS_PER_ROW = 4;
const needRows = Math.ceil(needs.length / NEEDS_PER_ROW);
const perRow = Math.ceil(needs.length / needRows);
const lastRowStart = (needRows - 1) * perRow;
const needLayout = i => ({
  span: NEED_COLUMNS / (i >= lastRowStart ? needs.length - lastRowStart : perRow),
  rowStart: i % perRow === 0,
  nextRow: i >= perRow,
});
const waiting = needs.length + answers.length;
mount("needCount", waiting ? `${waiting} ${waiting === 1 ? "item" : "items"}` : null);
mount("needGrid", needs.map((x, i) => { const at = needLayout(i); return h("div", {
    class: ["cell need", at.rowStart && "row-start", at.nextRow && "next-row"].filter(Boolean).join(" "),
    "data-key": x.key, "data-target": x.target ? "" : null, style: { "--c": x.c, "--hl": x.c, "--span": at.span } },
  h("header", null, tag(x.k, x.c)),
  h("div", { class: "body" }, h("span", { class: "num" }, x.n), text(x.t, x.sub)),
  h("footer", null, actions(x.key, x.acts))); }));

let openId = (P.steps.find(s => s.status === "fail") || P.steps.find(s => s.status === "ask"))?.id ?? null;
function renderSteps() {
  mount("stepRows", phases.map(phase => [phaseRow(phase), stepsOf(phase).map(renderStep)]));
  paintSel();
}
const phases = [...new Set(P.steps.map(s => s.phase))];
const stepsOf = phase => P.steps.filter(s => s.phase === phase);
function phaseRow(phase) {
  if (phase === null) return null;
  const steps = stepsOf(phase);
  return h("div", { class: "phase" }, h("h3", null, phase), label(`${steps.filter(s => s.status === "done").length} / ${steps.length} proven`));
}
function renderStep(s) {
    const isOpen = s.id === openId;
    return h("div", { class: `item${isOpen ? " open" : ""}`, "data-key": `step-${s.id}`, "data-target": "", style: { "--hl": `var(--st-${s.status})` },
        tabindex: "0", role: "button", "aria-expanded": String(isOpen),
        onclick: () => { openId = isOpen ? null : s.id; renderSteps(); select(isOpen ? null : `step-${s.id}`); } },
      h("div", { class: `row click${isOpen ? " open" : ""}` },
        h("span", null, icon(s.status)), h("span", { class: "id" }, num(s.id).padStart(2, "0")), h("span", { class: "t" }, s.title),
        h("span", { class: "why" }, s.why ?? ""), h("span", { class: "by label" }, s.check === "manual" ? "You check" : "Script checks"),
        h("span", { class: "chev" }, "›")),
      isOpen ? h("div", { class: "detail" },
        label("Done when"), h("span", null, s.doneWhen ? rich(s.doneWhen) : "Not stated"),
        s.run ? [label("Check"), h("span", null, copyable(s.run, h("code", null, s.run)))] : null,
        label("Result"), h("span", { class: s.claim ? "claim" : null }, s.result ? rich(s.result) : "Not checked yet"),
        s.proof ? [label("Proof"), h("span", null, rich(s.proof))] : null,
        label("Files"), h("span", { class: "files" }, s.files.length ? s.files.map(f => copyable(f, h("code", null, breakable(f)))) : "None"),
        s.url ? [label("Issue"), h("a", { class: "ext", href: s.url, target: "_blank", rel: "noopener" }, s.url.split("/").pop())] : null) : null);
}

let selKey = null, selTimer;
function paintSel() {
  document.querySelectorAll("[data-key]").forEach(el => {
    el.classList.remove("is-sel");
    if (el.dataset.key === selKey) { void el.offsetWidth; el.classList.add("is-sel"); }
  });
}
function select(key, go) {
  selKey = key; paintSel();
  clearTimeout(selTimer);
  selTimer = setTimeout(() => { selKey = null; paintSel(); }, 3000);
  if (!go || !key) return;
  const el = [...document.querySelectorAll("main [data-target]")].find(e => e.dataset.key === key);
  el?.scrollIntoView({ block: "center", behavior: "smooth" });
}
function openStep(id) { openId = id; renderSteps(); select(`step-${id}`, true); }

const waits = [
  ...P.steps.filter(s => s.status === "fail").map(s => ({ c: "var(--rust)", t: s.title, k: `${stepName(s.id)} failed`, key: `step-${s.id}`, go: () => openStep(s.id) })),
  ...P.steps.filter(s => s.status === "ask").map(s => ({ c: "var(--ochre)", t: s.title, k: `${stepName(s.id)} · your OK`, key: `step-${s.id}`, go: () => openStep(s.id) })),
  ...P.drift.map(f => ({ c: "var(--plum)", t: shortPath(f), k: "File not in plan", key: `drift-${f}`, go: () => select(`drift-${f}`, true) })),
  ...answers.map(q => ({ c: "var(--blue)", t: q.text, k: `${qName(q.id)} · answer`, key: `q-${q.id}`, go: () => select(`q-${q.id}`, true) })),
];
mount("hWaitN", String(waits.length));
mount("hWait", waits.length ? waits.map(w => h("a", { title: w.t, "data-key": w.key, style: { "--hl": w.c }, onclick: w.go },
  h("span", { class: "dot", style: { "--c": w.c } }), h("span", { class: "label" }, w.k), h("span", null, w.t))) : h("span", { class: "muted" }, "Nothing"));
mount("hFile", copyable(P.file, h("code", null, breakable(P.file))));
$("hBranchK").hidden = !P.branch;
if (P.branch) mount("hBranch", copyable(P.branch, h("code", null, P.branch)));
$("hTypeK").hidden = !P.label;
if (P.label) mount("hType", tag(P.label, labelColor[P.label]));
const hasBoard = Boolean(P.board.tracker) && P.board.tracker !== "local";
$("hBoardK").hidden = !hasBoard;
if (hasBoard) mount("hBoard", P.board.url
  ? h("a", { class: "ext", href: P.board.url, target: "_blank", rel: "noopener" }, P.board.id || P.board.tracker)
  : h("span", { class: "muted" }, P.board.tracker));
mount("hLegend", STACK_ORDER.map(st => [icon(st), h("span", { class: "muted" }, STATUS[st])]));

addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey || /input|textarea/i.test(e.target.tagName)) return;
  const item = e.target.closest?.(".item[role=button]");
  if (item && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    const key = item.dataset.key;
    item.click();
    document.querySelector(`main .item[data-key="${CSS.escape(key)}"]`)?.focus();
  } else if (e.key === "t") $("theme").click();
  else if (e.key === "b") toggleSidebarsIfOffered($("sidebars"));
  else if (e.key === "g") scrollTo({ top: 0, behavior: "smooth" });
});
renderSteps();

const questionActions = q => actions(`q-${q.id}`,
  q.def === "Not stated" ? [] : [[q.kind === "answer" ? "Use default" : "Keep it", `${q.id} "${q.text}": go with ${q.def}`]],
  { label: `Answer to ${qName(q.id)}`, reply: value => `${q.id} "${q.text}": ${value}` });
mount("qCount", `${P.open.length} open`);
mount("qRows", P.open.map(q => h("div", { class: "item", "data-key": `q-${q.id}`, "data-target": "", style: { "--hl": "var(--blue)" } },
  h("div", { class: "row" }, h("span", { class: "id" }, num(q.id).padStart(2, "0")), h("div", null, text(q.text, `If you skip it: ${q.def}`), questionActions(q)),
    tag(q.kind === "answer" ? "Answer" : "Assumed", q.kind === "answer" ? "var(--ochre)" : "var(--plum)")))));
const kc = { new: "var(--green)", same: "var(--grey)", watch: "var(--ochre)", stops: "var(--rust)" };
mount("cCount", `${P.changes.length} ${P.changes.length === 1 ? "change" : "changes"}`);
mount("cRows", P.changes.map(c => row("", h("span", { class: "lead" }, tag(c.kind, kc[c.kind])), h("span", null, rich(c.text)))));

if (P.flow) {
  mount("flowTitle", P.flow.title || "How it’s decided");
  mount("flowBody", h("div", { class: "node root" }, h("b", null, P.flow.root), P.flow.note ? label(P.flow.note) : null),
    h("ul", null, P.flow.branches.map(b => h("li", null,
      h("div", { class: "node when" }, icon(b.status), b.when), h("div", { class: "node then" }, b.then)))));
  const flow = $("flowBody");
  new ResizeObserver(() => drawWires(flow)).observe(flow);
  document.fonts?.ready.then(() => drawWires(flow));
}

function drawWires(flow) {
  const origin = flow.getBoundingClientRect();
  const box = el => {
    const r = el.getBoundingClientRect();
    return { l: r.left - origin.left, r: r.right - origin.left, b: r.bottom - origin.top, y: (r.top + r.bottom) / 2 - origin.top };
  };
  const arrowHead = (x, y) => `M${x - 5} ${y - 3.5}L${x} ${y}L${x - 5} ${y + 3.5}z`;
  const stacked = matchMedia("(max-width: 700px)").matches;
  const root = box(flow.querySelector(".root"));
  let lines = "", heads = "";
  for (const li of flow.querySelectorAll("li")) {
    const when = box(li.querySelector(".when")), then = box(li.querySelector(".then"));
    if (stacked) {
      const rootX = root.l + 12, whenX = when.l + 12;
      lines += `M${rootX} ${root.b}V${when.y - 8}Q${rootX} ${when.y} ${rootX + 8} ${when.y}H${when.l}`;
      lines += `M${whenX} ${when.b}V${then.y - 6}Q${whenX} ${then.y} ${whenX + 6} ${then.y}H${then.l - 5}`;
      heads += arrowHead(then.l, then.y);
    } else {
      const midX = (root.r + when.l) / 2;
      lines += `M${root.r} ${root.y}C${midX} ${root.y} ${midX} ${when.y} ${when.l} ${when.y}`;
      lines += `M${when.r} ${when.y}H${then.l - 5}`;
      heads += arrowHead(then.l, when.y);
    }
  }
  let wires = flow.querySelector(".wires");
  if (!wires) {
    wires = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    wires.setAttribute("class", "wires");
    wires.setAttribute("aria-hidden", "true");
    flow.prepend(wires);
  }
  wires.innerHTML = `<path d="${lines}"/><path class="head" d="${heads}"/>`;
}

const ac = { done: "var(--green)", fail: "var(--rust)", ask: "var(--ochre)", todo: "var(--grey)", blocked: "var(--grey)", drift: "var(--plum)", commit: "var(--ink2)", plan: "var(--blue)" };
mount("log", P.activity.map(a => row("", h("span", { class: "time" }, a.at),
  h("span", { class: "lead" }, h("span", { class: `dot${a.status === "commit" || a.status === "todo" ? " hollow" : ""}`, style: { "--c": ac[a.status] || "var(--grey)" } })),
  text(a.text, a.detail))));

function paintFresh() {
  const at = new Date(P.updatedAt), mins = Math.max(0, Math.round((Date.now() - at) / 60000));
  const ago = mins < 1 ? "just now" : mins < 60 ? `${mins} min ago` : mins < 1440 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} d ago`;
  const pad = n => String(n).padStart(2, "0");
  const when = `${at.toLocaleString("en-US", { month: "short", day: "numeric" })}, ${pad(at.getHours())}:${pad(at.getMinutes())}`;
  const stale = mins >= 1440, el = $("fresh");
  el.className = `label fresh${stale ? " stale" : ""}`;
  el.title = stale ? `Updated ${when}. Not updated for over a day, so progress may be out of date.` : `Updated ${when}`;
  mount("fresh", h("span", { class: "dot", style: { "--c": stale ? "var(--rust)" : "var(--green)" } }), h("span", { class: "when" }, `Updated ${when} ·`), h("b", null, ago));
}
paintFresh();
setInterval(paintFresh, 30000);

const sections = [...document.querySelectorAll("[data-name]")].filter(s => !s.hidden);
sections.forEach((s, i) => { const n = s.querySelector(".sh .n"); if (n) n.textContent = String(i).padStart(2, "0"); });
const counts = { needs: waiting, steps: P.steps.length, changes: P.changes.length, flow: P.flow?.branches.length, activity: P.activity.length };
mount("toc", sections.map((sec, i) => h("a", { href: `#${sec.id}`, "data-id": sec.id },
  h("b", null, String(i).padStart(2, "0")), h("span", { class: "nm", title: sec.dataset.name }, sec.dataset.name),
  counts[sec.id] != null ? h("span", { class: "c", "data-alert": sec.id === "needs" ? "" : null }, counts[sec.id]) : h("span"))));
function syncToc() {
  let cur = sections[0];
  sections.forEach(s => { if (s.getBoundingClientRect().top < innerHeight * .3) cur = s; });
  document.querySelectorAll("#toc a").forEach(a => a.classList.toggle("on", a.dataset.id === cur.id));
}
addEventListener("scroll", syncToc, { passive: true });
syncToc();

const SUN = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="3"/><path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M3 13l1-1M12 4l1-1"/></svg>';
const MOON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z"/></svg>';
const sysDark = matchMedia("(prefers-color-scheme: dark)");
const current = () => document.documentElement.dataset.theme || (sysDark.matches ? "dark" : "light");
function paintToggle() {
  const btn = $("theme"), dark = current() === "dark";
  btn.replaceChildren(new DOMParser().parseFromString(dark ? SUN : MOON, "image/svg+xml").documentElement);
  btn.title = dark ? "Switch to light" : "Switch to dark";
}
$("theme").onclick = () => {
  const t = current() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("plan-theme", t); } catch {}
  paintToggle();
};
sysDark.addEventListener("change", paintToggle);
paintToggle();
hydrateSidebars($("sidebars"));
hydrateBlocks(document, P.bands, { id: P.slug, title: P.title, url: P.pageUrl });
