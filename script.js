/* =====================================================
   BIDYUT CALCULATOR
   1,000 numbered entries | Multilingual spoken results
   Created by Bidyut Kalita
   ===================================================== */

"use strict";

const $ = id => document.getElementById(id);

const MAX_STEPS = 1000;
const MAX_HISTORY = 100;

const display = $("mainDisplay");
const expressionDisplay = $("expressionDisplay");
const displayMessage = $("displayMessage");
const memoryIndicator = $("memoryIndicator");
const serialDisplay = $("serialNumber");

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

let entry = "0";
let entryReady = true;
let operands = [];
let operators = [];
let justEvaluated = false;

let memory = Number(localStorage.getItem("bidyutMemory") || 0);
let taxRate = Number(localStorage.getItem("bidyutTaxRate") || 0);

if (!Number.isFinite(memory)) memory = 0;
if (!Number.isFinite(taxRate) || taxRate < 0) taxRate = 0;

let reviewRecords = readStorage("bidyutReviewRecords", []);
let history = readStorage("bidyutHistory", []);

if (!Array.isArray(reviewRecords)) reviewRecords = [];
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

let voiceEnabled =
  (localStorage.getItem("bidyutVoice") ?? "on") === "on";

let audioContext = null;

/* =====================================================
   DISPLAY
   ===================================================== */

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

/* =====================================================
   NUMBER INPUT
   ===================================================== */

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

  if (!entryReady && operands.length >= MAX_STEPS) {
    showMessage("1000 NUMBER LIMIT");
    return;
  }

  if (!entryReady) {
    entry = digit === "." ? "0." : digit;
    entryReady = true;
  } else if (digit === ".") {
    if (!entry.includes(".")) entry += ".";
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

  stopAutoReview();

  const panel = $("stepReviewPanel");
  if (panel) panel.classList.add("hidden-panel");

  updateSerialNumber(1);
  showMessage();
  updateDisplay();
}

function backspace() {
  if (!entryReady || justEvaluated) return;

  entry = entry.length > 1
    ? entry.slice(0, -1)
    : "0";

  if (entry === "-") entry = "0";

  updateActiveSerial();
  updateDisplay();
}

function changeSign() {
  if (Number(entry) !== 0) {
    entry = String(-Number(entry));
  }

  updateDisplay();
}

/* =====================================================
   MULTILINGUAL SPOKEN RESULTS
   ===================================================== */

const SPEECH_LANGUAGES = {
  en: {
    locale: "en-IN",
    phrase: number => `The result is ${number}`,
    digits: "0123456789"
  },

  hi: {
    locale: "hi-IN",
    phrase: number => `परिणाम ${number} है`,
    digits: "०१२३४५६७८९"
  },

  as: {
    locale: "as-IN",
    phrase: number => `ফলাফল হৈছে ${number}`,
    digits: "০১২৩৪৫৬৭৮৯"
  }
};

function getCalculatorLanguage() {
  const selector = $("languageSelect");

  const value = selector
    ? selector.value
    : "en";

  if (value === "hi") return "hi";
  if (value === "as") return "as";

  return "en";
}

function localizeSpokenNumber(value, language) {
  const number = formatNumber(value);

  const digits =
    SPEECH_LANGUAGES[language].digits;

  return number.replace(/[0-9]/g, digit => {
    return digits[Number(digit)];
  });
}

function findSpeechVoice(locale) {
  if (!("speechSynthesis" in window)) return null;

  const voices = window.speechSynthesis.getVoices();
  const languageCode = locale.split("-")[0].toLowerCase();

  return (
    voices.find(v => v.lang.toLowerCase() === locale.toLowerCase()) ||
    voices.find(v => v.lang.toLowerCase().startsWith(languageCode + "-")) ||
    voices.find(v => v.lang.toLowerCase() === languageCode) ||
    null
  );
}

