const STATUS_LABELS = { done: "Proven", fail: "Failed", ask: "Waiting for you", todo: "Not started", blocked: "Blocked" };
const OPTION_LABELS = { chosen: "Chosen", rejected: "Rejected", open: "Open" };
const OPTION_TONES = { chosen: "green", rejected: "grey", open: null };
const CALLOUT_LABELS = { note: "Note", important: "Important", warn: "Warning", win: "Goals" };
const FLUSH_BLOCKS = ["compare", "steps", "next", "evidence", "options", "course"];
const TONE_VARS = { accent: "var(--accent)", green: "var(--green)", rust: "var(--rust)", grey: "var(--grey)", blue: "var(--blue)", ochre: "var(--ochre)", plum: "var(--plum)" };

const LONG_TITLE = 72;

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
  return `<div class="code"><header class="l-split" style="--gap: var(--s3)"><span class="label text">${escapeText(label)}</span>${copyButtonHtml(block.raw, { label: "code" })}</header>` +
    `<pre${block.shell ? ' class="shell"' : ""}><code>${block.html}</code></pre></div>`;
}

function renderMermaidBlock(block) {
  return `<div class="diagram"><header class="l-split" style="--gap: var(--s3)"><span class="label">Diagram</span>${expandButtonHtml()}</header>${block.svg}</div>`;
}

function expandButtonHtml() {
  return `<button class="copy bare" data-expand title="Full screen" aria-label="Full screen">${EXPAND_ICON}</button>`;
}

function renderCalloutBlock(block) {
  return `<div class="callout ${block.variant}"><span class="tag">${CALLOUT_LABELS[block.variant]}</span><div class="callout-body">${renderBlocks(block.blocks)}</div></div>`;
}

function renderStep(step, index) {
  const predict = step.predict ? " predict" : "";
  return `<div class="row l-media${predict}" style="--gap: var(--s3)"><span class="id">${index + 1}</span><div class="l-stack" style="--gap: var(--s3)">${renderBlocks(step.blocks)}</div></div>`;
}

function renderStepsBlock(block) {
  const rows = block.steps.map(renderStep).join("");
  return `<div class="steps-list">${rows}</div>`;
}

function renderPredictBlock(block) {
  return `<div class="predict-box l-stack" style="--gap: var(--s3)"><span class="label">Predict first</span><p>${block.question}</p>` +
    `<button class="btn reveal" data-reveal>Show answer</button><div class="predict-answer text" hidden>${block.answer}</div></div>`;
}

function renderTermsBlock(block) {
  const head = `<div class="row head">${block.header.map((cell) => `<span class="label text">${cell}</span>`).join("")}</div>`;
  const rows = block.rows.map((row) => `<div class="row">${row.map((cell) => `<span class="text">${cell}</span>`).join("")}</div>`).join("");
  return `<div class="term">${head}${rows}</div>`;
}

function renderCompareCell(cell, index) {
  if (index === 0) {
    return `<span class="t text">${cell.html}</span>`;
  }
  return cell.tone ? `<span class="text ${cell.tone}">${cell.html}</span>` : `<span class="text">${cell.html}</span>`;
}

function renderCompareBlock(block) {
  const head = `<div class="row head">${block.header.map((cell) => (cell ? `<span class="label text">${cell}</span>` : "<span></span>")).join("")}</div>`;
  const rows = block.rows.map((row) => `<div class="row">${row.map(renderCompareCell).join("")}</div>`).join("");
  return `<div class="cmp" style="--cols: ${block.header.length - 1}">${head}${rows}</div>`;
}

function renderSourcesBlock(block) {
  if (block.sources.length === 0) {
    return '<p class="muted">No sources cited.</p>';
  }
  const items = block.sources
    .map((source) => `<li><a href="${escapeText(source.url)}" target="_blank" rel="noopener">${escapeText(source.label)}</a> <span class="muted">${escapeText(hostOf(source.url))}</span></li>`)
    .join("");
  return `<ol class="sources-list l-stack" style="--gap: var(--s1)">${items}</ol>`;
}

function promptHtml(row) {
  return `<div class="prompt"><span class="text">${row.html}</span>${copyButtonHtml(row.prompt, { label: `prompt: ${row.label}`, icon: PROMPT_ICON, className: "btn icon" })}</div>`;
}

function renderNextBlock(block) {
  const rows = block.rows.map((row) => `<div class="row"><span class="label">${escapeText(row.label)}</span>${row.prompt ? promptHtml(row) : `<span class="text">${row.html}</span>`}</div>`).join("");
  return `<div class="next">${rows}</div>`;
}

function renderOptionsBlock(block) {
  const rows = block.options
    .map((option) => `<div class="row ${option.status}"><span>${tagHtml(OPTION_LABELS[option.status], OPTION_TONES[option.status])}</span>` +
      `<div class="l-stack" style="--gap: var(--s1)"><span class="t text">${option.title}</span><span class="muted text">${option.reason}</span></div></div>`)
    .join("");
  return `<div class="opts">${rows}</div>`;
}

function renderEvidenceBlock(block) {
  const rows = block.rows
    .map((row) => {
      const image = row.image ? assetTile(row.image, row.image.caption, true) : "";
      return `<div class="row ev" style="--c: var(--st-${row.status})"><span class="lead">${statusIcon(row.status)}</span>` +
        `<div class="l-stack" style="--gap: var(--s2)"><span class="t text">${row.claim}</span>${row.proof ? `<span class="muted text">${row.proof}</span>` : ""}` +
        `${row.output ? `<pre class="out">${escapeText(row.output)}</pre>` : ""}${image}</div><span class="label state">${STATUS_LABELS[row.status]}</span></div>`;
    })
    .join("");
  return `<div class="l-stack" style="--gap: 0">${rows}</div>`;
}

