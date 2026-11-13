function quizStorageKey(documentId) {
  return `quiz-scores:${documentId}`;
}

function quizAnswersKey(documentId) {
  return `quiz-answers:${documentId}`;
}

function createAnswers(questions) {
  return questions.map(() => null);
}

function restoreAnswers(questions, savedPicks) {
  const picks = typeof savedPicks === "object" && savedPicks !== null ? savedPicks : {};
  return questions.map((question, index) => {
    const picked = picks[index];
    return question.options.some((option) => option.key === picked) ? picked : null;
  });
}

function savedPicks(answers) {
  return Object.fromEntries(answers.flatMap((picked, index) => (picked === null ? [] : [[index, picked]])));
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

function writeAnswers(storage, documentId, answers) {
  try {
    storage.setItem(quizAnswersKey(documentId), JSON.stringify(savedPicks(answers)));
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
  writeAnswers(storage, documentId, answers);
  const progress = quizProgress(questions, answers);
  const scores = finishedAttempt(questions, attempt.answers, answers) ? saveScore(storage, documentId, attempt.scores, progress, date) : attempt.scores;
  return { answers, scores };
}

function retakeQuiz(storage, documentId, questions, attempt) {
  const answers = createAnswers(questions);
  writeAnswers(storage, documentId, answers);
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
    `<div class="cells"><div class="cell"><footer><p class="quiz-score"></p><button type="button" class="btn" data-retake hidden>Retake</button></footer></div></div>`;
}

function hydrateQuiz(root, block, documentId, storage, today) {
  const container = root.querySelector("[data-quiz]");
  const scoreElement = root.querySelector(".quiz-score");
  const retakeButton = root.querySelector("[data-retake]");
  const questions = block.questions;
  let attempt = { answers: readAnswers(storage, documentId, questions), scores: readScores(storage, documentId) };

  const paint = () => {
    const progress = quizProgress(questions, attempt.answers);
    container.querySelectorAll(".question").forEach((element) => {
      const index = Number(element.dataset.index);
      element.classList.toggle("answered", attempt.answers[index] !== null);
      element.innerHTML = renderQuestion(questions[index], index, attempt.answers[index]);
    });
    scoreElement.textContent = scoreLine(progress, scoresBeforeAttempt(attempt.scores, progress));
    retakeButton.hidden = progress.answered === 0;
  };

  container.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-option]");
    if (!button) {
      return;
    }
    const index = Number(button.closest(".question").dataset.index);
    attempt = recordPick(storage, documentId, questions, attempt, index, button.dataset.option, today);
    paint();
  });
  retakeButton.addEventListener("click", () => {
    attempt = retakeQuiz(storage, documentId, questions, attempt);
    paint();
  });
  paint();
}