function speakResult(value) {
  if (!voiceEnabled) return;

  if (
    !("speechSynthesis" in window) ||
    typeof SpeechSynthesisUtterance === "undefined"
  ) {
    showMessage("SPEECH NOT SUPPORTED");
    return;
  }

  const language = getCalculatorLanguage();
  const settings = SPEECH_LANGUAGES[language];

  const spokenValue =
    localizeSpokenNumber(value, language);

  const utterance = new SpeechSynthesisUtterance(
    settings.phrase(spokenValue)
  );

  utterance.lang = settings.locale;
  utterance.rate = 0.95;
  utterance.pitch = 1;
  utterance.volume = 1;

  const voice = findSpeechVoice(settings.locale);

  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  }

  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

function updateVoiceButton() {
  const button = $("voiceToggle");
  if (!button) return;

  button.textContent = voiceEnabled
    ? "VOICE ON"
    : "VOICE OFF";

  button.classList.toggle(
    "sound-off",
    !voiceEnabled
  );

  button.setAttribute(
    "aria-pressed",
    String(voiceEnabled)
  );
}

function toggleSpokenVoice() {
  voiceEnabled = !voiceEnabled;

  localStorage.setItem(
    "bidyutVoice",
    voiceEnabled ? "on" : "off"
  );

  if (!voiceEnabled && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  updateVoiceButton();

  showMessage(
    voiceEnabled ? "VOICE ON" : "VOICE OFF"
  );
}

if ("speechSynthesis" in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    findSpeechVoice(
      SPEECH_LANGUAGES[getCalculatorLanguage()].locale
    );
  };
}

$("languageSelect")?.addEventListener("change", () => {
  localStorage.setItem(
    "bidyutLanguage",
    getCalculatorLanguage()
  );

  showMessage("LANGUAGE SELECTED");
});

/* =====================================================
   BASIC OPERATIONS
   ===================================================== */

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

// Operations are evaluated in the order entered.
function evaluateSequence(values, ops) {
  if (!values.length) return 0;

  let result = values[0];

  for (let i = 0; i < ops.length; i++) {
    if (i + 1 >= values.length) break;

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

    // Changing an operator does not create a new serial.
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
    // Repeated equals repeats the last operation.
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
      updateHistory();
      speakResult(result);
      return;
    }

    if (!operators.length) return;

    const values = [...operands];

    // Add the current display value only if a number was entered.
    if (entryReady) {
      if (values.length >= MAX_STEPS) {
        showMessage("1000 NUMBER LIMIT");
        return;
      }

      values.push(Number(entry));
    }

    if (!values.length) return;

    const calculationOperators =
      operators.slice(0, Math.max(0, values.length - 1));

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

    updateHistory();
    speakResult(result);

  } catch (error) {
    showMessage(error.message);
  }
}

/* =====================================================
   PERCENTAGE AND SQUARE ROOT
   ===================================================== */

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

function squareRoot() {
  const value = Number(entry);

  if (value < 0) {
    showMessage("Math error");
    return;
  }

  setEntry(Math.sqrt(value));
  updateActiveSerial();
}

/* =====================================================
   TAX AND MARKUP
   ===================================================== */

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

  updateHistory();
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

  const result =
    base / (1 - percentageValue / 100);

  if (!Number.isFinite(result)) {
    showMessage("Math error");
    return;
  }

  saveSpecialCalculation(base, result);
  setEntry(result);

  showMessage("MARKUP CALCULATED");
  updateHistory();
}

/* =====================================================
   MEMORY
   ===================================================== */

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

/* =====================================================
   CALCULATION RECORDS
   ===================================================== */

