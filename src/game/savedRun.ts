import { BATTLE, type LevelId } from '../settings/battle';
import type { BattleState } from './BattleLevel';
import { TIME_SLOW } from '../settings/abilities';
import type { TimeSlowState } from './TimeSlow';
import { TRAINING_SETTINGS } from '../settings/training';
import { SNAKE_SETTINGS } from '../settings/snake';
import type { TrainingStage } from './trainingProgress';
import type { TrapState } from './TrainingTrap';

type Cell = { x: number; y: number };
export type SavedRun = {
  level?: LevelId;
  battle?: BattleState;
  snake: Cell[];
  direction: Cell;
  apple: Cell | null;
  score: number;
  started: boolean;
  mob?: Cell;
  stage?: TrainingStage;
  charge?: number;
  dodges?: number;
  trap?: TrapState | null;
  intro?: boolean;
  slow?: TimeSlowState;
  slowPassed?: number;
  finishSurvivalTime?: number;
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
    || run.score < 0 || run.score > (run.level === 2 ? SNAKE_SETTINGS.columns * SNAKE_SETTINGS.rows - SNAKE_SETTINGS.startingLength : SNAKE_SETTINGS.applesToCharge)
    || !Array.isArray(run.snake) || run.snake.length !== SNAKE_SETTINGS.startingLength + run.score
    || !run.snake.every(isCell)) return false;
  if (run.slow !== undefined && (!run.slow || typeof run.slow !== 'object'
    || !Number.isFinite(run.slow.remaining) || !Number.isFinite(run.slow.cooldown)
    || run.slow.remaining < 0 || run.slow.remaining > TIME_SLOW.durationMs
    || run.slow.cooldown < 0 || run.slow.cooldown > TIME_SLOW.cooldownMs
    || (run.slow.remaining > 0 && Math.abs(run.slow.cooldown - run.slow.remaining - (TIME_SLOW.cooldownMs - TIME_SLOW.durationMs)) > .01))) return false;
  const cells = new Set(run.snake.map(cell => `${cell.x},${cell.y}`));
  if (cells.size !== run.snake.length) return false;
  if (run.snake.some((cell, index) => index > 0
    && Math.abs(cell.x - run.snake[index - 1].x) + Math.abs(cell.y - run.snake[index - 1].y) !== 1)) return false;
  const [head, neck] = run.snake;
  if (!run.direction || run.direction.x !== head.x - neck.x || run.direction.y !== head.y - neck.y) return false;
  if (run.level !== undefined && run.level !== 1 && run.level !== 2) return false;
  if (run.level === 2) {
    if (run.stage !== 1 || run.dodges || run.slowPassed || run.finishSurvivalTime) return false;
    if (!Number.isInteger(run.charge) || run.charge! < 0 || run.charge! > SNAKE_SETTINGS.applesToCharge) return false;
    const battle = run.battle;
    if (!battle || !Array.isArray(battle.patrols) || battle.patrols.length !== BATTLE.routes.length
      || !Number.isFinite(battle.trapCooldown) || battle.trapCooldown < 0 || battle.trapCooldown > BATTLE.trapIntervalMs
      || !Number.isSafeInteger(battle.trapCount) || battle.trapCount < 0) return false;
    if (battle.patrols.some((p,i) => !p || !Number.isInteger(p.index) || p.index < 0 || p.index >= BATTLE.routes[i].length
      || !Number.isFinite(p.elapsed) || p.elapsed < 0 || p.elapsed >= BATTLE.patrolStepMs || typeof p.dead !== 'boolean')) return false;
    if (battle.patrols.every(p => p.dead)) return false;
    const occupied = (cell: Cell) => cells.has(`${cell.x},${cell.y}`) || battle.patrols.some((p,i) => !p.dead && BATTLE.routes[i][p.index].x === cell.x && BATTLE.routes[i][p.index].y === cell.y);
    if (run.trap != null) {
      const t = run.trap;
      if (!isCell(t.cell) || occupied(t.cell) || ![0,1,2].includes(t.kind) || !Number.isInteger(t.age) || t.age < 0 || t.age > 8
        || typeof t.turned !== 'boolean' || !t.approach || !Number.isInteger(t.approach.x) || !Number.isInteger(t.approach.y)
        || Math.abs(t.approach.x)+Math.abs(t.approach.y)!==1 || run.apple !== null) return false;
    }
    if (!run.started) return run.apple === null && !run.trap;
    return !!run.trap || (isCell(run.apple) && !occupied(run.apple));
  }
  const stage = run.stage ?? (run.score >= TRAINING_SETTINGS.firstStageApples ? 2 : 1);
  if (![1,2,3,4].includes(stage)) return false;
  if (stage >= 3 && run.score !== SNAKE_SETTINGS.applesToCharge) return false;
  if (stage === 2 && run.score < TRAINING_SETTINGS.firstStageApples) return false;
  if (run.slowPassed !== undefined && (!Number.isInteger(run.slowPassed) || run.slowPassed < 0
    || run.slowPassed > TRAINING_SETTINGS.slowPassage.length || (stage !== 4 && run.slowPassed !== 0))) return false;
  if (run.finishSurvivalTime !== undefined && (!Number.isFinite(run.finishSurvivalTime)
    || run.finishSurvivalTime < 0 || run.finishSurvivalTime >= TRAINING_SETTINGS.finishSurvivalMs
    || (run.finishSurvivalTime > 0 && (stage !== 4 || run.slowPassed !== TRAINING_SETTINGS.slowPassage.length)))) return false;
  if (run.charge !== undefined && (!Number.isInteger(run.charge) || run.charge < 0 || run.charge > SNAKE_SETTINGS.applesToCharge)) return false;
  if (run.dodges !== undefined && (!Number.isInteger(run.dodges) || run.dodges < 0 || run.dodges > 2)) return false;
  if (run.intro !== undefined && typeof run.intro !== 'boolean') return false;
  if (run.stage !== undefined) {
    if (stage === 1 && run.score >= TRAINING_SETTINGS.firstStageApples) return false;
    if (run.charge !== (stage === 2 ? run.score : 0)) return false;
    if (stage !== 3 && (run.dodges || run.trap)) return false;
  }
  if (run.trap !== undefined && run.trap !== null && typeof run.trap !== 'object') return false;
  if (run.trap) {
    const trap = run.trap;
    if (stage !== 3 || !isCell(trap.cell) || cells.has(`${trap.cell.x},${trap.cell.y}`) || ![0,1,2].includes(trap.kind)
      || !Number.isInteger(trap.age) || trap.age < 0 || trap.age > 8 || typeof trap.turned !== 'boolean'
      || !trap.approach || !Number.isInteger(trap.approach.x) || !Number.isInteger(trap.approach.y)
      || Math.abs(trap.approach.x) + Math.abs(trap.approach.y) !== 1 || run.apple !== null) return false;
  }
  if (run.mob !== undefined && (!isCell(run.mob) || cells.has(`${run.mob.x},${run.mob.y}`)
    || (run.apple !== null && run.apple?.x === run.mob.x && run.apple?.y === run.mob.y))) return false;
  if (run.stage !== undefined) {
    if (!run.started) return run.apple === null && !run.trap;
    if (stage === 2 && run.score === SNAKE_SETTINGS.applesToCharge) return run.apple === null && !run.trap;
    if (stage === 4) return run.apple === null && !run.trap;
    if (stage === 3 && run.trap) return true;
    return isCell(run.apple) && !cells.has(`${run.apple.x},${run.apple.y}`);
  }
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
