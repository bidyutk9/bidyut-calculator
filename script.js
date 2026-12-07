
/* ==========================================
   BIDYUT CALCULATOR
   Individual number serials + backward review
   ========================================== */

const $ = (id) => document.getElementById(id);

const display = $("mainDisplay");
const expressionDisplay = $("expressionDisplay");
const displayMessage = $("displayMessage");
const memoryIndicator = $("memoryIndicator");
const serialDisplay = $("serialNumber");

const MAX_STEPS = 1000;

let entry = "0";
let entryReady = true;
let operands = [];
let operators = [];
let justEvaluated = false;

let memory = Number(localStorage.getItem("bidyutMemory") || 0);
let taxRate = Number(localStorage.getItem("bidyutTaxRate") || 0);

let reviewRecords = JSON.parse(
  localStorage.getItem("bidyutReviewRecords") || "[]"
);

let history = JSON.parse(
  localStorage.getItem("bidyutHistory") || "[]"
);

let reviewIndex = 0;
let currentReview = null;
let lastOperator = null;
let lastOperand = null;
let autoReviewTimer = null;

let calculatorSound =
  (localStorage.getItem("bidyutSound") ?? "on") === "on";

let audioContext = null;


/* ---------- DISPLAY ---------- */

function formatNumber(value) {
  if (!Number.isFinite(Number(value))) return "Error";

  let number = Number(value);

  if (Object.is(number, -0)) number = 0;

  return Number(number.toPrecision(12)).toString();
}

function updateSerialNumber(number) {
  if (!serialDisplay) return;

  const safeNumber = Math.max(1, Number(number) || 1);

  serialDisplay.textContent = String(safeNumber).padStart(4, "0");
}

function updateDisplay() {
  if (display) {
    display.textContent = formatNumber(entry);
  }

  if (expressionDisplay) {
    expressionDisplay.textContent = "";
  }

  if (memoryIndicator) {
    memoryIndicator.textContent = memory !== 0 ? "M" : "";
  }

  if ($("displayMode")) {
    $("displayMode").textContent = "1000";
  }
}

function showMessage(message = "") {
  if (displayMessage) {
    displayMessage.textContent = message;
  }
}

function setEntry(value) {
  entry = String(value);
  entryReady = true;
  updateDisplay();
}


/* ---------- NUMBER INPUT ---------- */

function inputDigit(digit) {

  if (justEvaluated) {
    operands = [];
    operators = [];
    justEvaluated = false;
    entry = "0";

    updateSerialNumber(1);
  }

  if (!entryReady) {
    entry = digit === "." ? "0." : digit;
    entryReady = true;

  } else if (digit === ".") {

    if (!entry.includes(".")) {
      entry += ".";
    }

  } else {

    entry = entry === "0" ? digit : entry + digit;
  }

  if (entry.length > 15) {
    entry = entry.slice(0, 15);
  }

  updateSerialNumber(operands.length + 1);

  showMessage();
  updateDisplay();
}

function clearEntry() {
  entry = "0";
  entryReady = true;

  updateSerialNumber(operands.length + 1);

  showMessage();
  updateDisplay();
}

function allClear() {
  entry = "0";
  entryReady = true;

  operands = [];
  operators = [];

  justEvaluated = false;
  lastOperator = null;
  lastOperand = null;

  currentReview = null;
  reviewIndex = 0;

  if (autoReviewTimer) {
    clearInterval(autoReviewTimer);
    autoReviewTimer = null;
  }

  updateSerialNumber(1);

  showMessage();
  updateDisplay();
}

function backspace() {
  if (!entryReady || justEvaluated) return;

  entry = entry.length > 1
    ? entry.slice(0, -1)
    : "0";

  if (entry === "-") {
    entry = "0";
  }

  updateSerialNumber(operands.length + 1);
  updateDisplay();
}

function changeSign() {
  if (Number(entry) !== 0) {
    entry = String(-Number(entry));
  }

  updateDisplay();
}


/* ---------- BASIC OPERATIONS ---------- */

function calculate(a, operator, b) {

  switch (operator) {

    case "add":
      return a + b;

    case "subtract":
      return a - b;

    case "multiply":
      return a * b;

    case "divide":

      if (b === 0) {
        throw new Error("Cannot divide by zero");
      }

      return a / b;

    default:
      return b;
  }
}