function normalizeRecord(record) {
  const normalized = { ...record };

  if (Array.isArray(normalized.operands)) {
    normalized.operands =
      normalized.operands.slice(0, MAX_STEPS);

  } else if (Array.isArray(normalized.steps)) {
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

/* =====================================================
   HISTORY
   ===================================================== */

function updateHistory() {
  const list = $("historyList");
  if (!list) return;

  list.textContent = "";

  if (!history.length) {
    const empty = document.createElement("div");
    empty.className = "history-row";
    empty.textContent = "No calculations yet";
    list.appendChild(empty);
    return;
  }

  history.forEach(item => {
    const row = document.createElement("div");
    row.className = "history-row";

    const date = item.date
      ? new Date(item.date).toLocaleString()
      : "";

    row.textContent =
      `${formatNumber(item.result)}    ${date}`;

    list.appendChild(row);
  });
}

function clearHistory() {
  if (!confirm("Clear calculation history?")) return;

  history = [];
  reviewRecords = [];
  currentReview = null;

  localStorage.setItem("bidyutHistory", "[]");
  localStorage.setItem("bidyutReviewRecords", "[]");

  updateHistory();
  showMessage("HISTORY CLEARED");
}

/* =====================================================
   STEP REVIEW
   ===================================================== */

// Review starts with the newest number and moves backwards.

function stopAutoReview() {
  if (autoReviewTimer) {
    clearInterval(autoReviewTimer);
    autoReviewTimer = null;
  }
}

function openReview() {
  stopAutoReview();

  const hasLiveCalculation =
    !justEvaluated &&
    (operands.length > 0 || entry !== "0");

  if (hasLiveCalculation) {
    reviewingDraft = true;

    draftEntrySnapshot = entry;
    draftEntryReadySnapshot = entryReady;
    draftIncludesEntry = entryReady;

    const values = [...operands];

    if (
      draftIncludesEntry &&
      values.length < MAX_STEPS
    ) {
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
      operands = currentReview.operands.slice(0, -1);
      entry = draftEntrySnapshot;
      entryReady = draftEntryReadySnapshot;
    } else {
      operands = [...currentReview.operands];
      entry = draftEntrySnapshot;
      entryReady = draftEntryReadySnapshot;
    }

    reviewingDraft = false;
    draftIncludesEntry = false;

    updateActiveSerial();

  } else if (
    currentReview &&
    currentReview.operands.length
  ) {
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
    count.textContent =
      `${reviewIndex + 1} / ${values.length}`;
  }

  const label = $("currentStepLabel");

  if (label) {
    label.textContent =
      `SERIAL ${String(serial).padStart(4, "0")}`;
  }

  const list = $("stepList");

  if (!list) return;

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
    showMessage("INVALID SERIAL NUMBER");
    return;
  }

  reviewIndex = total - requested;
  renderReview();
}

/* =====================================================
   CORRECT NUMBER
   ===================================================== */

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

    updateHistory();
  }

  renderReview();
  showMessage("STEP CORRECTED");
}

/* =====================================================
   AUTO REVIEW
   ===================================================== */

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

/* =====================================================
   BUTTON ACTIONS
   ===================================================== */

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

/* =====================================================
   KEYBOARD SUPPORT
   ===================================================== */

document.addEventListener("keydown", event => {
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

/* =====================================================
   CONNECT BUTTONS
   ===================================================== */

document.querySelectorAll("[data-value]").forEach(button => {
  button.addEventListener("click", () => {
    inputDigit(button.dataset.value);
  });
});

document.querySelectorAll("[data-action]").forEach(button => {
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

$("voiceToggle")?.addEventListener(
  "click",
  toggleSpokenVoice
);

/* =====================================================
   SOUND
   ===================================================== */

function updateSoundButton() {
  const button = $("soundToggle");
  if (!button) return;

  button.textContent = calculatorSound
    ? "SOUND ON"
    : "SOUND OFF";

  button.classList.toggle(
    "sound-off",
    !calculatorSound
  );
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

/* =====================================================
   BUTTON PRESS ANIMATION
   ===================================================== */

document.querySelectorAll(".key").forEach(button => {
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

/* =====================================================
   START
   ===================================================== */

const languageSelector = $("languageSelect");

if (languageSelector) {
  const savedLanguage =
    localStorage.getItem("bidyutLanguage");

  if (["en", "hi", "as"].includes(savedLanguage)) {
    languageSelector.value = savedLanguage;
  }
}

updateSoundButton();
updateVoiceButton();
updateSerialNumber(1);
updateDisplay();
updateHistory();
