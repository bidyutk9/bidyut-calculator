
/* =========================================================
   BIDYUT CALCULATOR
   Main Calculation Engine
   Created by Bidyut Kalita
   BIDYUTSCREATIONS

   Features:
   - Basic and scientific calculations
   - 1000-step review
   - Auto review
   - Correction and recalculation
   - Calculation history
   - Keyboard support
   - Memory functions
   - Assamese, Hindi and English
   - Dark and light themes
========================================================= */

"use strict";


/* =========================================================
   1. ELEMENTS AND APPLICATION STATE
========================================================= */

const $ = id => document.getElementById(id);

const display = $("mainDisplay");
const expressionDisplay = $("expressionDisplay");
const displayMessage = $("displayMessage");

const stepList = $("stepList");
const historyList = $("historyList");

const MAX_STEPS = 1000;
const MAX_HISTORY = 500;

let expression = "";
let lastAnswer = 0;
let memory = 0;
let hasMemory = false;

let angleMode = "DEG";
let taxRate = 18;

let steps = [];
let history = [];

let selectedStep = -1;
let reviewIndex = 0;
let reviewTimer = null;

let justCalculated = false;
let currentError = false;

let currentLanguage = "en";


/* =========================================================
   2. STORAGE HELPERS
========================================================= */

function saveData(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
        console.warn("Could not save data:", error);
    }
}

function loadData(key, fallback) {
    try {
        const stored = localStorage.getItem(key);

        return stored === null
            ? fallback
            : JSON.parse(stored);

    } catch (error) {
        console.warn("Could not load data:", error);
        return fallback;
    }
}

function saveSteps() {
    saveData("bidyutCalculatorSteps", steps.slice(-MAX_STEPS));
}

function saveHistory() {
    saveData("bidyutCalculatorHistory", history.slice(0, MAX_HISTORY));
}


/* =========================================================
   3. TRANSLATION HELPERS
========================================================= */

function t(key) {
    if (typeof window.getTranslation === "function") {
        return window.getTranslation(currentLanguage, key);
    }

    return key;
}

function setMessage(key) {
    if (displayMessage) {
        displayMessage.textContent = t(key);
    }
}


/* =========================================================
   4. NUMBER FORMATTING
========================================================= */

function formatNumber(number) {

    if (!Number.isFinite(number)) {
        return String(number);
    }

    if (Object.is(number, -0)) {
        number = 0;
    }

    return Number(number.toPrecision(12)).toString();

}

function showResult(number) {

    display.textContent = formatNumber(number);

    lastAnswer = number;

    currentError = false;

}


/* =========================================================
   5. MATHEMATICAL EXPRESSION PARSER

   Supported:
   + - * / ^ %
   Parentheses
   sin, cos, tan
   log, ln
   sqrt, abs
   pi, Ans
   Factorial
========================================================= */

