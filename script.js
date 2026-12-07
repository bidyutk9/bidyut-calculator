
/* =====================================================
   BIDYUT CALCULATOR
   1,000 numbered entries | Correct live review
   Created for BIDYUTSCREATIONS
   ===================================================== */

const $ = (id) => document.getElementById(id);

const display = $("mainDisplay");
const expressionDisplay = $("expressionDisplay");
const displayMessage = $("displayMessage");
const memoryIndicator = $("memoryIndicator");
const serialDisplay = $("serialNumber");

const MAX_STEPS = 1000;
const MAX_HISTORY = 100;

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch (error) {
    console.warn(`Could not read ${key} from storage.`, error);
    return fallback;
  }
}

let entry = "0";
let entryReady = true;
let operands = [];
let operators = [];
let justEvaluated = false;

let memory = Number(localStorage.getItem("bidyutMemory") || 0);
if (!Number.isFinite(memory)) memory = 0;

let taxRate = Number(localStorage.getItem("bidyutTaxRate") || 0);
if (!Number.isFinite(taxRate) || taxRate < 0) taxRate = 0;

let reviewRecords = readStorage("bidyutReviewRecords", []);
if (!Array.isArray(reviewRecords)) reviewRecords = [];

let history = readStorage("bidyutHistory", []);
if (!Array.isArray(history)) history = [];

let reviewIndex = 0;
let currentReview = null;
let reviewingDraft = false;
let draftIncludesEntry = false;
let draftEntrySnapshot = "0";
let draftEntryReadySnapshot = true;
let lastOperator = null;
let lastOperand = null;
let autoReviewTimer = null;

let calculatorSound =
  (localStorage.getItem("bidyutSound") ?? "on") === "on";

let audioContext = null;


/* ---------------- DISPLAY ---------------- */

function formatNumber(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) return "Error";

  return Number(
    (Object.is(number, -0) ? 0 : number).toPrecision(12)
  ).toString();
}

function updateSerialNumber(number) {
  if (!serialDisplay) return;

  const safeNumber = Math.min(
    MAX_STEPS,
    Math.max(1, Number(number) || 1)
  );

  serialDisplay.textContent =
    String(safeNumber).padStart(4, "0");
}

