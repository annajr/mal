const timesTableSelect = document.getElementById("times-table");
const taskElement = document.getElementById("task");
const taskBeforeElement = document.getElementById("task-before");
const taskAfterElement = document.getElementById("task-after");
const feedbackElement = document.getElementById("feedback");
const startPanel = document.getElementById("start-panel");
const roundPanel = document.getElementById("round-panel");
const progressElement = document.getElementById("progress");
const timerElement = document.getElementById("timer");
const mistakesElement = document.getElementById("mistakes");
const modeSelect = document.getElementById("mode-select");
const answerForm = document.getElementById("answer-form");
const answerInput = document.getElementById("answer");
const nextTaskButton = document.getElementById("next-task");
const startRoundButton = document.getElementById("start-round");
const successScreen = document.getElementById("success-screen");
const successSummary = document.getElementById("success-summary");
const roundReportElement = document.getElementById("round-report");
const restartChallengeButton = document.getElementById("restart-challenge");
const leaderboardTitle = document.getElementById("leaderboard-title");
const leaderboardList = document.getElementById("leaderboard-list");
const catElement = document.querySelector(".cat");

const factors = Array.from({ length: 10 }, (_, index) => index + 1);
const leaderboardStorageKey = "einmaleins-bestzeiten";
const historyStorageKey = "einmaleins-aufgabenhistorie";
const catVariants = ["variant-sunny", "variant-mint", "variant-lavender", "variant-tiger"];
let currentTask = null;
let currentRoundTasks = [];
let roundTotal = 0;
let roundStartedAt = null;
let roundTimerId = null;
let roundMistakes = 0;
let currentTaskStartedAt = null;
let roundResults = [];
let roundActive = false;

function shuffle(list) {
  const clone = [...list];

  for (let index = clone.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [clone[index], clone[swapIndex]] = [clone[swapIndex], clone[index]];
  }

  return clone;
}

function buildTasks(baseNumber, mode) {
  const randomizedFactors = shuffle(factors);

  if (mode === "divide") {
    return randomizedFactors.map((factor) => ({
      prompt: `${baseNumber * factor} : ${baseNumber} = _`,
      answer: factor,
    }));
  }

  if (mode === "missing") {
    return randomizedFactors.map((factor) => ({
      prompt: `${baseNumber} · _ = ${baseNumber * factor}`,
      answer: factor,
    }));
  }

  return randomizedFactors.map((factor) => ({
    prompt: `${baseNumber} · ${factor} = _`,
    answer: baseNumber * factor,
  }));
}

function buildChallengeTasks(baseNumber) {
  const missingTasks = factors.map((factor) => ({
    prompt: `${baseNumber} · _ = ${baseNumber * factor}`,
    answer: factor,
  }));

  return shuffle([
    ...buildTasks(baseNumber, "multiply"),
    ...buildTasks(baseNumber, "divide"),
    ...missingTasks,
  ]);
}

function getSelectedMode() {
  return modeSelect.value;
}

