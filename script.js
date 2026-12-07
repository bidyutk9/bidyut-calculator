
function allClear() {
  // Clear the current number and calculation.
  entry = "0";
  entryReady = true;

  operands = [];
  operators = [];

  justEvaluated = false;
  lastOperator = null;
  lastOperand = null;

  // Clear calculator memory (M).
  memory = 0;
  localStorage.setItem("bidyutMemory", "0");

  // Clear saved calculation review records.
  // This prevents the arrow buttons from reopening old numbers.
  reviewRecords = [];
  localStorage.setItem(
    "bidyutReviewRecords",
    JSON.stringify([])
  );

  // Reset review state.
  currentReview = null;
  reviewingDraft = false;
  draftIncludesEntry = false;
  draftEntrySnapshot = "0";
  draftEntryReadySnapshot = true;
  reviewIndex = 0;

  // Stop automatic review if it is running.
  if (autoReviewTimer) {
    clearInterval(autoReviewTimer);
    autoReviewTimer = null;
  }

  // Close the review panel.
  const panel = $("stepReviewPanel");

  if (panel) {
    panel.classList.add("hidden-panel");
  }

  // Clear the old review display.
  const stepList = $("stepList");
  if (stepList) {
    stepList.textContent = "";
  }

  const stepCount = $("stepCount");
  if (stepCount) {
    stepCount.textContent = "";
  }

  const currentStepLabel = $("currentStepLabel");
  if (currentStepLabel) {
    currentStepLabel.textContent = "";
  }

  // Reset serial number and display.
  updateSerialNumber(1);
  showMessage();
  updateDisplay();
}