// After an operator, show the serial of the number
// just committed, not the serial of the next number.
function updateActiveSerial() {
  if (entryReady) {
    updateSerialNumber(operands.length + 1);
  } else if (operands.length > 0) {
    updateSerialNumber(operands.length);
  } else {
    updateSerialNumber(1);
  }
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
    $("displayMode").textContent = String(MAX_STEPS);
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


/* ---------------- NUMBER INPUT ---------------- */

function inputDigit(digit) {
  if (justEvaluated) {
    operands = [];
    operators = [];
    justEvaluated = false;
    entry = "0";
    entryReady = true;
    lastOperator = null;
    lastOperand = null;
  }

  // Do not allow a 1,001st number.
  if (!entryReady && operands.length >= MAX_STEPS) {
    showMessage("1000 NUMBER LIMIT");
    return;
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

  updateActiveSerial();
  showMessage();
  updateDisplay();
}

function clearEntry() {
  entry = "0";
  entryReady = true;

  updateActiveSerial();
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
  reviewingDraft = false;
  draftIncludesEntry = false;
  reviewIndex = 0;

  if (autoReviewTimer) {
    clearInterval(autoReviewTimer);
    autoReviewTimer = null;
  }

  const panel = $("stepReviewPanel");
  if (panel) {
    panel.classList.add("hidden-panel");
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

  updateActiveSerial();
  updateDisplay();
}

function changeSign() {
  if (Number(entry) !== 0) {
    entry = String(-Number(entry));
  }

  updateDisplay();
}


/* ---------------- BASIC OPERATIONS ---------------- */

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

// Calculations are evaluated in the order entered.
function evaluateSequence(values, ops) {
  if (!values.length) return 0;

  let result = values[0];

  for (let i = 0; i < ops.length && i + 1 < values.length; i++) {
    result = calculate(
      result,
      ops[i],
      values[i + 1]
    );
  }

  return result;
}

function chooseOperator(operator) {
  try {
    if (justEvaluated) {
      operands = [Number(entry)];
      operators = [operator];

      justEvaluated = false;
      entryReady = false;

      lastOperator = null;
      lastOperand = null;

      updateSerialNumber(1);
      showMessage();
      return;
    }

    // Repeated operator presses only replace the pending operator.
    // They never create another number or serial.
    if (!entryReady && operators.length) {
      operators[operators.length - 1] = operator;
      updateActiveSerial();
      return;
    }

    if (operands.length >= MAX_STEPS) {
      showMessage("1000 NUMBER LIMIT");
      return;
    }

    operands.push(Number(entry));
    operators.push(operator);

    entryReady = false;

    updateActiveSerial();
    showMessage();

  } catch (error) {
    showMessage(error.message);
  }
}

function pressEquals() {
  try {
    // Repeated equals.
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

    const values = [...operands];

    // Add the displayed number only if it is a newly entered
    // number. A trailing operator must not duplicate a number.
    if (entryReady) {
      if (values.length >= MAX_STEPS) {
        showMessage("1000 NUMBER LIMIT");
        return;
      }

      values.push(Number(entry));
    }

    if (!values.length) return;

    const calculationOperators = operators.slice(
      0,
      Math.max(0, values.length - 1)
    );

    const result = evaluateSequence(
      values,
      calculationOperators
    );

    if (!Number.isFinite(result)) {
      throw new Error("Math error");
    }

    const record = {
      operands: [...values],
      operators: [...calculationOperators],
      result,
      date: new Date().toISOString()
    };

    lastOperator = operators[operators.length - 1] || null;
    lastOperand = values[values.length - 1];

    saveCalculation(record);

    entry = formatNumber(result);
    entryReady = true;

    operands = [];
    operators = [];

    justEvaluated = true;

    updateSerialNumber(record.operands.length);
    updateDisplay();
    showMessage();

  } catch (error) {
    showMessage(error.message);
  }
}


/* ---------------- PERCENTAGE ---------------- */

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

  updateActiveSerial();
  updateDisplay();
}


/* ---------------- SQUARE ROOT ---------------- */

function squareRoot() {
  const value = Number(entry);

  if (value < 0) {
    showMessage("Math error");
    return;
  }

  setEntry(Math.sqrt(value));
  updateActiveSerial();
}


/* ---------------- TAX AND MARKUP ---------------- */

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

  if (!Number.isFinite(result)) {
    showMessage("Math error");
    return;
  }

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

  if (!Number.isFinite(result)) {
    showMessage("Math error");
    return;
  }

  saveSpecialCalculation(base, result);
  setEntry(result);

  showMessage("MARKUP CALCULATED");
}


/* ---------------- MEMORY ---------------- */

function saveMemory() {
  localStorage.setItem(
    "bidyutMemory",
    String(memory)
  );

  updateDisplay();
}

function memoryRecall() {
  setEntry(memory);
  updateActiveSerial();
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


/* ---------------- CALCULATION RECORDS ---------------- */

function normalizeRecord(record) {
  const normalized = { ...record };

  if (Array.isArray(normalized.operands)) {
    normalized.operands =
      normalized.operands.slice(0, MAX_STEPS);

  } else if (Array.isArray(normalized.steps)) {
    // Older records stored the answer as the last step.
    normalized.operands =
      normalized.steps.slice(0, -1).slice(0, MAX_STEPS);

  } else {
    normalized.operands = [];
  }

  normalized.operands =
    normalized.operands.map(Number).filter(Number.isFinite);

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

  if (reviewRecords.length > MAX_HISTORY) {
    reviewRecords.shift();
  }

  history.unshift({
    result: record.result,
    date: record.date
  });

  if (history.length > MAX_HISTORY) {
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
  reviewingDraft = false;
  reviewIndex = 0;
}

function saveSpecialCalculation(base, result) {
  saveCalculation({
    operands: [base],
    operators: [],
    result,
    date: new Date().toISOString()
  });
}

localStorage.setItem(
  "bidyutReviewRecords",
  JSON.stringify(reviewRecords)
);


/* ---------------- STEP REVIEW ---------------- */

function stopAutoReview() {
  if (autoReviewTimer) {
    clearInterval(autoReviewTimer);
    autoReviewTimer = null;
  }
}

function openReview() {
  stopAutoReview();

  // Show the current unfinished calculation before older records.
  const hasLiveCalculation =
    !justEvaluated && (operands.length > 0 || entry !== "0");

  if (hasLiveCalculation) {
    reviewingDraft = true;

    draftEntrySnapshot = entry;
    draftEntryReadySnapshot = entryReady;
    draftIncludesEntry = entryReady;

    const values = [...operands];

    if (draftIncludesEntry && values.length < MAX_STEPS) {
      values.push(Number(entry));
    }

    currentReview = {
      operands: values,
      operators: operators.slice(
        0,
        Math.max(0, values.length - 1)
      ),
      result: null,
      date: new Date().toISOString()
    };

  } else {
    if (!reviewRecords.length) {
      showMessage("NO CALCULATION");
      return;
    }

    reviewingDraft = false;

    currentReview = normalizeRecord(
      reviewRecords[reviewRecords.length - 1]
    );
  }

  reviewIndex = 0;

  const panel = $("stepReviewPanel");

  if (panel) {
    panel.classList.remove("hidden-panel");
  }

  renderReview();
}

function closeReview() {
  stopAutoReview();

  const panel = $("stepReviewPanel");

  if (panel) {
    panel.classList.add("hidden-panel");
  }

  if (reviewingDraft && currentReview) {
    if (draftIncludesEntry) {
      // Restore the active final number.
      operands = currentReview.operands.slice(0, -1);
      entry = draftEntrySnapshot;
      entryReady = draftEntryReadySnapshot;

    } else {
      // All numbers were already committed by operators.
      operands = [...currentReview.operands];
      entry = draftEntrySnapshot;
      entryReady = draftEntryReadySnapshot;
    }

    reviewingDraft = false;
    draftIncludesEntry = false;

    updateActiveSerial();

  } else if (currentReview && currentReview.operands.length) {
    updateSerialNumber(currentReview.operands.length);
  }

  updateDisplay();
}

function renderReview() {
  if (!currentReview) return;

  const values = currentReview.operands || [];

  if (!values.length) {
    showMessage("NO NUMBER STEPS");
    return;
  }

  reviewIndex = Math.max(
    0,
    Math.min(reviewIndex, values.length - 1)
  );

  const actualIndex =
    values.length - 1 - reviewIndex;

  const selectedValue = values[actualIndex];

  entry = String(selectedValue);

  updateDisplay();

  const serial = actualIndex + 1;

  updateSerialNumber(serial);

  const count = $("stepCount");

  if (count) {
    count.textContent = `${reviewIndex + 1} / ${values.length}`;
  }

  const label = $("currentStepLabel");

  if (label) {
    label.textContent =
      `SERIAL ${String(serial).padStart(4, "0")}`;
  }

  const list = $("stepList");

  if (list) {
    list.textContent = "";

    for (let i = values.length - 1; i >= 0; i--) {
      const row = document.createElement("div");

      row.className = "review-row";

      row.textContent =
        `${String(i + 1).padStart(4, "0")}   ${formatNumber(values[i])}`;

      if (i === actualIndex) {
        row.classList.add("selected-step");
      }

      list.appendChild(row);
    }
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

  const answer = prompt(
    `Enter serial number (1-${total}):`
  );

  if (answer === null || answer.trim() === "") return;

  const requested = Number(answer);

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


/* ---------------- CORRECT NUMBER ---------------- */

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

  if (reviewingDraft) {
    // Correct the live calculation without saving it as an old record.
    if (
      draftIncludesEntry &&
      actualIndex === currentReview.operands.length - 1
    ) {
      draftEntrySnapshot = String(corrected);
    }

    operands = draftIncludesEntry
      ? currentReview.operands.slice(0, -1)
      : [...currentReview.operands];

  } else {
    currentReview.result = evaluateSequence(
      currentReview.operands,
      currentReview.operators.slice(
        0,
        Math.max(0, currentReview.operands.length - 1)
      )
    );

    currentReview.date = new Date().toISOString();

    const recordIndex = reviewRecords.length - 1;

    if (recordIndex >= 0) {
      reviewRecords[recordIndex] = currentReview;
    }

    localStorage.setItem(
      "bidyutReviewRecords",
      JSON.stringify(reviewRecords)
    );

    history.unshift({
      result: currentReview.result,
      date: currentReview.date
    });

    if (history.length > MAX_HISTORY) {
      history.pop();
    }

    localStorage.setItem(
      "bidyutHistory",
      JSON.stringify(history)
    );
  }

  renderReview();
  showMessage("STEP CORRECTED");
}


/* ---------------- AUTO REVIEW ---------------- */

function autoReview() {
  if (!currentReview) {
    openReview();
  }

  if (!currentReview) return;

  if (autoReviewTimer) {
    stopAutoReview();
    showMessage("AUTO REVIEW STOPPED");
    return;
  }

  reviewIndex = 0;
  renderReview();

  autoReviewTimer = setInterval(() => {
    if (
      !currentReview ||
      reviewIndex >= currentReview.operands.length - 1
    ) {
      stopAutoReview();
      showMessage("REVIEW COMPLETE");
      return;
    }

    reviewIndex++;
    renderReview();

  }, 1000);

  showMessage("AUTO REVIEW");
}


/* ---------------- BUTTON ACTIONS ---------------- */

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


/* ---------------- HISTORY ---------------- */

function clearHistory() {
  if (!confirm("Clear calculation history?")) {
    return;
  }

  history = [];
  reviewRecords = [];
  currentReview = null;

  localStorage.setItem("bidyutHistory", "[]");
  localStorage.setItem("bidyutReviewRecords", "[]");

  showMessage("HISTORY CLEARED");
}


/* ---------------- KEYBOARD ---------------- */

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


/* ---------------- CONNECT BUTTONS ---------------- */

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


/* ---------------- SOUND ---------------- */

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


/* ---------------- BUTTON PRESS ANIMATION ---------------- */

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


/* ---------------- START ---------------- */

updateSoundButton();
updateSerialNumber(1);
updateDisplay();