function formatDuration(durationInMs) {
  const totalSeconds = Math.floor(durationInMs / 1000);
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function getModeLabel(mode) {
  if (mode === "multiply") {
    return "Normal";
  }

  if (mode === "divide") {
    return "Geteilt";
  }

  if (mode === "missing") {
    return "Platzhalter";
  }

  if (mode === "dynamic") {
    return "Dynamisch";
  }

  return "Challenge";
}

function getLeaderboardKey(baseNumber, mode) {
  return `${baseNumber}-${mode}`;
}

function getLeaderboard() {
  try {
    const storedLeaderboard = window.localStorage.getItem(leaderboardStorageKey);
    return storedLeaderboard ? JSON.parse(storedLeaderboard) : {};
  } catch {
    return {};
  }
}

function getTaskHistory() {
  try {
    const storedHistory = window.localStorage.getItem(historyStorageKey);
    return storedHistory ? JSON.parse(storedHistory) : {};
  } catch {
    return {};
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatTaskPrompt(prompt) {
  return prompt.replace("_", "___");
}

function cloneTask(task) {
  return {
    prompt: task.prompt,
    answer: task.answer,
  };
}

function saveLeaderboard(leaderboard) {
  window.localStorage.setItem(leaderboardStorageKey, JSON.stringify(leaderboard));
}

function saveTaskHistory(history) {
  window.localStorage.setItem(historyStorageKey, JSON.stringify(history));
}

function buildDynamicTasks(baseNumber) {
  const history = getTaskHistory();
  const historyEntries = (history[String(baseNumber)] || []).filter((entry) => entry.mode !== "dynamic");
  const wrongEntries = shuffle(historyEntries.filter((entry) => entry.mistakes > 0));
  const slowEntries = [...historyEntries]
    .sort((left, right) => right.durationMs - left.durationMs)
    .slice(0, 20);
  const prioritizedEntries = [
    ...wrongEntries.map(cloneTask),
    ...slowEntries.map(cloneTask),
  ];
  const dynamicTasks = [];

  while (dynamicTasks.length < 30 && prioritizedEntries.length > 0) {
    dynamicTasks.push(prioritizedEntries.shift());
  }

  const fillerTasks = buildChallengeTasks(baseNumber);
  let fillerIndex = 0;

  while (dynamicTasks.length < 30) {
    dynamicTasks.push(cloneTask(fillerTasks[fillerIndex % fillerTasks.length]));
    fillerIndex += 1;
  }

  return shuffle(dynamicTasks);
}

function renderLeaderboard() {
  const leaderboard = getLeaderboard();
  const baseNumber = Number(timesTableSelect.value);
  const mode = getSelectedMode();
  const modeLabel = getModeLabel(mode);
  leaderboardTitle.textContent = `Bestenliste: ${baseNumber}er-Reihe · ${modeLabel}`;
  const entries = leaderboard[getLeaderboardKey(baseNumber, mode)] || [];

  leaderboardList.innerHTML = "";

  if (entries.length === 0) {
    const emptyEntry = document.createElement("li");
    emptyEntry.textContent = `Noch keine ${modeLabel}-Runde für die ${baseNumber}er-Reihe gespeichert.`;
    leaderboardList.append(emptyEntry);
    return;
  }

  entries.forEach((entry, index) => {
    const listItem = document.createElement("li");
    listItem.textContent = `${index + 1}. ${entry.timeLabel} - ${entry.mistakes} Fehler`;
    leaderboardList.append(listItem);
  });
}

function saveChallengeResult(baseNumber, durationInMs, mistakes) {
  const mode = getSelectedMode();
  const leaderboard = getLeaderboard();
  const key = getLeaderboardKey(baseNumber, mode);
  const entries = leaderboard[key] || [];

  entries.push({
    timeMs: durationInMs,
    timeLabel: formatDuration(durationInMs),
    mistakes,
  });

  entries.sort((left, right) => {
    if (left.timeMs !== right.timeMs) {
      return left.timeMs - right.timeMs;
    }

    return left.mistakes - right.mistakes;
  });

  leaderboard[key] = entries.slice(0, 5);
  saveLeaderboard(leaderboard);
}

function stopRoundTimer() {
  if (roundTimerId) {
    window.clearInterval(roundTimerId);
    roundTimerId = null;
  }
}

function updateStatus() {
  if (!roundActive || !currentTask || roundTotal === 0) {
    progressElement.textContent = "Bereit";
    timerElement.textContent = "Zeit: 00:00";
    mistakesElement.textContent = "Fehler: 0";
    return;
  }

  const modeLabel = getModeLabel(getSelectedMode());
  const solvedTasks = roundTotal - currentRoundTasks.length;
  progressElement.textContent = `${modeLabel}: ${solvedTasks + 1} / ${roundTotal}`;
  mistakesElement.textContent = `Fehler: ${roundMistakes}`;
}

function hideSuccessScreen() {
  successScreen.classList.add("hidden");
  roundReportElement.innerHTML = "";
}

function showSuccessScreen(message) {
  catElement.className = `cat ${catVariants[Math.floor(Math.random() * catVariants.length)]}`;
  successSummary.textContent = message;
  successScreen.classList.remove("hidden");
}

function createTaskRecord(task) {
  return {
    prompt: task.prompt,
    answer: task.answer,
    mistakes: 0,
    mistakeAnswers: [],
    durationMs: 0,
  };
}

function renderRoundReport() {
  if (roundResults.length === 0) {
    roundReportElement.innerHTML = "";
    return;
  }

  const wrongTasks = roundResults.filter((task) => task.mistakes > 0);
  const sortedByTime = [...roundResults].sort((left, right) => left.durationMs - right.durationMs);
  const fastestTasks = sortedByTime.slice(0, 3);
  const slowestTasks = [...sortedByTime].reverse().slice(0, 3);

  const wrongTasksHtml = wrongTasks.length
    ? `<ul>${wrongTasks
        .map(
          (task) =>
            `<li>${escapeHtml(formatTaskPrompt(task.prompt))} → richtig: ${escapeHtml(task.answer)}, Fehler: ${task.mistakes}</li>`
        )
        .join("")}</ul>`
    : "<p>Keine falschen Aufgaben in dieser Runde. Stark!</p>";

  const fastestHtml = `<ul>${fastestTasks
    .map(
      (task) =>
        `<li>${escapeHtml(formatTaskPrompt(task.prompt))} → ${formatDuration(task.durationMs)}</li>`
    )
    .join("")}</ul>`;

  const slowestHtml = `<ul>${slowestTasks
    .map(
      (task) =>
        `<li>${escapeHtml(formatTaskPrompt(task.prompt))} → ${formatDuration(task.durationMs)}</li>`
    )
    .join("")}</ul>`;

  roundReportElement.innerHTML = `
    <h3>Report</h3>
    <p>Falsche Aufgaben</p>
    ${wrongTasksHtml}
    <p>Schnellste Aufgaben</p>
    ${fastestHtml}
    <p>Langsamste Aufgaben</p>
    ${slowestHtml}
  `;
}

function renderPrompt(prompt) {
  const [beforePlaceholder, afterPlaceholder] = prompt.split("_");
  taskBeforeElement.textContent = beforePlaceholder ? beforePlaceholder.trimEnd() : "";
  taskAfterElement.textContent = afterPlaceholder ? afterPlaceholder.trimStart() : "";
}

function showStartState() {
  roundActive = false;
  currentTask = null;
  currentRoundTasks = [];
  roundTotal = 0;
  roundStartedAt = null;
  roundMistakes = 0;
  currentTaskStartedAt = null;
  roundResults = [];
  stopRoundTimer();
  hideSuccessScreen();
  startPanel.classList.remove("hidden");
  roundPanel.classList.add("hidden");
  feedbackElement.textContent = "";
  feedbackElement.className = "feedback";
  taskBeforeElement.textContent = "";
  taskAfterElement.textContent = "";
  answerInput.value = "";
  updateStatus();
}

function startRound(baseNumber, mode) {
  if (mode === "challenge") {
    currentRoundTasks = buildChallengeTasks(baseNumber);
  } else if (mode === "dynamic") {
    currentRoundTasks = buildDynamicTasks(baseNumber);
  } else {
    currentRoundTasks = buildTasks(baseNumber, mode);
  }

  roundTotal = currentRoundTasks.length;
  roundStartedAt = Date.now();
  roundMistakes = 0;
  roundResults = currentRoundTasks.map(createTaskRecord);
  roundActive = true;
  stopRoundTimer();
  hideSuccessScreen();
  startPanel.classList.add("hidden");
  roundPanel.classList.remove("hidden");
  timerElement.textContent = "Zeit: 00:00";
  roundTimerId = window.setInterval(() => {
    timerElement.textContent = `Zeit: ${formatDuration(Date.now() - roundStartedAt)}`;
  }, 250);
}

function beginRound() {
  const baseNumber = Number(timesTableSelect.value);
  const mode = getSelectedMode();
  renderLeaderboard();
  startRound(baseNumber, mode);
  currentTask = currentRoundTasks[0];
  updateStatus();

  renderPrompt(currentTask.prompt);
  currentTaskStartedAt = Date.now();
  feedbackElement.textContent = "";
  feedbackElement.className = "feedback";
  answerInput.value = "";
  answerInput.focus();
}

function populateTimesTables() {
  factors.forEach((factor) => {
    const option = document.createElement("option");
    option.value = String(factor);
    option.textContent = `${factor}er-Reihe`;
    timesTableSelect.append(option);
  });

  timesTableSelect.value = "4";
}

function persistRoundResults(baseNumber, mode) {
  const history = getTaskHistory();
  const rowKey = String(baseNumber);
  const previousEntries = history[rowKey] || [];
  const nextEntries = [
    ...previousEntries,
    ...roundResults.map((result) => ({
      prompt: result.prompt,
      answer: result.answer,
      mistakes: result.mistakes,
      durationMs: result.durationMs,
      mode,
      playedAt: Date.now(),
    })),
  ];

  history[rowKey] = nextEntries.slice(-400);
  saveTaskHistory(history);
}

answerForm.addEventListener("submit", (event) => {
  event.preventDefault();

  if (!currentTask) {
    return;
  }

  const userAnswer = Number(answerInput.value);
  const currentResult = roundResults.find((task) => task.prompt === currentTask.prompt && task.durationMs === 0);

  if (userAnswer === currentTask.answer) {
    const mode = getSelectedMode();
    if (currentResult) {
      currentResult.durationMs = Date.now() - currentTaskStartedAt;
    }
    currentRoundTasks.shift();

    if (currentRoundTasks.length === 0) {
      const durationInMs = Date.now() - roundStartedAt;
      const finalTime = formatDuration(durationInMs);
      const baseNumber = Number(timesTableSelect.value);
      const modeLabel = getModeLabel(mode);
      stopRoundTimer();
      persistRoundResults(baseNumber, mode);
      saveChallengeResult(baseNumber, durationInMs, roundMistakes);
      renderLeaderboard();
      feedbackElement.textContent = `Geschafft! Deine Zeit: ${finalTime}.`;
      feedbackElement.className = "feedback success";
      progressElement.textContent = `${modeLabel} beendet: ${roundTotal} / ${roundTotal}`;
      timerElement.textContent = `Zeit: ${finalTime}`;
      mistakesElement.textContent = `Fehler: ${roundMistakes}`;
      taskBeforeElement.textContent = "Alle Aufgaben gelöst!";
      taskAfterElement.textContent = "";
      renderRoundReport();
      showSuccessScreen(
        `Du hast die ${baseNumber}er-Reihe im Modus ${modeLabel} in ${finalTime} geschafft und dabei ${roundMistakes} Fehler gemacht.`
      );
      answerInput.value = "";
      answerInput.focus();
      currentTask = null;
      return;
    }

    currentTask = currentRoundTasks[0];
    renderPrompt(currentTask.prompt);
    currentTaskStartedAt = Date.now();
    feedbackElement.textContent = "Richtig! Weiter geht's.";
    feedbackElement.className = "feedback success";
    answerInput.value = "";
    updateStatus();
    answerInput.focus();
    return;
  }

  roundMistakes += 1;
  if (currentResult) {
    currentResult.mistakes += 1;
    currentResult.mistakeAnswers.push(userAnswer);
  }
  updateStatus();

  feedbackElement.textContent = `Fast. Die richtige Antwort ist ${currentTask.answer}.`;
  feedbackElement.className = "feedback error";
});

timesTableSelect.addEventListener("change", showStartState);
nextTaskButton.addEventListener("click", showStartState);
modeSelect.addEventListener("change", showStartState);
restartChallengeButton.addEventListener("click", showStartState);
startRoundButton.addEventListener("click", beginRound);

populateTimesTables();
renderLeaderboard();
showStartState();
