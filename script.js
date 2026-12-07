
/* ==========================================
   BIDYUT CALCULATOR
   Casio-style calculation and step review
   ========================================== */

const $ = (id) => document.getElementById(id);

const display = $("mainDisplay");
const expressionDisplay = $("expressionDisplay");
const displayMessage = $("displayMessage");
const memoryIndicator = $("memoryIndicator");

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

/* ---------- DISPLAY ---------- */

function updateDisplay() {
  display.textContent = formatNumber(entry);
  expressionDisplay.textContent = "";
  memoryIndicator.textContent = memory !== 0 ? "M" : "";
  $("displayMode").textContent = "1000";
}

function formatNumber(value) {
  if (!Number.isFinite(Number(value))) return "Error";

  let number = Number(value);

  if (Object.is(number, -0)) number = 0;

  return Number(number.toPrecision(12)).toString();
}

function showMessage(message = "") {
  displayMessage.textContent = message;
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
  }

  if (!entryReady) {
    entry = digit === "." ? "0." : digit;
    entryReady = true;
  } else if (digit === ".") {
    if (!entry.includes(".")) entry += ".";
  } else {
    entry = entry === "0" ? digit : entry + digit;
  }

  if (entry.length > 15) return;

  showMessage();
  updateDisplay();
}

function clearEntry() {
  entry = "0";
  entryReady = true;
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
  showMessage();
  updateDisplay();
}

function backspace() {
  if (!entryReady || justEvaluated) return;

  entry = entry.length > 1 ? entry.slice(0, -1) : "0";

  if (entry === "-") entry = "0";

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
    case "add": return a + b;
    case "subtract": return a - b;
    case "multiply": return a * b;
    case "divide":
      if (b === 0) throw new Error("Cannot divide by zero");
      return a / b;
    default: return b;
  }
}

function chooseOperator(operator) {
  try {
    if (justEvaluated) {
      operands = [Number(entry)];
      operators = [operator];
      justEvaluated = false;
      entryReady = false;
      showMessage();
      return;
    }

    if (!entryReady && operators.length) {
      operators[operators.length - 1] = operator;
      return;
    }

    operands.push(Number(entry));
    operators.push(operator);

    entryReady = false;
    showMessage();
  } catch (error) {
    showMessage(error.message);
  }
}

function evaluateSequence(values, ops) {
  if (!values.length) return 0;

  let result = values[0];

  for (let i = 0; i < ops.length; i++) {
    result = calculate(result, ops[i], values[i + 1]);
  }

  return result;
}

