const THEME_KEY = "plan-theme";
const COPIED_MS = 1400;
const ICON_OPEN = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">';
const COPY_ICON = `${ICON_OPEN}<rect x="5" y="5" width="8.5" height="8.5" rx="1"/><path d="M10.5 5V3a.5.5 0 0 0-.5-.5H3a.5.5 0 0 0-.5.5v7a.5.5 0 0 0 .5.5h2"/></svg>`;
const EXPAND_ICON = `${ICON_OPEN}<path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5L9 7M2.5 13.5L7 9"/></svg>`;
const JUMP_ICON = `${ICON_OPEN}<path d="M8 2.5v11M3.5 9L8 13.5 12.5 9"/></svg>`;
const PROMPT_ICON = `${ICON_OPEN}<path d="M8 3.6a2 2 0 0 0-3.9-.5A2.2 2.2 0 0 0 2.5 6.5a2.4 2.4 0 0 0 .4 3.9 2.3 2.3 0 0 0 2.7 2.9A2 2 0 0 0 8 12.4zM8 3.6a2 2 0 0 1 3.9-.5 2.2 2.2 0 0 1 1.6 3.4 2.4 2.4 0 0 1-.4 3.9 2.3 2.3 0 0 1-2.7 2.9A2 2 0 0 1 8 12.4M5.4 6.2q0 1.7-1.6 1.9M10.6 6.2q0 1.7 1.6 1.9"/></svg>`;
const CHECK_ICON = `${ICON_OPEN}<path d="M3 8.5l3 3 7-7"/></svg>`;
const SUN_ICON = `${ICON_OPEN}<circle cx="8" cy="8" r="3"/><path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M3 13l1-1M12 4l1-1"/></svg>`;
const MOON_ICON = `${ICON_OPEN}<path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z"/></svg>`;

function escapeText(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function copyIconHtml(icon = COPY_ICON) {
  return `<span class="copy-icon" aria-hidden="true">${icon}${CHECK_ICON}</span>`;
}

function copyButtonHtml(value, { shownHtml, label = value, icon, className } = {}) {
  const name = escapeText(label);
  const shown = shownHtml === undefined ? "" : `<span class="text">${shownHtml}</span>`;
  const classes = className ?? (shown ? "copy" : "copy bare");
  return `<button type="button" class="${classes}" data-copy="${escapeText(value)}" title="Copy ${name}" aria-label="Copy ${name}">${shown}${copyIconHtml(icon)}</button>`;
}

function freshness(updatedAt, now) {
  const at = new Date(updatedAt);
  const minutes = Math.max(0, Math.round((now - at) / 60000));
  const ago = minutes < 1 ? "just now" : minutes < 60 ? `${minutes} min ago` : minutes < 1440 ? `${Math.round(minutes / 60)} h ago` : `${Math.round(minutes / 1440)} d ago`;
  const pad = (value) => String(value).padStart(2, "0");
  const when = `${at.toLocaleString("en-US", { month: "short", day: "numeric" })}, ${pad(at.getHours())}:${pad(at.getMinutes())}`;
  return { ago, when, stale: minutes >= 1440 };
}

function copyThroughSelection(text) {
  const buffer = document.body.appendChild(document.createElement("textarea"));
  buffer.className = "copy-buffer";
  buffer.value = text;
  buffer.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    buffer.remove();
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyThroughSelection(text);
  }
}

const copiedTimers = new WeakMap();

function showCopied(button) {
  clearTimeout(copiedTimers.get(button));
  button.classList.add("done");
  copiedTimers.set(button, setTimeout(() => button.classList.remove("done"), COPIED_MS));
}

function hydrateCopy(root) {
  root.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy]");
    if (!button) {
      return;
    }
    event.stopPropagation();
    if (await copyText(button.dataset.copy)) {
      showCopied(button);
    } else {
      button.dispatchEvent(new CustomEvent("copy-failed", { bubbles: true }));
    }
  }, true);
}

function hydrateFresh(element, updatedAt) {
  const paint = () => {
    const { ago, when, stale } = freshness(updatedAt, Date.now());
    element.className = `label fresh l-row${stale ? " stale" : ""}`;
    element.title = stale ? `Updated ${when}. Not updated for over a day, so it may be out of date.` : `Updated ${when}`;
    element.innerHTML = `<span class="dot" style="--c: var(${stale ? "--rust" : "--green"})"></span><span class="when">Updated ${escapeText(when)} ·</span><b>${escapeText(ago)}</b>`;
  };
  paint();
  setInterval(paint, 30000);
}

function rememberTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
    return true;
  } catch {
    return false;
  }
}

function hydrateTheme(button) {
  const systemDark = matchMedia("(prefers-color-scheme: dark)");
  const current = () => document.documentElement.dataset.theme || (systemDark.matches ? "dark" : "light");
  const paint = () => {
    const dark = current() === "dark";
    button.innerHTML = dark ? SUN_ICON : MOON_ICON;
    button.title = dark ? "Switch to light" : "Switch to dark";
  };
  button.onclick = () => {
    const theme = current() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    rememberTheme(theme);
    paint();
  };
  systemDark.addEventListener("change", paint);
  paint();
}

function hydrateToc(sections) {
  const links = [...document.querySelectorAll("#toc a")];
  const sync = () => {
    let current = sections[0];
    sections.forEach((section) => {
      if (section.getBoundingClientRect().top < innerHeight * 0.3) {
        current = section;
      }
    });
    links.forEach((link) => link.classList.toggle("on", link.dataset.id === current.id));
  };
  addEventListener("scroll", sync, { passive: true });
  sync();
}

function hydrateKeys(themeButton, sidebarsButton) {
  addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || /input|textarea/i.test(event.target.tagName)) {
      return;
    }
    if (event.key === "t") {
      themeButton.click();
    } else if (event.key === "b") {
      toggleSidebarsIfOffered(sidebarsButton);
    } else if (event.key === "g") {
      scrollTo({ top: 0, behavior: "smooth" });
    }
  });
}