function renderDetailsBlock(block) {
  return `<details class="details"><summary class="l-media" style="--gap: var(--s3); --align: center"><span class="text">${block.summary}</span></summary><div class="details-body l-stack" style="--gap: var(--s4)">${renderBlocks(block.blocks)}</div></details>`;
}

function renderQuoteBlock(block) {
  const source = block.source ? `<figcaption class="label">${block.source}</figcaption>` : "";
  return `<figure class="quote l-stack" style="--gap: var(--s2)"><blockquote class="l-stack" style="--gap: var(--s3)">${block.html}</blockquote>${source}</figure>`;
}

function renderCourseBlock(block) {
  return block.groups
    .map((group) => {
      const rows = group.items
        .map((item) => {
          const planned = item.status === "planned";
          const title = planned ? `<span class="t">${escapeText(item.title)}</span>` : `<a class="t" href="${escapeText(item.href)}">${escapeText(item.title)}</a>`;
          const detail = item.minutes ? `${item.minutes} min` : "";
          const state = planned ? " planned" : "";
          return `<div class="row${state}"><span class="id">${item.number === null ? "·" : pad(item.number)}</span>${title}` +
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
  sim: renderSimBlock,
};

function renderBlocks(blocks) {
  return blocks.map((block) => BLOCK_RENDERERS[block.type](block)).join("");
}

function renderCell(cell) {
  const flush = cell.blocks.length > 0 && cell.blocks.every((block) => FLUSH_BLOCKS.includes(block.type));
  const header = cell.title
    ? `<header><h3>${cell.titleHtml}</h3>${cell.label ? `<span class="label">${cell.label}</span>` : ""}</header>`
    : "";
  const body = flush ? "body flush" : "body";
  return `<section class="cell">${header}<div class="${body}">${renderBlocks(cell.blocks)}</div></section>`;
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
  const split = row.length > 1 ? " split" : "";
  return `<div class="cells${split}">${row.map((cell) => renderCell(cell)).join("")}</div>`;
}

function renderBand(band, index) {
  const label = band.label ? `<span class="label">${band.label}</span>` : "";
  return `<section class="band" id="${band.id}" data-name="${escapeText(band.title)}"><div class="sh"><span class="n">${pad(index + 1)}</span><h2>${band.titleHtml}</h2>${label}</div>` +
    `${cellRows(band.cells).map((row) => renderRow(row)).join("")}</section>`;
}

function renderHeroFact(fact) {
  const parts = fact.bar.filter((part) => part.value > 0);
  const bar = parts.length > 0
    ? `<div class="stack" role="img" aria-label="${escapeText(parts.map((part) => `${part.value} ${part.text}`).join(", "))}">${parts.map((part) => `<i${part.hatched ? ' class="hatch"' : ""} title="${escapeText(`${part.value} ${part.text}`)}" style="--n: ${part.value}; --c: ${toneVar(part.tone)}"></i>`).join("")}</div>`
    : "";
  const value = fact.jump ? `<a class="jump" href="#${escapeText(fact.jump)}"><span class="text">${fact.html}</span>${JUMP_ICON}</a>` : fact.html;
  return `<div class="cell"><div class="body"><span class="label">${escapeText(fact.label)}</span><span class="t text"${fact.tone ? ` style="--c: ${toneVar(fact.tone)}"` : ""}>${value}</span>${bar}</div></div>`;
}

function renderHero({ title, hero }) {
  const note = hero.note ? `<span class="label">${escapeText(hero.note)}</span>` : "";
  const lede = hero.lede ? `<div class="lede text">${hero.lede}</div>` : "";
  const points = hero.points.length > 0
    ? `<div class="cells strip points" style="--w: ${hero.points.length === 4 ? "40%" : "30%"}">${hero.points.map((point) => `<div class="cell"><div class="body"><span class="label">${escapeText(point.label)}</span><p>${point.html}</p></div></div>`).join("")}</div>`
    : "";
  const facts = hero.facts.length > 0 ? `<div class="cells strip facts">${hero.facts.map(renderHeroFact).join("")}</div>` : "";
  return `<div class="cells hero-cells"><div class="cell"><div class="body"><div class="kicker">${hero.tags.map((tag) => tagHtml(tag.text, tag.tone)).join("")}${note}</div>` +
    `<h1${title.length > LONG_TITLE ? ' class="long"' : ""}>${escapeText(title)}</h1>${lede}</div></div></div>${points}${facts}`;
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

function hydrateBlocks(root, bands, page) {
  const storage = browserStorage();
  const quizzes = bands.flatMap((band) => band.cells.flatMap((cell) => cell.blocks)).filter((block) => block.type === "quiz");
  if (quizzes.length > 0) {
    hydrateQuiz(root, quizzes, page, storage, new Date().toISOString().slice(0, 10));
  }
  const viewer = root.body.appendChild(root.createElement("div"));
  viewer.hidden = true;
  hydrateViewer(root, viewer);
  hydrateExplain(root);
  hydrateSims(root);
  hydrateCopy(root);
  hydrateReveals(root);
  hydrateTips(root);
  hydrateJumps(root);
  hydratePrintDetails(root);
  hydrateScores(root, storage);
}