function chooseOperator(operator) {

  try {

    if (justEvaluated) {

      operands = [Number(entry)];
      operators = [operator];

      justEvaluated = false;
      entryReady = false;

      updateSerialNumber(2);
      showMessage();

      return;
    }

    if (!entryReady && operators.length) {

      operators[operators.length - 1] = operator;
      return;
    }

    if (operands.length >= MAX_STEPS) {
      showMessage("1000 NUMBER LIMIT");
      return;
    }

    operands.push(Number(entry));
    operators.push(operator);

    entryReady = false;

    updateSerialNumber(operands.length + 1);

    showMessage();

  } catch (error) {

    showMessage(error.message);
  }
}

function evaluateSequence(values, ops) {

  if (!values.length) return 0;

  let result = values[0];

  for (let i = 0; i < ops.length; i++) {

    result = calculate(
      result,
      ops[i],
      values[i + 1]
    );
  }

  return result;
}

function pressEquals() {

  try {

    if (justEvaluated && lastOperator !== null) {

      const previous = Number(entry);

      const result = calculate(
        previous,
        lastOperator,
        lastOperand
      );

      if (!Number.isFinite(result)) {
        throw new Error("Math error");
      }

      saveCalculation({
        operands: [previous, lastOperand],
        operators: [lastOperator],
        result,
        date: new Date().toISOString()
      });

      setEntry(result);
      updateSerialNumber(2);

      return;
    }

    if (!operators.length) return;

    if (entryReady) {

      if (operands.length >= MAX_STEPS) {
        showMessage("1000 NUMBER LIMIT");
        return;
      }

      operands.push(Number(entry));

    } else {

      operands.push(operands[operands.length - 1]);
    }

    const result = evaluateSequence(
      operands,
      operators
    );

    if (!Number.isFinite(result)) {
      throw new Error("Math error");
    }

    const record = {
      operands: [...operands],
      operators: [...operators],
      result,
      date: new Date().toISOString()
    };

    lastOperator = operators[operators.length - 1];
    lastOperand = operands[operands.length - 1];

    saveCalculation(record);

    setEntry(result);

    updateSerialNumber(record.operands.length);

    operands = [];
    operators = [];

    justEvaluated = true;

  } catch (error) {

    entry = "0";

    updateDisplay();
    showMessage(error.message);

    operands = [];
    operators = [];
  }
}


/* ---------- PERCENTAGE ---------- */

function percentage() {

  const current = Number(entry);

  if (operators.length && operands.length) {

    const base = operands[operands.length - 1];
    const op = operators[operators.length - 1];

    if (op === "add" || op === "subtract") {

      entry = String(base * current / 100);

    } else {

      entry = String(current / 100);
    }

  } else {

    entry = String(current / 100);
  }

  entryReady = true;

  updateDisplay();
}


/* ---------- SQUARE ROOT ---------- */

function squareRoot() {

  const value = Number(entry);

  if (value < 0) {

    showMessage("Math error");
    return;
  }

  setEntry(Math.sqrt(value));
}


/* ---------- TAX AND MARKUP ---------- */

function setTaxRate() {

  const rate = prompt(
    "Enter TAX RATE (%):",
    String(taxRate)
  );

  if (rate === null) return;

  const value = Number(rate);

  if (!Number.isFinite(value) || value < 0) {

    showMessage("Invalid tax rate");
    return;
  }

  taxRate = value;

  localStorage.setItem(
    "bidyutTaxRate",
    String(taxRate)
  );

  showMessage("TAX RATE SET");
}

function applyTax(addTax) {

  const base = Number(entry);

  const result = addTax
    ? base * (1 + taxRate / 100)
    : base / (1 + taxRate / 100);

  saveSpecialCalculation(base, result);

  setEntry(result);

  showMessage(
    addTax ? "TAX INCLUDED" : "TAX EXCLUDED"
  );
}

function applyMarkup() {

  const base = Number(entry);

  const rate = prompt(
    "Enter markup percentage (%):",
    "20"
  );

  if (rate === null) return;

  const percentageValue = Number(rate);

  if (
    !Number.isFinite(percentageValue) ||
    percentageValue < 0 ||
    percentageValue >= 100
  ) {

    showMessage("Invalid markup rate");
    return;
  }

  const result = base / (1 - percentageValue / 100);

  saveSpecialCalculation(base, result);

  setEntry(result);

  showMessage("MARKUP CALCULATED");
}


/* ---------- MEMORY ---------- */