function pressEquals() {
  try {
    if (justEvaluated && lastOperator !== null) {
      const previous = Number(entry);
      const result = calculate(previous, lastOperator, lastOperand);

      const repeatedRecord = {
        operands: [previous, lastOperand],
        operators: [lastOperator],
        steps: [previous, lastOperand, result],
        result,
        date: new Date().toISOString()
      };

      saveCalculation(repeatedRecord);
      setEntry(result);
      return;
    }

    if (!operators.length) return;

    if (entryReady) {
      operands.push(Number(entry));
    } else {
      operands.push(operands[operands.length - 1]);
    }

    const result = evaluateSequence(operands, operators);

    if (!Number.isFinite(result)) {
      throw new Error("Math error");
    }

    const record = {
      operands: [...operands],
      operators: [...operators],
      steps: [...operands, result],
      result,
      date: new Date().toISOString()
    };

    lastOperator = operators[operators.length - 1];
    lastOperand = operands[operands.length - 1];

    saveCalculation(record);

    setEntry(result);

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
  const rate = prompt("Enter TAX RATE (%):", String(taxRate));

  if (rate === null) return;

  const value = Number(rate);

  if (!Number.isFinite(value) || value < 0) {
    showMessage("Invalid tax rate");
    return;
  }

  taxRate = value;
  localStorage.setItem("bidyutTaxRate", String(taxRate));
  showMessage("TAX RATE SET");
}

function applyTax(addTax) {
  const base = Number(entry);
  const result = addTax
    ? base * (1 + taxRate / 100)
    : base / (1 + taxRate / 100);

  saveSpecialCalculation(base, result);
  setEntry(result);
  showMessage(addTax ? "TAX INCLUDED" : "TAX EXCLUDED");
}

function applyMarkup() {
  const base = Number(entry);
  const rate = prompt("Enter markup percentage (%):", "20");

  if (rate === null) return;

  const percentageValue = Number(rate);

  if (!Number.isFinite(percentageValue) || percentageValue < 0 || percentageValue >= 100) {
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
  localStorage.setItem("bidyutMemory", String(memory));
  updateDisplay();
}

function memoryRecall() {
  setEntry(memory);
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

function saveCalculation(record) {
  const limitedSteps = record.steps.slice(-MAX_STEPS);

  const savedRecord = {
    ...record,
    steps: limitedSteps
  };

  reviewRecords.push(savedRecord);

  if (reviewRecords.length > 100) {
    reviewRecords.shift();
  }

  history.unshift({
    result: record.result,
    date: record.date
  });

  if (history.length > 100) history.pop();

  localStorage.setItem(
    "bidyutReviewRecords",
    JSON.stringify(reviewRecords)
  );

  localStorage.setItem(
    "bidyutHistory",
    JSON.stringify(history)
  );

  currentReview = savedRecord;
}

function saveSpecialCalculation(base, result) {
  saveCalculation({
    operands: [base],
    operators: [],
    steps: [base, result],
    result,
    date: new Date().toISOString()
  });
}

/* ---------- STEP REVIEW ---------- */

function openReview() {
  if (!reviewRecords.length) {
    showMessage("NO CALCULATION");
    return;
  }

  currentReview = reviewRecords[reviewRecords.length - 1];
  reviewIndex = currentReview.steps.length - 1;

  $("stepReviewPanel").classList.remove("hidden-panel");

  renderReview();
}

function closeReview() {
  $("stepReviewPanel").classList.add("hidden-panel");
  updateDisplay();
}

function renderReview() {
  if (!currentReview) return;

  const reversed = [...currentReview.steps].reverse();

  if (reviewIndex < 0) reviewIndex = 0;
  if (reviewIndex >= reversed.length) {
    reviewIndex = reversed.length - 1;
  }

  entry = String(reversed[reviewIndex]);
  updateDisplay();

  $("stepCount").textContent =
    `${reviewIndex + 1} / ${reversed.length}`;

  $("currentStepLabel").textContent =
    `STEP ${reviewIndex + 1}`;

  const list = $("stepList");
  list.textContent = "";

  reversed.forEach((value, index) => {
    const row = document.createElement("div");
    row.className = "review-row";
    row.textContent = `${index + 1}.  ${formatNumber(value)}`;

    if (index === reviewIndex) {
      row.classList.add("selected-step");
    }

    list.appendChild(row);
  });
}

function previousStep() {
  if (!currentReview) {
    openReview();
    return;
  }

  if (reviewIndex < currentReview.steps.length - 1) {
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
    return;
  }

  const total = currentReview.steps.length;
  const requested = Number(prompt(`Enter step number (1-${total}):`));

  if (!Number.isInteger(requested) || requested < 1 || requested > total) {
    return;
  }

  reviewIndex = requested - 1;
  renderReview();
}

function correctStep() {
  if (!currentReview) {
    openReview();
    return;
  }

  const actualIndex = currentReview.steps.length - 1 - reviewIndex;

  if (actualIndex >= currentReview.operands.length) {
    showMessage("SELECT A NUMBER STEP");
    return;
  }

  const oldValue = currentReview.operands[actualIndex];

  const newValue = prompt("Correct this number:", String(oldValue));

  if (newValue === null) return;

  const corrected = Number(newValue);

  if (!Number.isFinite(corrected)) {
    showMessage("INVALID NUMBER");
    return;
  }

  currentReview.operands[actualIndex] = corrected;

  const result = evaluateSequence(
    currentReview.operands,
    currentReview.operators
  );

  currentReview.result = result;
  currentReview.steps = [
    ...currentReview.operands,
    result
  ];

  reviewIndex = currentReview.steps.length - 1 - actualIndex;

  const lastRecord = reviewRecords.length - 1;
  reviewRecords[lastRecord] = currentReview;

  localStorage.setItem(
    "bidyutReviewRecords",
    JSON.stringify(reviewRecords)
  );

  history.unshift({
    result,
    date: new Date().toISOString()
  });

  localStorage.setItem(
    "bidyutHistory",
    JSON.stringify(history)
  );

  renderReview();
  showMessage("STEP CORRECTED");
}

/* ---------- AUTO REVIEW ---------- */

let autoReviewTimer = null;

function autoReview() {
  if (!currentReview) openReview();

  if (!currentReview) return;

  if (autoReviewTimer) {
    clearInterval(autoReviewTimer);
    autoReviewTimer = null;
    showMessage("AUTO REVIEW STOPPED");
    return;
  }

  reviewIndex = currentReview.steps.length - 1;
  renderReview();

  autoReviewTimer = setInterval(() => {
    if (reviewIndex > 0) {
      reviewIndex--;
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
  if (!confirm("Clear calculation history?")) return;

  history = [];
  localStorage.setItem("bidyutHistory", "[]");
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

$("taxRate").addEventListener("click", setTaxRate);
$("previousStepButton").addEventListener("click", previousStep);
$("nextStepButton").addEventListener("click", nextStep);
$("reviewButton").addEventListener("click", openReview);
$("autoReviewButton").addEventListener("click", autoReview);
$("correctButton").addEventListener("click", correctStep);
$("gotoButton").addEventListener("click", goToStep);
$("closeReviewButton").addEventListener("click", closeReview);

$("displayToggle").addEventListener("click", () => {
  showMessage("BIDYUT CALCULATOR");
});

/* ---------- START ---------- */

updateDisplay();

/* ==========================================
   SERIAL NUMBER, BUTTON BLINK AND SOUND
   ========================================== */

let calculatorSound = (
  localStorage.getItem("bidyutSound") ?? "on"
) === "on";

let audioContext = null;

const soundButton = $("soundToggle");
const serialDisplay = $("serialNumber");

function updateSoundButton() {
  if (!soundButton) return;

  soundButton.textContent = calculatorSound
    ? "SOUND ON"
    : "SOUND OFF";

  soundButton.classList.toggle(
    "sound-off",
    !calculatorSound
  );
}

function toggleCalculatorSound() {
  calculatorSound = !calculatorSound;

  localStorage.setItem(
    "bidyutSound",
    calculatorSound ? "on" : "off"
  );

  updateSoundButton();

  if (calculatorSound) playButtonSound();
}

function playButtonSound() {
  if (!calculatorSound) return;

  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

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
    oscillator.stop(audioContext.currentTime + 0.05);

  } catch (error) {
    console.warn("Calculator sound unavailable", error);
  }
}

/* Button flash and click feedback */

document.querySelectorAll(".key").forEach((button) => {
  button.addEventListener("click", () => {
    button.classList.remove("blink", "is-pressed");

    void button.offsetWidth;

    button.classList.add("blink", "is-pressed");

    setTimeout(() => {
      button.classList.remove("blink", "is-pressed");
    }, 180);

    if (button.id !== "soundToggle") {
      playButtonSound();
    }
  });
});

/* Sound toggle */

if (soundButton) {
  soundButton.addEventListener(
    "click",
    toggleCalculatorSound
  );
}

updateSoundButton();

/* Serial number display */

function updateSerialNumber(number) {
  if (!serialDisplay) return;

  serialDisplay.textContent = String(number)
    .padStart(4, "0");
}

/* Show the selected step's serial number */

const originalRenderReview = renderReview;

renderReview = function () {
  originalRenderReview();

  if (currentReview) {
    const actualStep =
      currentReview.steps.length - 1 - reviewIndex;

    updateSerialNumber(actualStep + 1);
  }
};

/* Display the latest calculation's final step number */

const originalSaveCalculation = saveCalculation;

saveCalculation = function (record) {
  originalSaveCalculation(record);
  updateSerialNumber(record.steps.length);
};
