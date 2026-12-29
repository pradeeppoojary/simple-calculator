(function () {
  "use strict";

  const MAX_INPUT_DIGITS = 20;
  const MAX_DIV_DECIMALS = 12;
  const ERROR_DIV_BY_ZERO = "Cannot divide by 0";

  /**
   * Parse a decimal string into an exact BigInt representation.
   * Example: "-12.340" -> { value: -12340n, scale: 3 }
   */
  function parseDecimal(raw) {
    const trimmed = String(raw).trim();
    if (!/^-?\d*(\.\d*)?$/.test(trimmed) || trimmed === "" || trimmed === "-" || trimmed === "." || trimmed === "-.") {
      return { value: 0n, scale: 0 };
    }

    const negative = trimmed.startsWith("-");
    const unsigned = negative ? trimmed.slice(1) : trimmed;
    const parts = unsigned.split(".");
    const intPart = parts[0] || "0";
    const fracPart = parts[1] || "";

    const digits = intPart + fracPart;
    const magnitude = BigInt(digits || "0");
    return {
      value: negative ? -magnitude : magnitude,
      scale: fracPart.length,
    };
  }

  /**
   * Format an exact BigInt + decimal scale back into a clean decimal string.
   * Strips trailing fractional zeros and normalizes "-0" to "0".
   */
  function formatDecimal(value, scale) {
    if (value === 0n) {
      return "0";
    }

    const negative = value < 0n;
    const absDigits = (negative ? -value : value).toString();

    let result;
    if (scale === 0) {
      result = absDigits;
    } else if (absDigits.length <= scale) {
      result = "0." + "0".repeat(scale - absDigits.length) + absDigits;
    } else {
      const splitIndex = absDigits.length - scale;
      result = absDigits.slice(0, splitIndex) + "." + absDigits.slice(splitIndex);
    }

    if (result.includes(".")) {
      result = result.replace(/0+$/, "").replace(/\.$/, "");
    }

    return negative ? "-" + result : result;
  }

  /**
   * Exact decimal arithmetic (+, -, *, /) using BigInt scaling.
   * Prevents IEEE 754 drift (e.g., 0.1 + 0.2 === "0.3", 0.1 * 0.2 === "0.02", 0.3 / 0.1 === "3").
   * Division computes up to MAX_DIV_DECIMALS fractional digits with half-up rounding.
   */
  function calculateExact(leftStr, rightStr, operator) {
    const left = parseDecimal(leftStr);
    const right = parseDecimal(rightStr);

    if (operator === "+" || operator === "-") {
      const targetScale = Math.max(left.scale, right.scale);
      const leftScaled = left.value * 10n ** BigInt(targetScale - left.scale);
      const rightScaled = right.value * 10n ** BigInt(targetScale - right.scale);
      const total = operator === "+" ? leftScaled + rightScaled : leftScaled - rightScaled;
      return { value: formatDecimal(total, targetScale) };
    }

    if (operator === "*") {
      const product = left.value * right.value;
      return { value: formatDecimal(product, left.scale + right.scale) };
    }

    if (operator === "/") {
      if (right.value === 0n) {
        return { error: ERROR_DIV_BY_ZERO };
      }

      const negative = (left.value < 0n) !== (right.value < 0n);
      let absNum = left.value < 0n ? -left.value : left.value;
      let absDen = right.value < 0n ? -right.value : right.value;
      const numExp = right.scale + MAX_DIV_DECIMALS - left.scale;

      if (numExp >= 0) {
        absNum *= 10n ** BigInt(numExp);
      } else {
        absDen *= 10n ** BigInt(-numExp);
      }

      let quotient = absNum / absDen;
      const remainder = absNum % absDen;
      if (remainder * 2n >= absDen) {
        quotient += 1n;
      }

      const signed = negative && quotient !== 0n ? -quotient : quotient;
      return { value: formatDecimal(signed, MAX_DIV_DECIMALS) };
    }

    return { value: normalizeOperand(rightStr) };
  }

  function normalizeOperand(value) {
    const parsed = parseDecimal(value);
    return formatDecimal(parsed.value, parsed.scale);
  }

  function displayOperator(op) {
    if (op === "-") return "\u2212";
    if (op === "*") return "\u00d7";
    if (op === "/") return "\u00f7";
    return "+";
  }

  function formatForDisplay(valueStr) {
    return valueStr.replace("-", "\u2212");
  }

  function countDigits(valueStr) {
    return valueStr.replace(/[-.]/g, "").length;
  }

  const expressionEl = document.getElementById("expression");
  const currentValueEl = document.getElementById("current-value");
  const keypadEl = document.querySelector(".keypad");
  const operatorButtons = Array.from(document.querySelectorAll("[data-operator]"));

  const state = {
    current: "0",
    previous: null,
    operator: null,
    waitingForNext: false,
    justEvaluated: false,
    isError: false,
    lastOperator: null,
    lastOperand: null,
    expressionText: "",
  };

  function updateDisplay() {
    expressionEl.textContent = state.expressionText;
    const displayText = state.isError ? state.current : formatForDisplay(state.current);
    currentValueEl.textContent = displayText;

    const len = displayText.length;
    currentValueEl.classList.remove("is-medium", "is-small", "is-xsmall", "is-error");
    if (state.isError) {
      currentValueEl.classList.add("is-error");
    } else if (len > 18) {
      currentValueEl.classList.add("is-xsmall");
    } else if (len > 13) {
      currentValueEl.classList.add("is-small");
    } else if (len > 10) {
      currentValueEl.classList.add("is-medium");
    }

    currentValueEl.scrollLeft = currentValueEl.scrollWidth;
    expressionEl.scrollLeft = expressionEl.scrollWidth;

    operatorButtons.forEach((btn) => {
      const isActive = state.waitingForNext && state.operator === btn.dataset.operator;
      btn.classList.toggle("is-active", isActive);
    });
  }

  function setError(message, exprText) {
    state.current = message;
    state.previous = null;
    state.operator = null;
    state.waitingForNext = false;
    state.justEvaluated = true;
    state.isError = true;
    state.lastOperator = null;
    state.lastOperand = null;
    state.expressionText = exprText;
    updateDisplay();
  }

  function inputDigit(digit) {
    if (state.isError) {
      state.current = digit;
      state.expressionText = "";
      state.isError = false;
      state.justEvaluated = false;
      updateDisplay();
      return;
    }

    if (state.waitingForNext) {
      state.current = digit;
      state.waitingForNext = false;
      state.justEvaluated = false;
    } else if (state.justEvaluated) {
      state.current = digit;
      state.expressionText = "";
      state.lastOperator = null;
      state.lastOperand = null;
      state.justEvaluated = false;
    } else if (state.current === "0") {
      state.current = digit;
    } else if (countDigits(state.current) < MAX_INPUT_DIGITS) {
      state.current += digit;
    }

    updateDisplay();
  }

  function inputDecimal() {
    if (state.isError) {
      state.current = "0.";
      state.expressionText = "";
      state.isError = false;
      state.justEvaluated = false;
      updateDisplay();
      return;
    }

    if (state.waitingForNext) {
      state.current = "0.";
      state.waitingForNext = false;
      state.justEvaluated = false;
    } else if (state.justEvaluated) {
      state.current = "0.";
      state.expressionText = "";
      state.lastOperator = null;
      state.lastOperand = null;
      state.justEvaluated = false;
    } else if (!state.current.includes(".")) {
      state.current += ".";
    }

    updateDisplay();
  }

  function inputOperator(nextOp) {
    if (state.isError) {
      clearAll();
      return;
    }

    if (state.operator !== null && state.waitingForNext) {
      state.operator = nextOp;
      state.expressionText = `${formatForDisplay(state.previous)} ${displayOperator(nextOp)}`;
      updateDisplay();
      return;
    }

    const currentNormalized = normalizeOperand(state.current);

    if (state.previous === null) {
      state.previous = currentNormalized;
    } else if (state.operator !== null) {
      const result = calculateExact(state.previous, currentNormalized, state.operator);
      if (result.error) {
        setError(
          result.error,
          `${formatForDisplay(state.previous)} ${displayOperator(state.operator)} ${formatForDisplay(currentNormalized)} =`
        );
        return;
      }
      state.previous = result.value;
      state.current = result.value;
    }

    state.operator = nextOp;
    state.waitingForNext = true;
    state.justEvaluated = false;
    state.lastOperator = null;
    state.lastOperand = null;
    state.expressionText = `${formatForDisplay(state.previous)} ${displayOperator(nextOp)}`;

    updateDisplay();
  }

  function evaluate() {
    if (state.isError) {
      clearAll();
      return;
    }

    if (state.operator !== null && state.previous !== null) {
      const left = state.previous;
      const right = state.waitingForNext ? left : normalizeOperand(state.current);
      const op = state.operator;
      const exprText = `${formatForDisplay(left)} ${displayOperator(op)} ${formatForDisplay(right)} =`;
      const result = calculateExact(left, right, op);

      if (result.error) {
        setError(result.error, exprText);
        return;
      }

      state.expressionText = exprText;
      state.current = result.value;
      state.previous = null;
      state.operator = null;
      state.waitingForNext = false;
      state.justEvaluated = true;
      state.lastOperator = op;
      state.lastOperand = right;
      updateDisplay();
      return;
    }

    if (state.justEvaluated && state.lastOperator !== null && state.lastOperand !== null) {
      const left = state.current;
      const right = state.lastOperand;
      const op = state.lastOperator;
      const exprText = `${formatForDisplay(left)} ${displayOperator(op)} ${formatForDisplay(right)} =`;
      const result = calculateExact(left, right, op);

      if (result.error) {
        setError(result.error, exprText);
        return;
      }

      state.expressionText = exprText;
      state.current = result.value;
      updateDisplay();
      return;
    }

    const normalized = normalizeOperand(state.current);
    state.current = normalized;
    state.expressionText = `${formatForDisplay(normalized)} =`;
    state.justEvaluated = true;
    updateDisplay();
  }

  function clearAll() {
    state.current = "0";
    state.previous = null;
    state.operator = null;
    state.waitingForNext = false;
    state.justEvaluated = false;
    state.isError = false;
    state.lastOperator = null;
    state.lastOperand = null;
    state.expressionText = "";
    updateDisplay();
  }

  function backspace() {
    if (state.isError) {
      clearAll();
      return;
    }

    if (state.waitingForNext && state.previous !== null) {
      state.current = state.previous;
      state.previous = null;
      state.operator = null;
      state.waitingForNext = false;
      state.expressionText = "";
      updateDisplay();
      return;
    }

    if (state.justEvaluated) {
      state.expressionText = "";
      state.justEvaluated = false;
      state.lastOperator = null;
      state.lastOperand = null;
    }

    const shortened = state.current.slice(0, -1);
    if (shortened === "" || shortened === "-") {
      state.current = "0";
    } else {
      state.current = shortened;
    }

    updateDisplay();
  }

  function flashButton(keyValue) {
    const selector = `[data-key="${keyValue}"]`;
    const button = keypadEl.querySelector(selector);
    if (!button) {
      return;
    }
    button.classList.add("is-pressed");
    window.setTimeout(() => {
      button.classList.remove("is-pressed");
    }, 110);
  }

  keypadEl.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) {
      return;
    }

    if (button.dataset.digit !== undefined) {
      inputDigit(button.dataset.digit);
    } else if (button.dataset.operator !== undefined) {
      inputOperator(button.dataset.operator);
    } else if (button.dataset.action === "decimal") {
      inputDecimal();
    } else if (button.dataset.action === "equals") {
      evaluate();
    } else if (button.dataset.action === "clear") {
      clearAll();
    } else if (button.dataset.action === "backspace") {
      backspace();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    const key = event.key;

    if (key >= "0" && key <= "9") {
      event.preventDefault();
      inputDigit(key);
      flashButton(key);
      return;
    }

    if (key === ".") {
      event.preventDefault();
      inputDecimal();
      flashButton(".");
      return;
    }

    if (key === "+" || key === "-" || key === "*" || key === "/") {
      event.preventDefault();
      inputOperator(key);
      flashButton(key);
      return;
    }

    if (key === "Enter" || key === "=") {
      event.preventDefault();
      evaluate();
      flashButton("Enter");
      return;
    }

    if (key === "Backspace") {
      event.preventDefault();
      backspace();
      flashButton("Backspace");
      return;
    }

    if (key === "Escape") {
      event.preventDefault();
      clearAll();
      flashButton("Escape");
    }
  });

  updateDisplay();
})();
