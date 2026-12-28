const SIM_FRAME_LIMIT = 0.05;
const SIM_UNSURE = "I'm not sure";
const SIM_SCENES = [];

function isSimModeOpen(sim, index, guessed) {
  return guessed || sim.question === null || (index === 0 && sim.modes.length > 1);
}

function simTimeAfter(time, elapsed, speed, length) {
  return Math.min(length, time + Math.max(0, Math.min(SIM_FRAME_LIMIT, elapsed)) * 2 ** speed);
}

function simVerdict(question, chosen) {
  const option = question.options[chosen];
  if (!option) {
    return "You weren't sure.";
  }
  return option.key === question.answer ? "Your guess was right." : `You guessed “${option.text}”.`;
}

function simLockText(sim, guessed) {
  const closed = sim.modes.filter((mode, index) => !isSimModeOpen(sim, index, guessed)).map((mode) => `“${mode.label}”`);
  if (closed.length === 0) {
    return "";
  }
  return sim.modes.length === 1 ? "Play opens after your guess." : `${closed.join(" and ")} ${closed.length > 1 ? "open" : "opens"} after your guess.`;
}

function renderSimQuestion(question) {
  if (!question) {
    return "";
  }
  const options = [...question.options.map((option) => option.text), SIM_UNSURE]
    .map((text, index) => `<button type="button" class="btn" aria-pressed="false" data-sim-guess="${index}">${escapeText(text)}</button>`)
    .join("");
  return `<div class="sim-ask l-stack" style="--gap: var(--s2)" role="group" aria-label="Your guess"><b class="text">${question.html}</b>${options}<p class="sim-note" role="status">Pick one, even if it's only a feeling.</p></div>` +
    `<div class="sim-after l-stack" aria-live="polite"><div class="l-stack" data-sim-answer hidden><p class="text"><b data-sim-verdict></b> ${question.truth}</p><div class="prose text">${question.explain}</div></div></div>`;
}

function renderSimBlock({ sim }) {
  const reads = sim.reads.map((label) => `<div class="l-stack" style="--gap: var(--s1)"><span class="label">${escapeText(label)}</span><b data-sim-read></b></div>`).join("");
  const modes = sim.modes.length > 1 ? renderSegmented("What runs", "sim-mode", sim.modes.map(({ id, label }) => ({ value: id, label })), sim.modes[0].id) : "";
  return `<div class="sim-wrap" data-sim="${escapeText(JSON.stringify(sim))}"><div class="sim"><div class="sim-text prose text">${sim.text}</div>${renderSimQuestion(sim.question)}` +
    `<figure class="sim-figure"><figcaption class="label">${escapeText(sim.title)}</figcaption><div class="sim-stage"><svg viewBox="0 0 ${sim.size.width} ${sim.size.height}" role="img" aria-label="${escapeText(sim.title)}"></svg></div>` +
    `<div class="sim-reads">${reads}</div><div class="sim-bar l-row">${modes}<button type="button" class="btn primary" data-sim-play>Play</button><button type="button" class="btn" data-sim-restart>Restart</button>` +
    `<label class="sim-speed">Slow<input type="range" min="-1.6" max="2.2" step="0.1" value="0" aria-label="Speed">Fast</label><p class="sim-note" data-sim-lock></p></div></figure></div></div>`;
}

function loadSimScene(root, source) {
  const index = SIM_SCENES.length;
  const script = root.createElement("script");
  script.textContent = `SIM_SCENES[${index}] = (${source}\n);`;
  root.body.append(script);
  script.remove();
  return SIM_SCENES[index];
}

function pointAtSimPart(element, part) {
  element.classList.toggle("sim-pointing", part !== null);
  element.querySelectorAll("[data-part]").forEach((candidate) => {
    const isPart = candidate.dataset.part === part;
    candidate.classList.toggle("sim-lit", isPart);
    candidate.classList.toggle("sim-holds", part !== null && !isPart && candidate.querySelector(`[data-part="${part}"]`) !== null);
  });
}

function hydrateSimWords(element) {
  element.querySelectorAll("[data-sim-part]").forEach((word) => {
    const point = () => pointAtSimPart(element, word.dataset.simPart);
    const release = () => pointAtSimPart(element, null);
    word.addEventListener("mouseenter", point);
    word.addEventListener("focus", point);
    word.addEventListener("mouseleave", () => {
      if (word !== document.activeElement) {
        release();
      }
    });
    word.addEventListener("blur", release);
  });
}

