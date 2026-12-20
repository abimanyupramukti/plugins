const STATUS_LABELS = { done: "Proven", fail: "Failed", ask: "Waiting for you", todo: "Not started", blocked: "Blocked" };
const OPTION_LABELS = { chosen: "Chosen", rejected: "Rejected", open: "Open" };
const OPTION_TONES = { chosen: "green", rejected: "grey", open: null };
const CALLOUT_LABELS = { note: "Note", important: "Important", warn: "Warning", win: "Goals" };
const FLUSH_BLOCKS = ["compare", "steps", "next", "evidence", "options", "course"];
const TONE_VARS = { accent: "var(--accent)", green: "var(--green)", rust: "var(--rust)", grey: "var(--grey)", blue: "var(--blue)", ochre: "var(--ochre)", plum: "var(--plum)" };

function toneVar(tone) {
  return tone ? TONE_VARS[tone] : null;
}

function tagHtml(text, tone) {
  return `<span class="tag"${tone ? ` style="--c: ${toneVar(tone)}"` : ""}>${escapeText(text)}</span>`;
}

function pad(number) {
  return String(number).padStart(2, "0");
}

function statusIcon(status) {
  const color = `var(--st-${status})`;
  const open = '<svg viewBox="0 0 14 14" width="14" height="14" class="st" aria-hidden="true">';
  if (status === "done" || status === "fail") {
    const mark = status === "done" ? "M4.3 7.2l1.8 1.8 3.6-3.8" : "M5 5l4 4M9 5l-4 4";
    return `${open}<circle cx="7" cy="7" r="6" fill="${color}"/><path d="${mark}" fill="none" stroke="var(--st-on)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  const dash = status === "blocked" ? ' stroke-dasharray="2 2"' : "";
  const quarter = status === "ask" ? `<path d="M7 7V1.5A5.5 5.5 0 0 1 12.5 7z" fill="${color}"/>` : "";
  return `${open}<circle cx="7" cy="7" r="5.5" fill="none" stroke="${color}" stroke-width="1.5"${dash}/>${quarter}</svg>`;
}

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

function renderProseBlock(block) {
  return `<div class="prose">${block.html}</div>`;
}

function renderCodeBlock(block) {
  const label = block.title ?? (block.language || "text");
  return `<div class="code"><header><span class="label">${escapeText(label)}</span>${copyButtonHtml(block.raw, undefined, "code")}</header>` +
    `<pre${block.shell ? ' class="shell"' : ""}><code>${block.html}</code></pre></div>`;
}

function renderMermaidBlock(block) {
  return `<div class="diagram"><header><span class="label">Diagram</span>${expandButtonHtml()}</header>${block.svg}</div>`;
}

function expandButtonHtml() {
  return `<button class="copy bare" data-expand title="Full screen" aria-label="Full screen">${EXPAND_ICON}</button>`;
}

function renderCalloutBlock(block) {
  return `<div class="callout ${block.variant}"><span class="tag">${CALLOUT_LABELS[block.variant]}</span><div class="callout-body">${renderBlocks(block.blocks)}</div></div>`;
}

function renderStepsBlock(block) {
  const rows = block.steps
    .map((step, index) => `<div class="row${step.predict ? " predict" : ""}"><span class="id">${index + 1}</span><div>${renderBlocks(step.blocks)}</div></div>`)
    .join("");
  return `<div class="steps-list">${rows}</div>`;
}

function renderPredictBlock(block) {
  return `<div class="predict-box"><span class="label">Predict first</span><p>${block.question}</p>` +
    `<button class="btn reveal" data-reveal>Show answer</button><div class="predict-answer" hidden>${block.answer}</div></div>`;
}

function renderTermsBlock(block) {
  const head = `<div class="row head">${block.header.map((cell) => `<span class="label">${cell}</span>`).join("")}</div>`;
  const rows = block.rows.map((row) => `<div class="row">${row.map((cell) => `<span>${cell}</span>`).join("")}</div>`).join("");
  return `<div class="term">${head}${rows}</div>`;
}

function renderCompareBlock(block) {
  const head = `<div class="row head">${block.header.map((cell) => (cell ? `<span class="label">${cell}</span>` : "<span></span>")).join("")}</div>`;
  const rows = block.rows
    .map((row) => `<div class="row">${row.map((cell, index) => (index === 0 ? `<span class="t">${cell.html}</span>` : `<span${cell.tone ? ` class="${cell.tone}"` : ""}>${cell.html}</span>`)).join("")}</div>`)
    .join("");
  return `<div class="cmp" style="--cols: ${block.header.length - 1}">${head}${rows}</div>`;
}

function renderSourcesBlock(block) {
  if (block.sources.length === 0) {
    return '<p class="muted">No sources cited.</p>';
  }
  const items = block.sources
    .map((source) => `<li><a href="${escapeText(source.url)}" target="_blank" rel="noopener">${escapeText(source.label)}</a> <span class="muted">${escapeText(hostOf(source.url))}</span></li>`)
    .join("");
  return `<ol class="sources-list">${items}</ol>`;
}

function promptHtml(row) {
  return `<div class="prompt"><span>${row.html}</span><button class="btn icon" data-copy="${escapeText(row.prompt)}" title="Copy prompt" aria-label="Copy prompt: ${escapeText(row.label)}">${PROMPT_ICON}</button></div>`;
}

function renderNextBlock(block) {
  const rows = block.rows.map((row) => `<div class="row"><span class="label">${escapeText(row.label)}</span>${row.prompt ? promptHtml(row) : `<span>${row.html}</span>`}</div>`).join("");
  return `<div class="next">${rows}</div>`;
}

function renderOptionsBlock(block) {
  const rows = block.options
    .map((option) => `<div class="row ${option.status}"><span>${tagHtml(OPTION_LABELS[option.status], OPTION_TONES[option.status])}</span>` +
      `<div class="body-text"><span class="t">${option.title}</span><span class="muted">${option.reason}</span></div></div>`)
    .join("");
  return `<div class="opts">${rows}</div>`;
}

function renderEvidenceBlock(block) {
  const rows = block.rows
    .map((row) => {
      const image = row.image ? assetTile(row.image, row.image.caption, true) : "";
      return `<div class="row ev" style="--c: var(--st-${row.status})"><span class="lead">${statusIcon(row.status)}</span>` +
        `<div class="body-text"><span class="t">${row.claim}</span>${row.proof ? `<span class="muted">${row.proof}</span>` : ""}` +
        `${row.output ? `<pre class="out">${escapeText(row.output)}</pre>` : ""}${image}</div><span class="label state">${STATUS_LABELS[row.status]}</span></div>`;
    })
    .join("");
  return `<div class="evidence">${rows}</div>`;
}

function renderDetailsBlock(block) {
  return `<details class="details"><summary>${block.summary}</summary><div class="details-body">${renderBlocks(block.blocks)}</div></details>`;
}

function renderQuoteBlock(block) {
  const source = block.source ? `<figcaption class="label">${block.source}</figcaption>` : "";
  return `<figure class="quote"><blockquote>${block.html}</blockquote>${source}</figure>`;
}

function renderCourseBlock(block) {
  return block.groups
    .map((group) => {
      const rows = group.items
        .map((item) => {
          const planned = item.status === "planned";
          const title = planned ? `<span class="t">${escapeText(item.title)}</span>` : `<a class="t" href="${escapeText(item.href)}">${escapeText(item.title)}</a>`;
          const detail = item.minutes ? `${item.minutes} min` : "";
          return `<div class="row${planned ? " planned" : ""}"><span class="id">${item.number === null ? "·" : pad(item.number)}</span>${title}` +
            `<span class="label" data-score-for="${escapeText(item.id)}" data-detail="${escapeText(detail)}">${escapeText(planned ? "Planned" : detail)}</span></div>`;
        })
        .join("");
      return `<div class="course"><div class="row group"><span class="label">${escapeText(group.title)}</span></div>${rows}</div>`;
    })
    .join("");
}

const BLOCK_RENDERERS = {
  prose: renderProseBlock,
  code: renderCodeBlock,
  mermaid: renderMermaidBlock,
  quiz: renderQuiz,
  gallery: renderGallery,
  "diff-images": renderDiffImages,
  callout: renderCalloutBlock,
  steps: renderStepsBlock,
  predict: renderPredictBlock,
  terms: renderTermsBlock,
  compare: renderCompareBlock,
  sources: renderSourcesBlock,
  next: renderNextBlock,
  options: renderOptionsBlock,
  evidence: renderEvidenceBlock,
  course: renderCourseBlock,
  details: renderDetailsBlock,
  quote: renderQuoteBlock,
  explain: renderExplainBlock,
};

function renderBlocks(blocks) {
  return blocks.map((block) => BLOCK_RENDERERS[block.type](block)).join("");
}

function renderCell(cell) {
  const flush = cell.blocks.length > 0 && cell.blocks.every((block) => FLUSH_BLOCKS.includes(block.type));
  const header = cell.title
    ? `<header><h3>${cell.titleHtml}</h3>${cell.label ? `<span class="label">${cell.label}</span>` : ""}</header>`
    : "";
  return `<section class="cell">${header}<div class="body${flush ? " flush" : ""}">${renderBlocks(cell.blocks)}</div></section>`;
}

function cellRows(cells) {
  const rows = [];
  cells.forEach((cell) => {
    if (cell.beside && rows.length > 0) {
      rows.at(-1).push(cell);
    } else {
      rows.push([cell]);
    }
  });
  return rows;
}

function renderRow(row) {
  if (row[0].wide) {
    return renderBlocks(row[0].blocks);
  }
  return `<div class="cells${row.length > 1 ? " split" : ""}">${row.map((cell) => renderCell(cell)).join("")}</div>`;
}

function renderBand(band, index) {
  const label = band.label ? `<span class="label">${band.label}</span>` : "";
  return `<section class="band" id="${band.id}" data-name="${escapeText(band.title)}"><div class="sh"><span class="n">${pad(index + 1)}</span><h2>${band.titleHtml}</h2>${label}</div>` +
    `${cellRows(band.cells).map((row) => renderRow(row)).join("")}</section>`;
}

function renderFactItem(row, item, index) {
  if (row.style === "numbered") {
    return `<span class="t numbered"><span class="id">${index + 1}</span><span>${item}</span></span>`;
  }
  return `<span class="${row.style === "text" ? "text" : "t"}">${item}</span>`;
}

function renderHero(data) {
  const { hero } = data;
  const note = hero.note ? `<span class="label">${escapeText(hero.note)}</span>` : "";
  const lede = hero.lede ? `<div class="lede">${hero.lede}</div>` : "";
  const stats = hero.stats.length > 0
    ? `<div class="stats">${hero.stats.map((stat) => `<div><span class="num">${escapeText(stat.value)}</span><span class="label">${escapeText(stat.label)}</span></div>`).join("")}</div>`
    : "";
  const rows = hero.rows
    .map((row) => `<div class="fact"><span class="label">${escapeText(row.label)}</span>${row.items.map((item, index) => renderFactItem(row, item, index)).join("")}</div>`)
    .join("");
  const facts = stats || rows ? `<section class="cell"><div class="body facts">${stats}${rows}</div></section>` : "";
  return `<div class="cells hero-cells" style="--n: ${facts ? 2 : 1}"><section class="cell"><div class="body"><div class="kicker">${hero.tags.map((tag) => tagHtml(tag.text, tag.tone)).join("")}${note}</div>` +
    `<h1${data.title.length > 36 ? ' class="long"' : ""}>${escapeText(data.title)}</h1>${lede}</div></section>${facts}</div>`;
}

function renderHelperItem(item) {
  if (item.kind === "copy") {
    return copyButtonHtml(item.value, `<code>${escapeText(item.shown)}</code>`);
  }
  if (item.kind === "legend") {
    return `<div class="legend">${item.entries.map((entry) => `<span class="dot${entry.hollow ? " hollow" : ""}" style="--c: ${toneVar(entry.tone)}"></span><span class="muted">${escapeText(entry.text)}</span>`).join("")}</div>`;
  }
  if (item.kind === "progress") {
    return `<span class="muted" data-progress="${escapeText(item.ids.join(","))}"></span>`;
  }
  if (item.kind === "scores") {
    return `<div class="keys">${item.items.map((lesson) => `<span class="label">${lesson.number === null ? "·" : pad(lesson.number)}</span><span class="muted" data-score-for="${escapeText(lesson.id)}">Not taken</span>`).join("")}</div>`;
  }
  return `<span>${item.html}</span>`;
}

function renderHelper(data) {
  const sections = data.helper
    .map((section) => `<div><span class="label">${escapeText(section.label)}</span>${section.items.map(renderHelperItem).join("")}</div>`)
    .join("");
  return `<div><span class="label">Helper</span></div>${sections}<div class="grow"></div>` +
    `<div><span class="label">Keys</span><div class="keys"><span><span class="kbd">T</span></span><span class="muted">Light / dark</span>` +
    `<span><span class="kbd">B</span></span><span class="muted">Show / hide sidebars</span>` +
    `<span><span class="kbd">G</span></span><span class="muted">Back to top</span></div></div>`;
}

function renderToc(data) {
  const quizQuestions = totalQuestions(data.bands.flatMap((band) => band.cells.flatMap((cell) => cell.blocks)).filter((block) => block.type === "quiz"));
  const entries = [{ id: "top", name: "Overview", count: "", number: "·" }].concat(
    data.bands.map((band, index) => ({
      id: band.id,
      name: band.title,
      count: band.cells.some((cell) => cell.blocks.some((block) => block.type === "quiz" && block.last)) ? String(quizQuestions) : "",
      number: pad(index + 1),
    })),
  );
  return entries
    .map((entry) => `<a href="#${entry.id}" data-id="${entry.id}"><b>${entry.number}</b><span class="nm" title="${escapeText(entry.name)}">${escapeText(entry.name)}</span><span class="c">${entry.count}</span></a>`)
    .join("");
}

function renderDocument(data) {
  return {
    title: `${data.title} · ${data.kind}`,
    mark: data.mark,
    crumb: `<span class="path">${escapeText(data.crumb.path)}</span>${escapeText(data.crumb.name)}`,
    crumbTitle: `${data.crumb.path}${data.crumb.name}`,
    hero: renderHero(data),
    bands: data.bands.map((band, index) => renderBand(band, index)).join(""),
    help: renderHelper(data),
    toc: renderToc(data),
  };
}

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function glowTitle(root, hash) {
  const title = hash.length > 1 ? root.getElementById(decodeURIComponent(hash.slice(1)))?.querySelector(".sh h2") : null;
  if (!title) {
    return;
  }
  title.classList.remove("glow");
  void title.offsetWidth;
  title.classList.add("glow");
}

function hydrateJumps(root) {
  root.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (link) {
      glowTitle(root, link.getAttribute("href"));
    }
  });
  glowTitle(root, location.hash);
}

function hydrateReveals(root) {
  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-reveal]");
    if (!button) {
      return;
    }
    const answer = button.nextElementSibling;
    answer.hidden = !answer.hidden;
    button.textContent = answer.hidden ? "Show answer" : "Hide answer";
  });
}

const TIP_GUTTER = 16;

function tipShift(left, right, viewportWidth) {
  const intoView = Math.min(0, viewportWidth - TIP_GUTTER - right);
  return Math.max(intoView, TIP_GUTTER - left);
}

function placeTip(tip) {
  const text = tip.querySelector(".tip-text");
  if (!text) {
    return;
  }
  text.style.setProperty("--tip-shift", "0px");
  const { left, right } = text.getBoundingClientRect();
  text.style.setProperty("--tip-shift", `${tipShift(left, right, document.documentElement.clientWidth)}px`);
}

function hydrateTips(root) {
  const place = (event) => {
    const tip = event.target.closest?.(".tip");
    if (tip) {
      placeTip(tip);
    }
  };
  root.addEventListener("pointerover", place);
  root.addEventListener("focusin", place);
}

function hydratePrintDetails(root) {
  let reopened = [];
  window.addEventListener("beforeprint", () => {
    reopened = [...root.querySelectorAll("details:not([open])")];
    reopened.forEach((details) => details.setAttribute("open", ""));
  });
  window.addEventListener("afterprint", () => {
    reopened.forEach((details) => details.removeAttribute("open"));
    reopened = [];
  });
}

function hydrateScores(root, storage) {
  root.querySelectorAll("[data-score-for]").forEach((element) => {
    const last = readScores(storage, element.dataset.scoreFor).at(-1);
    if (last) {
      element.textContent = `Last: ${last.correct} of ${last.total}`;
    }
  });
  root.querySelectorAll("[data-progress]").forEach((element) => {
    const ids = element.dataset.progress.split(",").filter(Boolean);
    const taken = ids.filter((id) => readScores(storage, id).length > 0).length;
    element.textContent = `${taken} of ${ids.length} lessons taken`;
  });
}

function start() {
  const data = JSON.parse(document.getElementById("doc-data").textContent);
  const view = renderDocument(data);
  const storage = browserStorage();
  document.title = view.title;
  document.documentElement.dataset.kind = data.kind;
  const mark = document.querySelector(".mark i");
  if (data.icon) {
    mark.outerHTML = data.icon;
  } else {
    mark.textContent = data.emoji;
  }
  document.querySelector(".mark").append(view.mark);
  const crumb = document.getElementById("crumb");
  crumb.innerHTML = view.crumb;
  crumb.title = view.crumbTitle;
  document.getElementById("top").innerHTML = view.hero;
  document.querySelector("main.wrap").insertAdjacentHTML("beforeend", view.bands);
  document.querySelector("aside.help").innerHTML = view.help;
  document.getElementById("toc").innerHTML = view.toc;

  const quizzes = data.bands.flatMap((band) => band.cells.flatMap((cell) => cell.blocks)).filter((block) => block.type === "quiz");
  if (quizzes.length > 0) {
    hydrateQuiz(document, quizzes, { id: data.id, title: data.title, url: data.pageUrl }, storage, new Date().toISOString().slice(0, 10));
  }
  const viewer = document.body.appendChild(document.createElement("div"));
  viewer.hidden = true;
  hydrateViewer(document, viewer);
  hydrateExplain(document);
  hydrateCopy(document);
  hydrateReveals(document);
  hydrateTips(document);
  hydrateJumps(document);
  hydratePrintDetails(document);
  hydrateScores(document, storage);
  hydrateFresh(document.getElementById("fresh"), data.updatedAt);
  hydrateTheme(document.getElementById("theme"));
  hydrateToc([...document.querySelectorAll("[data-name]")]);
  hydrateSidebars(document.getElementById("sidebars"));
  hydrateKeys(document.getElementById("theme"), document.getElementById("sidebars"));
}

if (typeof document !== "undefined") {
  start();
}
