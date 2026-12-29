# Simple Calculator

A clean, minimalist calculator built with vanilla HTML, CSS, and JavaScript.

## Features

- **Basic operations**: Addition (`+`), subtraction (`−`), multiplication (`×`), and division (`÷`)
- **Exact decimal math**: Uses `BigInt` scaling so calculations like `0.1 + 0.2 = 0.3`, `0.1 × 0.2 = 0.02`, and `0.3 ÷ 0.1 = 3` avoid floating-point rounding errors (division displays up to 12 decimal places with half-up rounding)
- **Division-by-zero handling**: Displays `Cannot divide by 0` and resets cleanly on the next input
- **Full keyboard support**: `0`–`9`, `.`, `+`, `-`, `*`, `/`, `Enter` / `=`, `Backspace`, and `Escape`
- **Clean, responsive UI**: Centered card layout with tabular numerals, auto-scaling display text, operator highlighting, and pressed-key feedback

## Usage

Open `index.html` in any modern browser, or serve the folder with any static HTTP server.