function startSim(root, element) {
  const sim = JSON.parse(element.dataset.sim);
  const scene = loadSimScene(root, sim.scene);
  const find = (selector) => element.querySelector(selector);
  const kit = createSimKit(find(".sim-stage svg"));
  const play = find("[data-sim-play]");
  const speed = find(".sim-speed input");
  const reads = [...element.querySelectorAll("[data-sim-read]")];
  const segments = [...element.querySelectorAll('[data-action="sim-mode"]')];
  const guesses = [...element.querySelectorAll("[data-sim-guess]")];
  const state = { mode: 0, time: 0, playing: false, last: 0, guess: null, watched: 0, answered: false };

  const modeId = () => sim.modes[state.mode].id;
  const length = () => scene.length?.(modeId()) ?? Infinity;
  const isOpen = (index) => isSimModeOpen(sim, index, state.guess !== null);

  const paint = () => {
    scene.paint(kit, state.time, modeId()).forEach((value, index) => {
      reads[index].textContent = String(value);
    });
    play.textContent = state.playing ? "Pause" : state.time >= length() ? "Again" : "Play";
  };
  const showLocks = () => {
    segments.forEach((segment, index) => segment.setAttribute("aria-disabled", String(!isOpen(index))));
    play.setAttribute("aria-disabled", String(!isOpen(state.mode)));
    find("[data-sim-lock]").textContent = simLockText(sim, state.guess !== null);
  };
  const stop = () => {
    state.playing = false;
    paint();
  };
  const revealAnswer = () => {
    state.answered = true;
    find("[data-sim-verdict]").textContent = simVerdict(sim.question, state.guess);
    find("[data-sim-answer]").hidden = false;
    find(".sim-ask .sim-note").textContent = "";
    guesses.forEach((guess) => guess.setAttribute("aria-disabled", "true"));
  };
  const watch = (seconds) => {
    if (sim.question === null || state.answered || state.guess === null || (state.mode === 0 && sim.modes.length > 1)) {
      return;
    }
    state.watched += seconds;
    if (state.watched >= sim.question.after) {
      revealAnswer();
    }
  };
  const tick = (now) => {
    if (!state.playing) {
      return;
    }
    const before = state.time;
    state.time = simTimeAfter(before, (now - state.last) / 1000, Number(speed.value), length());
    state.last = now;
    state.playing = state.time < length();
    watch(state.time - before);
    paint();
    if (state.playing) {
      requestAnimationFrame(tick);
    }
  };
  const chooseMode = (index) => {
    if (!isOpen(index) || index === state.mode) {
      return;
    }
    state.mode = index;
    state.time = scene.keepsTime ? Math.min(state.time, length()) : 0;
    segments.forEach((segment, position) => {
      segment.setAttribute("aria-checked", String(position === index));
      segment.tabIndex = position === index ? 0 : -1;
    });
    paint();
  };
  const chooseGuess = (index) => {
    if (state.answered) {
      return;
    }
    const isFirst = state.guess === null;
    state.guess = index;
    guesses.forEach((guess, position) => guess.setAttribute("aria-pressed", String(position === index)));
    find(".sim-ask .sim-note").textContent = "Now press Play on the figure and watch.";
    if (isFirst) {
      state.playing = false;
      chooseMode(Math.min(1, sim.modes.length - 1));
      showLocks();
      paint();
    }
  };

  scene.draw(kit);
  play.addEventListener("click", () => {
    if (!isOpen(state.mode)) {
      return;
    }
    if (state.playing) {
      stop();
      return;
    }
    state.time = state.time >= length() ? 0 : state.time;
    state.playing = true;
    state.last = performance.now();
    paint();
    requestAnimationFrame(tick);
  });
  find("[data-sim-restart]").addEventListener("click", () => {
    state.time = 0;
    stop();
  });
  segments.forEach((segment, index) => {
    segment.addEventListener("click", () => chooseMode(index));
    segment.addEventListener("keydown", (event) => {
      const next = segmentAfterKey(index, event.key, segments.length);
      if (next !== index) {
        event.preventDefault();
        if (isOpen(next)) {
          segments[next].focus();
          chooseMode(next);
        }
      }
    });
  });
  guesses.forEach((guess, index) => guess.addEventListener("click", () => chooseGuess(index)));
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && state.playing) {
      stop();
    }
  }).observe(find(".sim-figure"));
  hydrateSimWords(element);
  showLocks();
  paint();
}

function hydrateSims(root) {
  root.querySelectorAll("[data-sim]").forEach((element) => startSim(root, element));
}
