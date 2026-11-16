const STORAGE_PROBE_KEY = "quiz-storage-probe";

function storageAvailable(storage) {
  try {
    storage.setItem(STORAGE_PROBE_KEY, STORAGE_PROBE_KEY);
    const readBack = storage.getItem(STORAGE_PROBE_KEY) === STORAGE_PROBE_KEY;
    storage.removeItem(STORAGE_PROBE_KEY);
    return readBack;
  } catch {
    return false;
  }
}

function quizStorageKey(documentId) {
  return `quiz-scores:${documentId}`;
}

function quizAnswersKey(documentId) {
  return `quiz-answers:${documentId}`;
}

function flattenQuestions(blocks) {
  return blocks.flatMap((block, blockIndex) =>
    block.questions.map((question, index) => ({ ...question, key: `q${blockIndex + 1}.${index + 1}`, legacyKey: blocks.length === 1 ? String(index) : null })),
  );
}

function totalQuestions(blocks) {
  return blocks.reduce((total, block) => total + block.questions.length, 0);
}

function createAnswers(questions) {
  return questions.map(() => null);
}

function savedPick(picks, question) {
  const current = picks[question.key];
  return current !== undefined || question.legacyKey === null ? current : picks[question.legacyKey];
}

function restoreAnswers(questions, savedPicks) {
  const picks = typeof savedPicks === "object" && savedPicks !== null ? savedPicks : {};
  return questions.map((question) => {
    const picked = savedPick(picks, question);
    return question.options.some((option) => option.key === picked) ? picked : null;
  });
}

function savedPicks(questions, answers) {
  return Object.fromEntries(answers.flatMap((picked, index) => (picked === null ? [] : [[questions[index].key, picked]])));
}

function finishedAttempt(questions, before, after) {
  return !quizProgress(questions, before).done && quizProgress(questions, after).done;
}

function answerQuestion(questions, answers, index, option) {
  const question = questions[index];
  if (!question || answers[index] !== null || !question.options.some((candidate) => candidate.key === option)) {
    return answers;
  }
  return answers.map((picked, at) => (at === index ? option : picked));
}

function optionState(question, picked, option) {
  if (picked === null) {
    return "idle";
  }
  if (option === question.answer) {
    return "correct";
  }
  return option === picked ? "wrong" : "idle";
}

function quizProgress(questions, answers) {
  const answered = answers.filter((picked) => picked !== null).length;
  const correct = questions.filter((question, index) => answers[index] === question.answer).length;
  return { answered, correct, total: questions.length, done: answered === questions.length };
}

function isScore(value) {
  return typeof value === "object" && value !== null && typeof value.date === "string" && Number.isInteger(value.correct) && Number.isInteger(value.total);
}

function parseScores(raw) {
  try {
    const scores = JSON.parse(raw);
    return Array.isArray(scores) ? scores.filter(isScore) : [];
  } catch {
    return [];
  }
}

function readScores(storage, documentId) {
  try {
    return parseScores(storage.getItem(quizStorageKey(documentId)));
  } catch {
    return [];
  }
}

function writeScores(storage, documentId, scores) {
  try {
    storage.setItem(quizStorageKey(documentId), JSON.stringify(scores));
    return true;
  } catch {
    return false;
  }
}

function readAnswers(storage, documentId, questions) {
  try {
    return restoreAnswers(questions, JSON.parse(storage.getItem(quizAnswersKey(documentId))));
  } catch {
    return createAnswers(questions);
  }
}

function writeAnswers(storage, documentId, questions, answers) {
  try {
    storage.setItem(quizAnswersKey(documentId), JSON.stringify(savedPicks(questions, answers)));
    return true;
  } catch {
    return false;
  }
}

function saveScore(storage, documentId, scores, progress, date) {
  const saved = [...scores, { date, correct: progress.correct, total: progress.total }];
  writeScores(storage, documentId, saved);
  return saved;
}

function recordPick(storage, documentId, questions, attempt, index, option, date) {
  const answers = answerQuestion(questions, attempt.answers, index, option);
  if (answers === attempt.answers) {
    return attempt;
  }
  writeAnswers(storage, documentId, questions, answers);
  const progress = quizProgress(questions, answers);
  const scores = finishedAttempt(questions, attempt.answers, answers) ? saveScore(storage, documentId, attempt.scores, progress, date) : attempt.scores;
  return { answers, scores };
}

function retakeQuiz(storage, documentId, questions, attempt) {
  const answers = createAnswers(questions);
  writeAnswers(storage, documentId, questions, answers);
  return { answers, scores: attempt.scores };
}

function scoresBeforeAttempt(scores, progress) {
  return progress.done ? scores.slice(0, -1) : scores;
}

function lastScoreText(scores) {
  const last = scores.at(-1);
  return last ? ` Last time (${last.date}): ${last.correct} of ${last.total}.` : "";
}

function scoreLine(progress, earlierScores) {
  const earlier = lastScoreText(earlierScores);
  return progress.done
    ? `You got ${progress.correct} of ${progress.total}.${earlier} Retake it in a few days to check it has stuck.`
    : `${progress.answered} of ${progress.total} answered.${earlier}`;
}

const BLOCK_TAG = /<\/?(p|div|pre|br|li|ul|ol|h\d)\b[^>]*>/g;

