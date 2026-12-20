function renderFactItem(row, item, index) {
  if (row.style === "numbered") {
    return `<span class="t numbered"><span class="id">${index + 1}</span><span>${item}</span></span>`;
  }
  return `<span class="${row.style === "text" ? "text" : "t"}">${item}</span>`;
}

function renderHeroPanel(panel) {
  const big = panel.big
    ? `<div class="big" style="--c: ${toneVar(panel.big.tone)}"><span class="num">${panel.big.value}${panel.big.total === null ? "" : `<small> / ${panel.big.total}</small>`}</span><span class="muted">${escapeText(panel.big.text)}</span></div>`
    : "";
  const parts = panel.bar.filter((part) => part.value > 0);
  const bar = parts.length > 0
    ? `<div class="stack" role="img" aria-label="${escapeText(parts.map((part) => `${part.value} ${part.text}`).join(", "))}">${parts.map((part) => `<i${part.hatched ? ' class="hatch"' : ""} style="--n: ${part.value}; --c: ${toneVar(part.tone)}"></i>`).join("")}</div>` +
      `<div class="counts">${parts.map((part) => `<span><span class="dot${part.hatched ? " hollow" : ""}" style="--c: ${toneVar(part.tone)}"></span><b>${part.value}</b><span class="muted">${escapeText(part.text)}</span></span>`).join("")}</div>`
    : "";
  const rows = panel.rows
    .map((row) => `<div class="fact"><span class="label">${escapeText(row.label)}</span>${row.items.map((item, index) => renderFactItem(row, item, index)).join("")}</div>`)
    .join("");
  return `<section class="cell"><header><h3>${escapeText(panel.title)}</h3>${panel.tag ? tagHtml(panel.tag.text, panel.tag.tone) : ""}</header><div class="body facts">${big}${bar}${rows}</div></section>`;
}

function renderHero(data) {
  const { hero } = data;
  const note = hero.note ? `<span class="label">${escapeText(hero.note)}</span>` : "";
  const lede = hero.lede ? `<div class="lede">${hero.lede}</div>` : "";
  const meta = hero.meta.length > 0
    ? `<div class="meta">${hero.meta.map((entry) => `<div><span class="label">${escapeText(entry.label)}</span><span class="t">${entry.html}</span></div>`).join("")}</div>`
    : "";
  return `<div class="cells hero-cells" style="--n: 2"><section class="cell"><div class="body"><div class="kicker">${hero.tags.map((tag) => tagHtml(tag.text, tag.tone)).join("")}${note}</div>` +
    `<h1${data.title.length > 36 ? ' class="long"' : ""}>${escapeText(data.title)}</h1>${lede}${meta}</div></section>${renderHeroPanel(hero.panel)}</div>`;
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

function start() {
  const data = JSON.parse(document.getElementById("doc-data").textContent);
  const view = renderDocument(data);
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

  hydrateBlocks(document, data.bands, { id: data.id, title: data.title, url: data.pageUrl });
  hydrateFresh(document.getElementById("fresh"), data.updatedAt);
  hydrateTheme(document.getElementById("theme"));
  hydrateToc([...document.querySelectorAll("[data-name]")]);
  hydrateSidebars(document.getElementById("sidebars"));
  hydrateKeys(document.getElementById("theme"), document.getElementById("sidebars"));
}

if (typeof document !== "undefined") {
  start();
}