function saveMemory() {

  localStorage.setItem(
    "bidyutMemory",
    String(memory)
  );

  updateDisplay();
}

function memoryRecall() {

  setEntry(memory);

  updateSerialNumber(operands.length + 1);
}

function memoryAdd() {

  memory += Number(entry);

  saveMemory();

  showMessage("M+");
}

function memorySubtract() {

  memory -= Number(entry);

  saveMemory();

  showMessage("M-");
}

function memoryClear() {

  memory = 0;

  saveMemory();

  showMessage("MEMORY CLEARED");
}


/* ---------- CALCULATION RECORDS ---------- */

/*
  Each serial belongs to one entered number.

  Example:
  9 + 6 + 5 + 3

  0001 = 9
  0002 = 6
  0003 = 5
  0004 = 3

  The final answer is NOT an extra numbered entry.
*/

function normalizeRecord(record) {

  const normalized = { ...record };

  if (
    Array.isArray(normalized.operands) &&
    normalized.operands.length
  ) {

    normalized.operands =
      normalized.operands.slice(0, MAX_STEPS);

  } else if (Array.isArray(normalized.steps)) {

    normalized.operands =
      normalized.steps.slice(0, -1).slice(0, MAX_STEPS);

  } else {

    normalized.operands = [];
  }

  normalized.operators = Array.isArray(normalized.operators)
    ? normalized.operators.slice(
        0,
        Math.max(0, normalized.operands.length - 1)
      )
    : [];

  normalized.steps = [...normalized.operands];

  return normalized;
}

reviewRecords = reviewRecords.map(normalizeRecord);


function saveCalculation(record) {

  const savedRecord = normalizeRecord(record);

  savedRecord.steps = [...savedRecord.operands];

  reviewRecords.push(savedRecord);

  if (reviewRecords.length > 100) {
    reviewRecords.shift();
  }

  history.unshift({
    result: record.result,
    date: record.date
  });

  if (history.length > 100) {
    history.pop();
  }

  localStorage.setItem(
    "bidyutReviewRecords",
    JSON.stringify(reviewRecords)
  );

  localStorage.setItem(
    "bidyutHistory",
    JSON.stringify(history)
  );

  currentReview = savedRecord;
  reviewIndex = 0;

  updateSerialNumber(
    savedRecord.operands.length || 1
  );
}

function saveSpecialCalculation(base, result) {

  saveCalculation({

    operands: [base],
    operators: [],
    result,

    date: new Date().toISOString()
  });
}


/* Save migrated older records in the new format */

localStorage.setItem(
  "bidyutReviewRecords",
  JSON.stringify(reviewRecords)
);


/* ---------- STEP REVIEW ---------- */

/*
  reviewIndex = 0 means the latest number.
  Increasing reviewIndex moves backward.
*/

function openReview() {

  if (!reviewRecords.length) {

    showMessage("NO CALCULATION");
    return;
  }

  currentReview = normalizeRecord(
    reviewRecords[reviewRecords.length - 1]
  );

  reviewIndex = 0;

  $("stepReviewPanel").classList.remove("hidden-panel");

  renderReview();
}

function closeReview() {

  $("stepReviewPanel").classList.add("hidden-panel");

  updateDisplay();

  if (
    currentReview &&
    currentReview.operands.length
  ) {

    updateSerialNumber(
      currentReview.operands.length
    );
  }
}

function renderReview() {

  if (!currentReview) return;

  const values = currentReview.operands || [];

  if (!values.length) {

    showMessage("NO NUMBER STEPS");
    return;
  }

  if (reviewIndex < 0) {
    reviewIndex = 0;
  }

  if (reviewIndex >= values.length) {
    reviewIndex = values.length - 1;
  }

  const actualIndex =
    values.length - 1 - reviewIndex;

  const selectedValue = values[actualIndex];

  entry = String(selectedValue);

  updateDisplay();

  const serial = actualIndex + 1;

  updateSerialNumber(serial);

  $("stepCount").textContent =
    `${reviewIndex + 1} / ${values.length}`;

  $("currentStepLabel").textContent =
    `SERIAL ${String(serial).padStart(4, "0")}`;

  const list = $("stepList");

  list.textContent = "";

  for (let i = values.length - 1; i >= 0; i--) {

    const row = document.createElement("div");

    row.className = "review-row";

    const rowSerial = i + 1;

    row.textContent =
      `${String(rowSerial).padStart(4, "0")}   ${formatNumber(values[i])}`;

    if (i === actualIndex) {
      row.classList.add("selected-step");
    }

    list.appendChild(row);
  }
}