function plainText(html) {
  return html
    .replace(BLOCK_TAG, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function answerMark(question, picked) {
  if (picked === null) {
    return "– not answered";
  }
  return picked === question.answer ? "✓ right" : "✗ wrong";
}

function formatQuizResult(page, questions, answers, date) {
  const progress = quizProgress(questions, answers);
  const lines = questions.map((question, index) => `${index + 1}. ${answerMark(question, answers[index])}: ${plainText(question.prompt)}`);
  return [`${page.title} (${page.id})`, `Score: ${progress.correct}/${progress.total} · ${date}`, ...lines].join("\n");
}

function renderStorageWarning() {
  return `<div class="cells quiz-storage" data-storage-warning hidden><section class="cell"><div class="body"><div class="callout warn"><span class="tag">Warning</span>` +
    `<div class="callout-body"><p>This browser blocks saving here, so your answers and scores are lost when you reload or leave the page. ` +
    `To keep them, copy the page path and paste it into the address bar of your usual browser.</p>` +
    `<p class="quiz-actions"><button type="button" class="btn" data-copy-page>Copy page path</button><code class="quiz-page-path" data-page-path></code></p></div></div></div></section></div>`;
}

function renderQuestion(question, index, picked) {
  const buttons = question.options
    .map((option) => `<button data-option="${option.key}" class="${optionState(question, picked, option.key)}"${picked === null ? "" : " disabled"}>${option.html}</button>`)
    .join("");
  return `<div class="prompt"><span class="qn">Question ${index + 1}</span>${question.prompt}</div>` +
    `<div class="options">${buttons}</div><div class="feedback">${question.feedback}</div>`;
}

function renderQuiz(block) {
  const warning = block.offset === 0 ? renderStorageWarning() : "";
  const title = block.title ? `<div class="cells"><section class="cell"><header><h3>${escapeText(block.title)}</h3></header></section></div>` : "";
  const questions = block.questions
    .map((question, index) => `<section class="cell question" data-index="${block.offset + index}">${renderQuestion(question, block.offset + index, null)}</section>`)
    .join("");
  const footer = block.last
    ? `<div class="cells quiz-end"><div class="cell"><footer><p class="quiz-score"></p><span class="quiz-actions"><button type="button" class="btn" data-copy-result hidden>Copy result</button><button type="button" class="btn" data-retake hidden>Retake</button></span></footer><textarea class="quiz-result" readonly hidden aria-label="Quiz result"></textarea></div></div>`
    : "";
  return `${warning}${title}<div class="cells quiz-grid" data-quiz>${questions}</div>${footer}`;
}

function copyThroughSelection(text) {
  const buffer = document.body.appendChild(document.createElement("textarea"));
  buffer.className = "quiz-copy-buffer";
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

function flashLabel(button, text) {
  const label = button.textContent;
  button.textContent = text;
  setTimeout(() => {
    button.textContent = label;
  }, COPIED_MS);
}

function selectContents(element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  getSelection().removeAllRanges();
  getSelection().addRange(range);
}

function hydrateStorageWarning(root, storage, pageUrl) {
  const warning = root.querySelector("[data-storage-warning]");
  const path = warning.querySelector("[data-page-path]");
  path.textContent = pageUrl;
  const button = warning.querySelector("[data-copy-page]");
  button.addEventListener("click", async () => {
    const copied = await copyText(pageUrl);
    if (!copied) {
      selectContents(path);
    }
    flashLabel(button, copied ? "Copied" : "Selected, press ⌘C");
  });
  warning.hidden = storageAvailable(storage);
}

function hydrateQuiz(root, blocks, page, storage, today) {
  const documentId = page.id;
  const containers = root.querySelectorAll("[data-quiz]");
  const scoreElement = root.querySelector(".quiz-score");
  const retakeButton = root.querySelector("[data-retake]");
  const copyButton = root.querySelector("[data-copy-result]");
  const resultField = root.querySelector(".quiz-result");
  const questions = flattenQuestions(blocks);
  let attempt = { answers: readAnswers(storage, documentId, questions), scores: readScores(storage, documentId) };

  const paint = () => {
    const progress = quizProgress(questions, attempt.answers);
    root.querySelectorAll(".question").forEach((element) => {
      const index = Number(element.dataset.index);
      element.classList.toggle("answered", attempt.answers[index] !== null);
      element.innerHTML = renderQuestion(questions[index], index, attempt.answers[index]);
    });
    scoreElement.textContent = scoreLine(progress, scoresBeforeAttempt(attempt.scores, progress));
    retakeButton.hidden = progress.answered === 0;
    copyButton.hidden = !progress.done;
    resultField.hidden ||= !progress.done;
  };

  containers.forEach((container) => {
    container.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-option]");
      if (!button) {
        return;
      }
      const index = Number(button.closest(".question").dataset.index);
      attempt = recordPick(storage, documentId, questions, attempt, index, button.dataset.option, today);
      paint();
    });
  });
  retakeButton.addEventListener("click", () => {
    attempt = retakeQuiz(storage, documentId, questions, attempt);
    paint();
  });
  copyButton.addEventListener("click", async () => {
    const result = formatQuizResult(page, questions, attempt.answers, today);
    const copied = await copyText(result);
    resultField.value = result;
    resultField.hidden = copied;
    if (!copied) {
      resultField.select();
    }
    flashLabel(copyButton, copied ? "Copied" : "Selected, press ⌘C");
  });
  hydrateStorageWarning(root, storage, page.url);
  paint();
}