function tokenize(input) {

    const tokens = [];

    const source = input
        .replace(/×/g, "*")
        .replace(/÷/g, "/")
        .replace(/−/g, "-")
        .replace(/\s+/g, "");

    const pattern =
        /(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|(?:\d+(?:\.\d*)?|\.\d+)e[+-]?\d+|Ans\b|pi\b|sqrt\b|sin\b|cos\b|tan\b|log\b|ln\b|abs\b|[()+\-*/^%!]/gi;

    let position = 0;
    let match;

    while ((match = pattern.exec(source)) !== null) {

        if (match.index !== position) {
            throw new Error("Invalid expression");
        }

        tokens.push(match[0]);
        position = pattern.lastIndex;

    }

    if (position !== source.length) {
        throw new Error("Invalid expression");
    }

    return tokens;

}


function calculateExpression(input, answerValue = lastAnswer) {

    const tokens = tokenize(input);

    if (!tokens.length) {
        throw new Error("Empty expression");
    }

    let position = 0;

    function peek() {
        return tokens[position];
    }

    function consume() {
        return tokens[position++];
    }

    function match(value) {

        if (peek() === value) {
            position++;
            return true;
        }

        return false;
    }

    function factorial(value) {

        if (
            !Number.isInteger(value) ||
            value < 0 ||
            value > 170
        ) {
            throw new Error("Invalid factorial");
        }

        let result = 1;

        for (let i = 2; i <= value; i++) {
            result *= i;
        }

        return result;

    }


    function primary() {

        const token = consume();

        if (token === undefined) {
            throw new Error("Incomplete expression");
        }

        if (token === "(") {

            const result = addSubtract();

            if (!match(")")) {
                throw new Error("Missing closing bracket");
            }

            return result;

        }

        if (token === "pi" || token.toLowerCase() === "pi") {
            return Math.PI;
        }

        if (token === "Ans" || token.toLowerCase() === "ans") {
            return answerValue;
        }

        if (/^\d/.test(token) || /^\.\d/.test(token)) {

            const number = Number(token);

            if (!Number.isFinite(number)) {
                throw new Error("Invalid number");
            }

            return number;

        }

        const functionName = token.toLowerCase();

        if (
            ["sin", "cos", "tan", "log", "ln", "sqrt", "abs"]
                .includes(functionName)
        ) {

            const value = primary();

            switch (functionName) {

                case "sin":
                    return Math.sin(toRadians(value));

                case "cos":
                    return Math.cos(toRadians(value));

                case "tan":
                    if (
                        Math.abs(Math.cos(toRadians(value))) < 1e-12
                    ) {
                        throw new Error("Invalid tangent");
                    }

                    return Math.tan(toRadians(value));

                case "log":
                    if (value <= 0) {
                        throw new Error("Invalid logarithm");
                    }

                    return Math.log10(value);

                case "ln":
                    if (value <= 0) {
                        throw new Error("Invalid logarithm");
                    }

                    return Math.log(value);

                case "sqrt":
                    if (value < 0) {
                        throw new Error("Invalid square root");
                    }

                    return Math.sqrt(value);

                case "abs":
                    return Math.abs(value);

            }

        }

        throw new Error("Invalid expression");

    }


    function postfix() {

        let value = primary();

        while (true) {

            if (match("%")) {
                value /= 100;
                continue;
            }

            if (match("!")) {
                value = factorial(value);
                continue;
            }

            break;

        }

        return value;

    }


    function power() {

        let value = postfix();

        if (match("^")) {
            value = Math.pow(value, unary());
        }

        return value;

    }


    function unary() {

        if (match("+")) {
            return unary();
        }

        if (match("-")) {
            return -unary();
        }

        return power();

    }


    function multiplyDivide() {

        let value = unary();

        while (true) {

            if (match("*")) {
                value *= unary();
            }

            else if (match("/")) {

                const divisor = unary();

                if (divisor === 0) {
                    throw new Error("Division by zero");
                }

                value /= divisor;

            }

            else {
                break;
            }

        }

        return value;

    }


    function addSubtract() {

        let value = multiplyDivide();

        while (true) {

            if (match("+")) {
                value += multiplyDivide();
            }

            else if (match("-")) {
                value -= multiplyDivide();
            }

            else {
                break;
            }

        }

        return value;

    }


    const result = addSubtract();

    if (position !== tokens.length) {
        throw new Error("Invalid expression");
    }

    if (!Number.isFinite(result)) {
        throw new Error("Number too large");
    }

    return result;

}


function toRadians(value) {
    return angleMode === "DEG"
        ? value * Math.PI / 180
        : value;
}


/* =========================================================
   6. DISPLAY HELPERS
========================================================= */

function updateExpression() {
    expressionDisplay.textContent = expression;
}

function updateDisplay() {

    if (currentError) {
        return;
    }

    display.textContent = expression || "0";

    updateExpression();

}

function showError(error) {

    currentError = true;

    const message = error.message || "";

    if (message.toLowerCase().includes("zero")) {
        display.textContent = t("divisionByZero");
    }

    else if (message.toLowerCase().includes("factorial")) {
        display.textContent = t("factorialError");
    }

    else {
        display.textContent = t("invalidExpression");
    }

    setMessage("calculationError");

}


/* =========================================================
   7. INPUT HELPERS
========================================================= */

function appendValue(value) {

    if (currentError) {
        clearAll();
    }

    if (justCalculated) {

        if (/^[0-9.]$/.test(value)) {
            expression = "";
        }

        justCalculated = false;

    }

    if (value === ".") {

        const currentNumber = expression
            .split(/[+\-*/^()%]/)
            .pop();

        if (currentNumber.includes(".")) {
            return;
        }

        if (currentNumber === "") {
            expression += "0";
        }

    }

    expression += value;

    updateDisplay();

}


function appendOperator(operator) {

    if (currentError) {
        clearAll();
    }

    if (justCalculated) {
        justCalculated = false;
    }

    if (!expression) {

        if (operator === "-") {
            expression = "-";
            updateDisplay();
        }

        return;

    }

    const last = expression.slice(-1);

    if (/[+\-*/^]/.test(last)) {

        if (operator === "-" && last !== "-") {
            expression += operator;
        }

        else {
            expression = expression.slice(0, -1) + operator;
        }

    }

    else {
        expression += operator;
    }

    updateDisplay();

}


function clearEntry() {

    if (currentError) {
        clearAll();
        return;
    }

    expression = expression.slice(0, -1);

    justCalculated = false;

    updateDisplay();

}


function clearAll() {

    expression = "";

    justCalculated = false;
    currentError = false;

    display.textContent = "0";
    expressionDisplay.textContent = "";

    setMessage("welcome");

}


function toggleSign() {

    if (!expression) {
        expression = "-";
    }

    else if (expression.startsWith("-")) {
        expression = expression.slice(1);
    }

    else {
        expression = "-" + expression;
    }

    updateDisplay();

}


/* =========================================================
   8. BASIC CALCULATION
========================================================= */

function calculate() {

    if (!expression.trim()) {
        setMessage("emptyInput");
        return;
    }

    try {

        const input = expression;

        const result = calculateExpression(input, lastAnswer);

        const step = {
            id: Date.now() + Math.random(),
            expression: input,
            result: result,
            timestamp: new Date().toISOString()
        };

        steps.push(step);

        if (steps.length > MAX_STEPS) {
            steps.shift();
        }

        saveSteps();

        addHistory(input, result);

        expressionDisplay.textContent = input + " =";

        showResult(result);

        expression = formatNumber(result);

        justCalculated = true;

        setMessage("calculationComplete");

        renderSteps();

    }

    catch (error) {
        showError(error);
    }

}


/* =========================================================
   9. SCIENTIFIC FUNCTIONS
========================================================= */

function applyScientific(action) {

    if (currentError) {
        clearAll();
    }

    switch (action) {

        case "sin":
        case "cos":
        case "tan":
        case "log":
        case "ln":
        case "sqrt":

            if (justCalculated) {
                expression = "";
                justCalculated = false;
            }

            expression += action + "(";
            break;

        case "square":

            if (!expression) return;

            expression = "(" + expression + ")^2";
            justCalculated = false;
            break;

        case "power":

            appendOperator("^");
            return;

        case "pi":

            appendValue("pi");
            return;

        case "factorial":

            if (!expression) return;

            expression = "(" + expression + ")!";
            justCalculated = false;
            break;

        case "openBracket":

            appendValue("(");
            return;

        case "closeBracket":

            appendValue(")");
            return;

        case "reciprocal":

            if (!expression) return;

            expression = "1/(" + expression + ")";
            justCalculated = false;
            break;

        case "percent":

            if (!expression) return;

            expression = "(" + expression + ")/100";
            justCalculated = false;
            break;

        case "ans":

            appendValue("Ans");
            return;

    }

    updateDisplay();

}


/* =========================================================
   10. MEMORY FUNCTIONS
========================================================= */

function getCurrentValue() {

    if (expression && !currentError) {

        try {
            return calculateExpression(expression);
        } catch (error) {
            return lastAnswer;
        }

    }

    return lastAnswer;

}


function memoryClear() {

    memory = 0;
    hasMemory = false;

    updateMemoryIndicator();

    setMessage("memoryCleared");

}


function memoryRecall() {

    if (!hasMemory) {
        setMessage("memoryEmpty");
        return;
    }

    appendValue(formatNumber(memory));

}


function memoryAdd() {

    memory += getCurrentValue();

    hasMemory = true;

    updateMemoryIndicator();

    setMessage("memorySaved");

}


function memorySubtract() {

    memory -= getCurrentValue();

    hasMemory = true;

    updateMemoryIndicator();

    setMessage("memorySaved");

}


function updateMemoryIndicator() {

    $("memoryIndicator").style.visibility =
        hasMemory ? "visible" : "hidden";

}


/* =========================================================
   11. CALCULATION HISTORY
========================================================= */

function addHistory(input, result) {

    history.unshift({

        expression: input,
        result: result,
        timestamp: new Date().toISOString()

    });

    history = history.slice(0, MAX_HISTORY);

    saveHistory();

    renderHistory();

}


function renderHistory() {

    historyList.innerHTML = "";

    if (!history.length) {

        historyList.innerHTML =
            `<p class="empty-message">${escapeHTML(t("noHistory"))}</p>`;

        return;

    }

    history.forEach((item, index) => {

        const element = document.createElement("div");

        element.className = "history-item";

        const expressionElement = document.createElement("div");
        expressionElement.className = "history-expression";
        expressionElement.textContent = item.expression + " =";

        const resultElement = document.createElement("div");
        resultElement.className = "history-result";
        resultElement.textContent = formatNumber(item.result);

        const dateElement = document.createElement("div");
        dateElement.className = "history-date";
        dateElement.textContent = new Date(item.timestamp)
            .toLocaleString();

        element.append(
            expressionElement,
            resultElement,
            dateElement
        );

        element.addEventListener("click", () => {

            expression = formatNumber(item.result);

            showResult(item.result);

            updateExpression();

            justCalculated = true;

        });

        historyList.appendChild(element);

    });

}


function clearHistory() {

    if (!confirm(t("confirmClearHistory"))) {
        return;
    }

    history = [];

    saveHistory();

    renderHistory();

    setMessage("historyCleared");

}


/* =========================================================
   12. 1000-STEP REVIEW
========================================================= */

function renderSteps() {

    stepList.innerHTML = "";

    $("stepCount").textContent =
        steps.length + " / " + MAX_STEPS;

    if (!steps.length) {

        stepList.innerHTML =
            `<p class="empty-message">${escapeHTML(t("noSteps"))}</p>`;

        $("currentStepLabel").textContent =
            t("step") + " 0";

        return;

    }

    if (reviewIndex >= steps.length) {
        reviewIndex = steps.length - 1;
    }

    steps.forEach((step, index) => {

        const item = document.createElement("div");

        item.className = "step-item";

        if (index === reviewIndex) {
            item.classList.add("active");
        }

        const number = document.createElement("span");
        number.className = "step-number";
        number.textContent = "#" + (index + 1);

        const exp = document.createElement("span");
        exp.className = "step-expression";
        exp.textContent = step.expression;

        const result = document.createElement("span");
        result.className = "step-result";
        result.textContent = formatNumber(step.result);

        item.append(number, exp, result);

        item.addEventListener("click", () => {

            stopAutoReview();

            reviewIndex = index;
            selectedStep = index;

            renderSteps();

            showStepOnDisplay(index);

        });

        stepList.appendChild(item);

    });

    $("currentStepLabel").textContent =
        t("step") + " " + (reviewIndex + 1);

    const activeItem = stepList.children[reviewIndex];

    if (activeItem) {
        activeItem.scrollIntoView({
            block: "nearest"
        });
    }

}


function showStepOnDisplay(index) {

    if (!steps[index]) return;

    const step = steps[index];

    expressionDisplay.textContent = step.expression + " =";

    showResult(step.result);

}


function moveReview(direction) {

    if (!steps.length) {
        setMessage("noReviewSteps");
        return;
    }

    reviewIndex += direction;

    reviewIndex = Math.max(
        0,
        Math.min(steps.length - 1, reviewIndex)
    );

    selectedStep = reviewIndex;

    renderSteps();

    showStepOnDisplay(reviewIndex);

}


function startAutoReview() {

    if (!steps.length) {
        setMessage("noReviewSteps");
        return;
    }

    if (reviewTimer) {
        stopAutoReview();
        return;
    }

    if (reviewIndex >= steps.length - 1) {
        reviewIndex = 0;
    }

    $("autoReviewButton").querySelector("span:first-child")
        .textContent = "Ⅱ";

    $("autoReviewButton").querySelector("span:last-child")
        .textContent = t("pause");

    setMessage("reviewStarted");

    reviewTimer = setInterval(() => {

        if (reviewIndex < steps.length - 1) {

            moveReview(1);

        } else {

            stopAutoReview();

        }

    }, 1200);

}


function stopAutoReview() {

    if (reviewTimer) {
        clearInterval(reviewTimer);
        reviewTimer = null;
    }

    $("autoReviewButton").querySelector("span:first-child")
        .textContent = "▶";

    $("autoReviewButton").querySelector("span:last-child")
        .textContent = t("autoReview");

}


function editSelectedStep() {

    if (selectedStep < 0 || !steps[selectedStep]) {

        selectedStep = reviewIndex;

    }

    if (!steps[selectedStep]) {
        setMessage("selectStep");
        return;
    }

    const oldStep = steps[selectedStep];

    const corrected = prompt(
        t("editPrompt"),
        oldStep.expression
    );

    if (corrected === null) return;

    if (!corrected.trim()) {
        setMessage("emptyInput");
        return;
    }

    try {

        const newSteps = steps.slice(0, selectedStep);

        let previousAnswer = selectedStep > 0
            ? newSteps[selectedStep - 1].result
            : 0;

        const updatedSteps = [];

        for (
            let index = selectedStep;
            index < steps.length;
            index++
        ) {

            const currentExpression = index === selectedStep
                ? corrected.trim()
                : steps[index].expression;

            const result = calculateExpression(
                currentExpression,
                previousAnswer
            );

            updatedSteps.push({

                ...steps[index],
                expression: currentExpression,
                result: result,
                timestamp: new Date().toISOString()

            });

            previousAnswer = result;

        }

        steps = newSteps.concat(updatedSteps);

        lastAnswer = steps[steps.length - 1].result;

        saveSteps();

        reviewIndex = selectedStep;

        renderSteps();

        showStepOnDisplay(reviewIndex);

        setMessage("stepUpdated");

    }

    catch (error) {

        alert(t("invalidExpression"));

    }

}


/* =========================================================
   13. TAX AND MARKUP FUNCTIONS
========================================================= */

function getTaxRate() {

    const enteredRate = prompt(
        t("taxRatePrompt"),
        String(taxRate)
    );

    if (enteredRate === null) return null;

    const rate = Number(enteredRate);

    if (
        !Number.isFinite(rate) ||
        rate < 0 ||
        rate > 100
    ) {
        alert(t("decimalError"));
        return null;
    }

    taxRate = rate;

    saveData("bidyutCalculatorTaxRate", taxRate);

    return rate;

}


function applyTax(addTax) {

    const value = getCurrentValue();

    const rate = getTaxRate();

    if (rate === null) return;

    const result = addTax
        ? value * (1 + rate / 100)
        : value / (1 + rate / 100);

    expression = formatNumber(result);

    showResult(result);

    expressionDisplay.textContent =
        formatNumber(value) + (addTax ? " + TAX" : " − TAX");

    justCalculated = true;

    setMessage(addTax ? "taxApplied" : "taxRemoved");

}


function applyMarkup() {

    const value = getCurrentValue();

    const enteredRate = prompt(
        "Enter markup percentage:",
        "20"
    );

    if (enteredRate === null) return;

    const rate = Number(enteredRate);

    if (!Number.isFinite(rate)) {
        setMessage("invalidExpression");
        return;
    }

    const result = value * (1 + rate / 100);

    expression = formatNumber(result);

    showResult(result);

    expressionDisplay.textContent =
        formatNumber(value) + " + MU " + rate + "%";

    justCalculated = true;

    setMessage("markupApplied");

}


/* =========================================================
   14. THEME MANAGEMENT
========================================================= */

function applyTheme(theme) {

    document.body.classList.toggle(
        "light-theme",
        theme === "light"
    );

    $("themeToggle").textContent =
        theme === "light" ? "☾" : "☀";

    saveData("bidyutCalculatorTheme", theme);

}


function toggleTheme() {

    const isLight =
        document.body.classList.contains("light-theme");

    applyTheme(isLight ? "dark" : "light");

    setMessage("themeChanged");

}


/* =========================================================
   15. LANGUAGE MANAGEMENT
========================================================= */

function changeLanguage(language) {

    if (
        !window.TRANSLATIONS ||
        !window.TRANSLATIONS[language]
    ) {
        language = "en";
    }

    currentLanguage = language;

    if (typeof window.applyLanguage === "function") {
        window.applyLanguage(language);
    }

    renderSteps();
    renderHistory();

    updateAngleDisplay();

}


/* =========================================================
   16. ANGLE MODE
========================================================= */

function updateAngleDisplay() {
    $("angleMode").textContent = angleMode;
}

function toggleAngleMode() {

    angleMode = angleMode === "DEG"
        ? "RAD"
        : "DEG";

    updateAngleDisplay();

}


/* =========================================================
   17. SAFE HTML HELPER
========================================================= */

function escapeHTML(value) {

    return String(value).replace(/[&<>"']/g, character => {

        const entities = {

            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"

        };

        return entities[character];

    });

}


/* =========================================================
   18. BUTTON ACTION HANDLER
========================================================= */

function handleAction(action) {

    switch (action) {

        case "add":
            appendOperator("+");
            break;

        case "subtract":
            appendOperator("-");
            break;

        case "multiply":
            appendOperator("*");
            break;

        case "divide":
            appendOperator("/");
            break;

        case "equals":
            calculate();
            break;

        case "clearEntry":
            clearEntry();
            break;

        case "allClear":
            clearAll();
            break;

        case "backspace":
            clearEntry();
            break;

        case "sign":
            toggleSign();
            break;

        case "memoryClear":
            memoryClear();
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

        case "taxPlus":
            applyTax(true);
            break;

        case "taxMinus":
            applyTax(false);
            break;

        case "markup":
            applyMarkup();
            break;

        case "taxRate":
            getTaxRate();
            break;

        default:
            applyScientific(action);

    }

}


/* =========================================================
   19. BUTTON EVENT LISTENERS
========================================================= */

document.querySelectorAll("[data-value]").forEach(button => {

    button.addEventListener("click", () => {
        appendValue(button.dataset.value);
    });

});


document.querySelectorAll("[data-action]").forEach(button => {

    button.addEventListener("click", () => {
        handleAction(button.dataset.action);
    });

});


/* =========================================================
   20. REVIEW EVENT LISTENERS
========================================================= */

$("reviewButton").addEventListener("click", () => {

    $("stepReviewPanel").scrollIntoView({
        behavior: "smooth",
        block: "nearest"
    });

    if (steps.length) {
        reviewIndex = steps.length - 1;
        selectedStep = reviewIndex;
        renderSteps();
        showStepOnDisplay(reviewIndex);
    }

});


$("autoReviewButton").addEventListener(
    "click",
    startAutoReview
);


$("correctButton").addEventListener(
    "click",
    editSelectedStep
);


$("previousStepButton").addEventListener(
    "click",
    () => moveReview(-1)
);


$("nextStepButton").addEventListener(
    "click",
    () => moveReview(1)
);


$("editStepButton").addEventListener(
    "click",
    editSelectedStep
);


$("closeReviewButton").addEventListener("click", () => {

    $("stepReviewPanel").style.display = "none";

});


$("clearHistoryButton").addEventListener(
    "click",
    clearHistory
);


/* =========================================================
   21. THEME AND LANGUAGE LISTENERS
========================================================= */

$("themeToggle").addEventListener(
    "click",
    toggleTheme
);


$("languageSelect").addEventListener("change", event => {

    changeLanguage(event.target.value);

});


$("angleToggle").addEventListener(
    "click",
    toggleAngleMode
);


/* =========================================================
   22. KEYBOARD SUPPORT
========================================================= */

document.addEventListener("keydown", event => {

    if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement
    ) {
        return;
    }

    const key = event.key;

    if (/^[0-9.]$/.test(key)) {

        event.preventDefault();
        appendValue(key);
        return;

    }

    if (["+", "-", "*", "/", "^"].includes(key)) {

        event.preventDefault();
        appendOperator(key);
        return;

    }

    if (key === "Enter" || key === "=") {

        event.preventDefault();
        calculate();
        return;

    }

    if (key === "Backspace") {

        event.preventDefault();
        clearEntry();
        return;

    }

    if (key === "Escape") {

        event.preventDefault();
        clearAll();
        return;

    }

    if (key === "(" || key === ")") {

        event.preventDefault();
        appendValue(key);
        return;

    }

    if (key === "%") {

        event.preventDefault();
        applyScientific("percent");
        return;

    }

});


