export const SNAKE_SETTINGS = {
  columns: 28,
  rows: 16,
  sidePadding: 32,
  topPadding: 112,
  bottomPadding: 24,
  stepMs: 150,
  renderFps: 60,
  bodyWidth: 0.78,
  // Match visible widths: body alpha occupies 125/166, tail base 146/220.
  tailWidthCorrection: (125 / 166) / (146 / 220),
  startingLength: 3,
  applesToWin: 10,
} as const;