function previousStep() {

  if (!currentReview) {

    openReview();
    return;
  }

  if (reviewIndex < currentReview.operands.length - 1) {

    reviewIndex++;

    renderReview();
  }
}

function nextStep() {

  if (!currentReview) {

    openReview();
    return;
  }

  if (reviewIndex > 0) {

    reviewIndex--;

    renderReview();
  }
}

function goToStep() {

  if (!currentReview) {

    openReview();

    if (!currentReview) return;
  }

  const total = currentReview.operands.length;

  const requested = Number(
    prompt(`Enter serial number (1-${total}):`)
  );

  if (
    !Number.isInteger(requested) ||
    requested < 1 ||
    requested > total
  ) {
    return;
  }

  reviewIndex = total - requested;

  renderReview();
}


/* ---------- CORRECT NUMBER ---------- */

function correctStep() {

  if (!currentReview) {

    openReview();

    if (!currentReview) return;
  }

  const values = currentReview.operands;

  const actualIndex =
    values.length - 1 - reviewIndex;

  if (
    actualIndex < 0 ||
    actualIndex >= values.length
  ) {

    showMessage("SELECT A NUMBER STEP");
    return;
  }

  const oldValue = values[actualIndex];

  const newValue = prompt(
    `Correct serial ${String(actualIndex + 1).padStart(4, "0")}:`,
    String(oldValue)
  );

  if (newValue === null) return;

  const corrected = Number(newValue);

  if (
    newValue.trim() === "" ||
    !Number.isFinite(corrected)
  ) {

    showMessage("INVALID NUMBER");
    return;
  }

  currentReview.operands[actualIndex] = corrected;

  currentReview.steps = [...currentReview.operands];

  currentReview.result = currentReview.operands.length
    ? evaluateSequence(
        currentReview.operands,
        currentReview.operators.slice(
          0,
          currentReview.operands.length - 1
        )
      )
    : 0;

  currentReview.date = new Date().toISOString();

  reviewRecords[reviewRecords.length - 1] =
    currentReview;

  localStorage.setItem(
    "bidyutReviewRecords",
    JSON.stringify(reviewRecords)
  );

  history.unshift({
    result: currentReview.result,
    date: currentReview.date
  });

  if (history.length > 100) {
    history.pop();
  }

  localStorage.setItem(
    "bidyutHistory",
    JSON.stringify(history)
  );

  renderReview();

  showMessage("STEP CORRECTED");
}


/* ---------- AUTO REVIEW ---------- */

function autoReview() {

  if (!currentReview) {
    openReview();
  }

  if (!currentReview) return;

  if (autoReviewTimer) {

    clearInterval(autoReviewTimer);

    autoReviewTimer = null;

    showMessage("AUTO REVIEW STOPPED");

    return;
  }

  reviewIndex = 0;

  renderReview();

  autoReviewTimer = setInterval(() => {

    if (
      reviewIndex < currentReview.operands.length - 1
    ) {

      reviewIndex++;

      renderReview();

    } else {

      clearInterval(autoReviewTimer);

      autoReviewTimer = null;

      showMessage("REVIEW COMPLETE");
    }

  }, 1000);

  showMessage("AUTO REVIEW");
}


/* ---------- BUTTON ACTIONS ---------- */

function handleAction(action) {

  switch (action) {

    case "add":
    case "subtract":
    case "multiply":
    case "divide":
      chooseOperator(action);
      break;

    case "equals":
      pressEquals();
      break;

    case "clearEntry":
      clearEntry();
      break;

    case "allClear":
      allClear();
      break;

    case "backspace":
      backspace();
      break;

    case "sign":
      changeSign();
      break;

    case "percent":
      percentage();
      break;

    case "sqrt":
      squareRoot();
      break;

    case "taxPlus":
      applyTax(true);
      break;

    case "taxMinus":
      applyTax(false);
      break;

    case "markup":
      applyMarkup();
      break;

    case "memoryRecall":
      memoryRecall();
      break;

    case "memoryAdd":
      memoryAdd();
      break;

    case "memorySubtract":
      memorySubtract();
      break;

    case "memoryClear":
      memoryClear();
      break;
  }
}


/* ---------- HISTORY ---------- */

