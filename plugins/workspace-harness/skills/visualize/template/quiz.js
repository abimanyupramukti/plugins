function quizStorageKey(documentId) {
  return `quiz-scores:${documentId}`;
}

function createAnswers(questions) {
  return questions.map(() => null);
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

function saveScore(storage, documentId, scores, progress, date) {
  const saved = [...scores, { date, correct: progress.correct, total: progress.total }];
  writeScores(storage, documentId, saved);
  return saved;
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

function renderQuestion(question, index, picked) {
  const buttons = question.options
    .map((option) => `<button data-option="${option.key}" class="${optionState(question, picked, option.key)}"${picked === null ? "" : " disabled"}>${option.html}</button>`)
    .join("");
  return `<p class="prompt"><span class="qn">Question ${index + 1}</span>${question.prompt}</p>` +
    `<div class="options">${buttons}</div><p class="feedback">${question.feedback}</p>`;
}

function renderQuiz(block) {
  const questions = block.questions
    .map((question, index) => `<section class="cell question" data-index="${index}">${renderQuestion(question, index, null)}</section>`)
    .join("");
  return `<div class="cells quiz-grid" data-quiz>${questions}</div>` +
    `<div class="cells"><div class="cell"><footer><p class="quiz-score"></p></footer></div></div>`;
}

function hydrateQuiz(root, block, documentId, storage, today) {
  const container = root.querySelector("[data-quiz]");
  const scoreElement = root.querySelector(".quiz-score");
  const earlierScores = readScores(storage, documentId);
  let answers = createAnswers(block.questions);

  const paint = () => {
    const progress = quizProgress(block.questions, answers);
    container.querySelectorAll(".question").forEach((element) => {
      const index = Number(element.dataset.index);
      element.classList.toggle("answered", answers[index] !== null);
      element.innerHTML = renderQuestion(block.questions[index], index, answers[index]);
    });
    scoreElement.textContent = scoreLine(progress, earlierScores);
    return progress;
  };

  container.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-option]");
    if (!button) {
      return;
    }
    const index = Number(button.closest(".question").dataset.index);
    const next = answerQuestion(block.questions, answers, index, button.dataset.option);
    if (next === answers) {
      return;
    }
    answers = next;
    const progress = paint();
    if (progress.done) {
      saveScore(storage, documentId, earlierScores, progress, today);
    }
  });
  paint();
}
