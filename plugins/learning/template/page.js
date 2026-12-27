const sharedLook = document.getElementById("tokens").outerHTML + document.getElementById("look").outerHTML;
const pictureLook = "<style>body { background: var(--panel); }</style>";
const frames = [...document.querySelectorAll("iframe.picture")];

window.addEventListener("message", (event) => {
  const frame = frames.find((candidate) => candidate.contentWindow === event.source);
  const height = Number(event.data?.pictureHeight);
  if (frame && height > 0) {
    frame.style.height = `${Math.ceil(height)}px`;
  }
});

for (const answer of document.querySelectorAll("details")) {
  answer.addEventListener("toggle", () => {
    answer.querySelector("summary").textContent = answer.open ? "Hide the answer" : "Show the answer";
    if (answer.open) {
      answer.querySelectorAll("iframe.picture:not([srcdoc])").forEach(loadPicture);
    }
  });
}

function loadPicture(frame) {
  frame.srcdoc = frame.dataset.picture.replace("<body>", () => `${sharedLook}${pictureLook}<body>`);
}

for (const form of document.querySelectorAll(".predict")) {
  const field = form.querySelector("textarea");
  const status = form.querySelector("[role=status]");
  const key = `learning:${form.dataset.key}`;
  field.value = readSaved(key);
  field.addEventListener("input", () => save(key, field.value));
  form.querySelector("button").addEventListener("click", async () => {
    if (!field.value.trim()) {
      status.textContent = "Write your answer first.";
      field.focus();
      return;
    }
    const copied = await copy(`${form.dataset.intro}\nMy answer: ${field.value.trim()}`);
    status.textContent = copied ? "Copied. Paste it into the chat." : "Copying is blocked here. Type your answer in the chat instead.";
  });
}

function readSaved(key) {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    return;
  }
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyThroughField(text);
  }
}

function copyThroughField(text) {
  const field = document.createElement("textarea");
  field.value = text;
  document.body.append(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  return copied;
}