function clearHistory() {

  if (!confirm("Clear calculation history?")) {
    return;
  }

  history = [];

  localStorage.setItem(
    "bidyutHistory",
    "[]"
  );
}


/* ---------- KEYBOARD ---------- */

document.addEventListener("keydown", (event) => {

  const key = event.key;

  if (/^[0-9]$/.test(key)) {

    inputDigit(key);

  } else if (key === ".") {

    inputDigit(".");

  } else if (key === "+") {

    chooseOperator("add");

  } else if (key === "-") {

    chooseOperator("subtract");

  } else if (key === "*") {

    chooseOperator("multiply");

  } else if (key === "/") {

    event.preventDefault();

    chooseOperator("divide");

  } else if (key === "Enter" || key === "=") {

    event.preventDefault();

    pressEquals();

  } else if (key === "Backspace") {

    backspace();

  } else if (key === "Escape") {

    allClear();
  }
});


/* ---------- CONNECT BUTTONS ---------- */

document.querySelectorAll("[data-value]").forEach((button) => {

  button.addEventListener("click", () => {

    inputDigit(button.dataset.value);

  });
});

document.querySelectorAll("[data-action]").forEach((button) => {

  button.addEventListener("click", () => {

    handleAction(button.dataset.action);

  });
});


$("taxRate")?.addEventListener("click", setTaxRate);

$("previousStepButton")?.addEventListener(
  "click",
  previousStep
);

$("nextStepButton")?.addEventListener(
  "click",
  nextStep
);

$("reviewButton")?.addEventListener(
  "click",
  openReview
);

$("autoReviewButton")?.addEventListener(
  "click",
  autoReview
);

$("correctButton")?.addEventListener(
  "click",
  correctStep
);

$("gotoButton")?.addEventListener(
  "click",
  goToStep
);

$("closeReviewButton")?.addEventListener(
  "click",
  closeReview
);

$("editStepButton")?.addEventListener(
  "click",
  correctStep
);

$("clearHistoryButton")?.addEventListener(
  "click",
  clearHistory
);

$("displayToggle")?.addEventListener("click", () => {

  showMessage("BIDYUT CALCULATOR");

});


/* ---------- SOUND ---------- */

function updateSoundButton() {

  const soundButton = $("soundToggle");

  if (!soundButton) return;

  soundButton.textContent =
    calculatorSound ? "SOUND ON" : "SOUND OFF";

  soundButton.classList.toggle(
    "sound-off",
    !calculatorSound
  );
}

function playButtonSound() {

  if (!calculatorSound) return;

  try {

    const AudioContextClass =
      window.AudioContext ||
      window.webkitAudioContext;

    if (!AudioContextClass) return;

    if (!audioContext) {
      audioContext = new AudioContextClass();
    }

    if (audioContext.state === "suspended") {
      audioContext.resume();
    }

    const oscillator = audioContext.createOscillator();

    const gain = audioContext.createGain();

    oscillator.type = "sine";

    oscillator.frequency.value = 1150;

    gain.gain.setValueAtTime(
      0.045,
      audioContext.currentTime
    );

    gain.gain.exponentialRampToValueAtTime(
      0.001,
      audioContext.currentTime + 0.045
    );

    oscillator.connect(gain);

    gain.connect(audioContext.destination);

    oscillator.start();

    oscillator.stop(
      audioContext.currentTime + 0.05
    );

  } catch (error) {

    console.warn(
      "Calculator sound unavailable",
      error
    );
  }
}

$("soundToggle")?.addEventListener("click", () => {

  calculatorSound = !calculatorSound;

  localStorage.setItem(
    "bidyutSound",
    calculatorSound ? "on" : "off"
  );

  updateSoundButton();

  if (calculatorSound) {
    playButtonSound();
  }
});


/* ---------- BUTTON PRESS ANIMATION ---------- */

document.querySelectorAll(".key").forEach((button) => {

  button.addEventListener("click", () => {

    button.classList.remove(
      "blink",
      "is-pressed"
    );

    void button.offsetWidth;

    button.classList.add(
      "blink",
      "is-pressed"
    );

    setTimeout(() => {

      button.classList.remove(
        "blink",
        "is-pressed"
      );

    }, 180);

    if (button.id !== "soundToggle") {
      playButtonSound();
    }
  });
});


/* ---------- START ---------- */

updateSoundButton();

updateSerialNumber(1);

updateDisplay();
