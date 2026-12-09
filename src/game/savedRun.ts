import { SNAKE_SETTINGS } from '../settings/snake';

type Cell = { x: number; y: number };
export type SavedRun = {
  snake: Cell[];
  direction: Cell;
  apple: Cell | null;
  score: number;
  started: boolean;
  mob?: Cell;
};

const KEY = 'mega-snake-run-v1';

function isCell(value: unknown): value is Cell {
  if (!value || typeof value !== 'object') return false;
  const cell = value as Cell;
  return Number.isInteger(cell.x) && Number.isInteger(cell.y)
    && cell.x >= 0 && cell.x < SNAKE_SETTINGS.columns
    && cell.y >= 0 && cell.y < SNAKE_SETTINGS.rows;
}

function isSavedRun(value: unknown): value is SavedRun {
  if (!value || typeof value !== 'object') return false;
  const run = value as SavedRun;
  if (typeof run.started !== 'boolean' || !Number.isInteger(run.score)
    || run.score < 0 || run.score > SNAKE_SETTINGS.applesToCharge
    || !Array.isArray(run.snake) || run.snake.length !== SNAKE_SETTINGS.startingLength + run.score
    || !run.snake.every(isCell)) return false;
  const cells = new Set(run.snake.map(cell => `${cell.x},${cell.y}`));
  if (cells.size !== run.snake.length) return false;
  if (run.snake.some((cell, index) => index > 0
    && Math.abs(cell.x - run.snake[index - 1].x) + Math.abs(cell.y - run.snake[index - 1].y) !== 1)) return false;
  const [head, neck] = run.snake;
  if (!run.direction || run.direction.x !== head.x - neck.x || run.direction.y !== head.y - neck.y) return false;
  if (run.mob !== undefined && (!isCell(run.mob) || cells.has(`${run.mob.x},${run.mob.y}`)
    || (run.apple !== null && run.apple?.x === run.mob.x && run.apple?.y === run.mob.y))) return false;
  return run.started
    ? run.score === SNAKE_SETTINGS.applesToCharge
      ? run.apple === null
      : isCell(run.apple) && !cells.has(`${run.apple.x},${run.apple.y}`)
    : run.score === 0 && run.apple === null;
}

export function loadRun(): SavedRun | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return isSavedRun(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveRun(run: SavedRun | null): void {
  try {
    if (run) localStorage.setItem(KEY, JSON.stringify(run));
    else localStorage.removeItem(KEY);
  } catch {
    // When storage is unavailable, pausing still works within this tab.
  }
}