/* =========================================================
   23. DISPLAY COPY SUPPORT
========================================================= */

display.addEventListener("click", async () => {

    try {

        await navigator.clipboard.writeText(
            display.textContent
        );

        setMessage("copied");

    }

    catch (error) {

        console.warn("Clipboard access unavailable.", error);

    }

});


/* =========================================================
   24. INITIALIZATION
========================================================= */

function initializeCalculator() {

    steps = loadData(
        "bidyutCalculatorSteps",
        []
    );

    history = loadData(
        "bidyutCalculatorHistory",
        []
    );

    if (!Array.isArray(steps)) steps = [];
    if (!Array.isArray(history)) history = [];

    steps = steps.slice(-MAX_STEPS);
    history = history.slice(0, MAX_HISTORY);

    taxRate = loadData(
        "bidyutCalculatorTaxRate",
        18
    );

    const savedTheme = loadData(
        "bidyutCalculatorTheme",
        "dark"
    );

    const savedLanguage = loadData(
        "bidyutCalculatorLanguage",
        "en"
    );

    const savedMemory = loadData(
        "bidyutCalculatorMemory",
        null
    );

    if (
        savedMemory &&
        Number.isFinite(savedMemory.value)
    ) {

        memory = savedMemory.value;
        hasMemory = true;

    }

    updateMemoryIndicator();

    applyTheme(savedTheme);

    currentLanguage =
        window.TRANSLATIONS &&
        window.TRANSLATIONS[savedLanguage]
            ? savedLanguage
            : "en";

    if (typeof window.applyLanguage === "function") {
        window.applyLanguage(currentLanguage);
    }

    renderSteps();
    renderHistory();

    updateAngleDisplay();

    $("currentYear").textContent =
        new Date().getFullYear();

    setMessage("welcome");

}


/* =========================================================
   25. SAVE MEMORY WHEN CHANGED
========================================================= */

const originalMemoryClear = memoryClear;

memoryClear = function () {

    originalMemoryClear();

    saveData("bidyutCalculatorMemory", null);

};


const originalMemoryAdd = memoryAdd;

memoryAdd = function () {

    originalMemoryAdd();

    saveData("bidyutCalculatorMemory", {
        value: memory
    });

};


const originalMemorySubtract = memorySubtract;

memorySubtract = function () {

    originalMemorySubtract();

    saveData("bidyutCalculatorMemory", {
        value: memory
    });

};


initializeCalculator();

console.log("BIDYUT CALCULATOR initialized successfully.");
