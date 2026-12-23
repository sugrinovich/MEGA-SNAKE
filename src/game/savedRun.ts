import { METEORS } from '../settings/meteors';
import { cycleMs, type Shower } from './meteors';
import { GAUNTLET } from '../settings/gauntlet';
import { BATTLE, type LevelId } from '../settings/battle';
import type { BattleState } from './BattleLevel';
import { TIME_SLOW } from '../settings/abilities';
import type { TimeSlowState } from './TimeSlow';
import { TRAINING_SETTINGS } from '../settings/training';
import { SNAKE_SETTINGS } from '../settings/snake';
import type { TrainingStage } from './trainingProgress';

type Cell = { x: number; y: number };
export type SavedRun = {
  runId?: string;
  activeMs?: number;
  level?: LevelId;
  shower?: Shower;
  reverseSteps?: number;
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
  trapTime?: number;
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
  if (run.runId !== undefined && (typeof run.runId !== 'string' || run.runId.length > 100)) return false;
  if (run.activeMs !== undefined && (!Number.isFinite(run.activeMs) || run.activeMs < 0)) return false;
  const maxScore = run.level === 4 || run.level === 5 ? METEORS.appleGoal - 1
    : run.level === 3 ? GAUNTLET.appleGoal - 1
    : run.level === 2 ? BATTLE.columns * SNAKE_SETTINGS.rows - SNAKE_SETTINGS.startingLength
    : SNAKE_SETTINGS.applesToCharge;
  if (typeof run.started !== 'boolean' || !Number.isInteger(run.score)
    || run.score < 0 || run.score > maxScore
    || !Array.isArray(run.snake) || run.snake.length !== Math.min(SNAKE_SETTINGS.maxLength,SNAKE_SETTINGS.startingLength + run.score)
    || !run.snake.every(isCell)) return false;
  const slowDuration = run.level !== 2 && run.stage === 4 ? TIME_SLOW.trainingDurationMs : TIME_SLOW.durationMs;
  if (run.slow !== undefined && (!run.slow || typeof run.slow !== 'object'
    || !Number.isFinite(run.slow.remaining) || !Number.isFinite(run.slow.cooldown)
    || run.slow.remaining < 0 || run.slow.remaining > slowDuration
    || run.slow.cooldown < 0 || run.slow.cooldown > TIME_SLOW.cooldownMs
    || (run.slow.remaining > 0 && Math.abs(run.slow.cooldown - run.slow.remaining - (TIME_SLOW.cooldownMs - slowDuration)) > .01))) return false;
  if (run.trapTime !== undefined && (!Number.isFinite(run.trapTime) || run.trapTime < 0 || run.trapTime > Number.MAX_SAFE_INTEGER)) return false;
  const cells = new Set(run.snake.map(cell => `${cell.x},${cell.y}`));
  if (cells.size !== run.snake.length) return false;
  if (run.snake.some((cell, index) => index > 0
    && Math.abs(cell.x - run.snake[index - 1].x) + Math.abs(cell.y - run.snake[index - 1].y) !== 1)) return false;
  const [head, neck] = run.snake;
  if (!run.direction || run.direction.x !== head.x - neck.x || run.direction.y !== head.y - neck.y) return false;
  if (run.level !== undefined && run.level !== 1 && run.level !== 2 && run.level !== 3 && run.level !== 4 && run.level !== 5) return false;
  if (run.level === 5 && (!Number.isInteger(run.reverseSteps) || run.reverseSteps === undefined
    || run.reverseSteps < 1 || run.reverseSteps > METEORS.reverseMaxSteps)) return false;
  if (run.shower !== undefined && ((run.level !== 4 && run.level !== 5) || !run.shower || !Number.isFinite(run.shower.elapsed)
    || run.shower.elapsed < 0 || run.shower.elapsed >= cycleMs || !Array.isArray(run.shower.targets)
    || (run.shower.targets.length !== METEORS.count && run.shower.targets.length !== 2) || !run.shower.targets.every(isCell))) return false;
  if (run.level === 3 || run.level === 4 || run.level === 5) {
    const columns = run.level === 4 || run.level === 5 ? SNAKE_SETTINGS.columns : GAUNTLET.columns;
    if (run.stage !== 1 || run.battle || run.mob || run.charge !== 0 || run.dodges || run.slowPassed || run.finishSurvivalTime
      || run.snake.some(cell=>cell.x >= columns)) return false;
    return run.started ? isCell(run.apple) && run.apple.x < columns && !cells.has(`${run.apple.x},${run.apple.y}`) : run.apple === null;
  }
  if (run.level === 2) {
    if (run.snake.some(cell=>cell.x >= BATTLE.columns) || (run.apple && run.apple.x >= BATTLE.columns)) return false;
    if (run.stage !== 1 || run.dodges || run.slowPassed || run.finishSurvivalTime) return false;
    if (!Number.isInteger(run.charge) || run.charge! < 0 || run.charge! > SNAKE_SETTINGS.applesToCharge) return false;
    const battle = run.battle;
    if (!battle || !Array.isArray(battle.patrols) || battle.patrols.length !== BATTLE.routes.length) return false;
    if (battle.patrols.some((p,i) => !p || !Number.isInteger(p.index) || p.index < 0 || p.index >= BATTLE.routes[i].length
      || !Number.isFinite(p.elapsed) || p.elapsed < 0 || p.elapsed >= BATTLE.patrolStepMs || typeof p.dead !== 'boolean'
      || !Number.isFinite(p.emergence) || (p.emergence !== -1 && (p.emergence < 0 || p.emergence > BATTLE.emergenceMs))
      || (p.dead && p.emergence !== BATTLE.emergenceMs)
      || (i < BATTLE.waveSize && p.emergence !== BATTLE.emergenceMs)
      || (i >= BATTLE.waveSize && !battle.patrols.slice(0,BATTLE.waveSize).every(first=>first.dead) && p.emergence !== -1))) return false;
    const occupied = (cell: Cell) => cells.has(`${cell.x},${cell.y}`) || battle.patrols.some((p,i) => !p.dead && p.emergence >= 0 && BATTLE.routes[i][p.index].x === cell.x && BATTLE.routes[i][p.index].y === cell.y);
    if (!run.started) return run.apple === null;
    return isCell(run.apple) && !occupied(run.apple);

  }
  const stage = run.stage ?? (run.score >= TRAINING_SETTINGS.firstStageApples ? 2 : 1);
  if (![1,2,3,4].includes(stage)) return false;
  if (stage >= 3 && run.score !== SNAKE_SETTINGS.applesToCharge) return false;
  if (stage === 2 && run.score < TRAINING_SETTINGS.firstStageApples) return false;
  if (run.slowPassed !== undefined && (!Number.isInteger(run.slowPassed) || run.slowPassed < 0
    || run.slowPassed > TRAINING_SETTINGS.slowPassage.length || (stage !== 4 && run.slowPassed !== 0))) return false;
  if (run.finishSurvivalTime !== undefined && (!Number.isFinite(run.finishSurvivalTime)
    || run.finishSurvivalTime < 0 || run.finishSurvivalTime >= TRAINING_SETTINGS.finishSurvivalMs
    || (run.finishSurvivalTime > 0 && !((stage === 3 && run.dodges === TRAINING_SETTINGS.dodgesToWin) || (stage === 4 && run.slowPassed === TRAINING_SETTINGS.slowPassage.length))))) return false;
  if (run.charge !== undefined && (!Number.isInteger(run.charge) || run.charge < 0 || run.charge > SNAKE_SETTINGS.applesToCharge)) return false;
  if (run.dodges !== undefined && (!Number.isInteger(run.dodges) || run.dodges < 0 || run.dodges > TRAINING_SETTINGS.dodgesToWin)) return false;
  if (run.intro !== undefined && typeof run.intro !== 'boolean') return false;
  if (run.stage !== undefined) {
    if (stage === 1 && run.score >= TRAINING_SETTINGS.firstStageApples) return false;
    if (run.charge !== (stage === 2 ? run.score : 0)) return false;
    if (stage !== 3 && run.dodges) return false;
  }
  if (run.mob !== undefined && (!isCell(run.mob) || cells.has(`${run.mob.x},${run.mob.y}`)
    || (run.apple !== null && run.apple?.x === run.mob.x && run.apple?.y === run.mob.y))) return false;
  if (run.stage !== undefined) {
    if (!run.started) return run.apple === null;
    if (stage === 2 && run.score === SNAKE_SETTINGS.applesToCharge) return run.apple === null;
    if (stage >= 3) return run.apple === null;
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
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null') as (SavedRun & {trap?: {cell?: Cell}}) | null;
    // Old level-two attempts had three enemies and a wider arena; restart this level, retaining profile progress.
    if (value?.level === 2 && value.battle?.patrols?.length === 3) {
      const x=Math.floor(SNAKE_SETTINGS.columns/3), y=Math.floor(SNAKE_SETTINGS.rows/2);
      Object.assign(value, {snake:Array.from({length:SNAKE_SETTINGS.startingLength},(_,i)=>({x:x-i,y})),
        direction:{x:1,y:0}, apple:null, score:0, charge:0, started:false, intro:false,
        trapTime:0, slow:{remaining:0,cooldown:0},
        battle:{patrols:BATTLE.routes.map((_,i)=>({index:0,elapsed:0,dead:false,emergence:i<BATTLE.waveSize?BATTLE.emergenceMs:-1}))}});
    }
    if (value && value.trapTime === undefined) {
      // Old hazard lessons used different objectives/positions. Restart that checkpoint only.
      if (value.level !== 2 && (value.stage === 3 || value.stage === 4)) {
        const x = Math.floor(SNAKE_SETTINGS.columns / 3), y = Math.floor(SNAKE_SETTINGS.rows / 2);
        value.snake = Array.from({length: SNAKE_SETTINGS.startingLength + SNAKE_SETTINGS.applesToCharge}, (_,i) =>
          i <= x ? {x:x-i,y} : {x:i-x-1,y:y-1});
        Object.assign(value, {score:SNAKE_SETTINGS.applesToCharge, direction:{x:1,y:0}, apple:null, started:false, intro:true,
          charge:0, dodges:0, slowPassed:0, finishSurvivalTime:0, slow:{remaining:0,cooldown:0}});
      } else if (value.level === 2 && value.apple === null && isCell(value.trap?.cell)) {
        value.apple = value.trap!.cell!;
      }
      value.trapTime = 0;
      delete value.trap;
    }
    // Preserve attempts with an active effect from previous duration settings.
    if (value?.slow && value.slow.remaining > 0) {
      const duration = value.level !== 2 && value.stage === 4 ? TIME_SLOW.trainingDurationMs : TIME_SLOW.durationMs;
      const oldDuration = TIME_SLOW.cooldownMs - value.slow.cooldown + value.slow.remaining;
      if ([5000, TIME_SLOW.durationMs].includes(oldDuration) && oldDuration !== duration) {
        value.slow.remaining = Math.max(0,value.slow.remaining + duration - oldDuration);
      }
    }
    // Trim old unlimited growth without changing head position or score.
    if (value && Array.isArray(value.snake) && value.snake.length === SNAKE_SETTINGS.startingLength + value.score
      && value.snake.length > SNAKE_SETTINGS.maxLength) value.snake = value.snake.slice(0,SNAKE_SETTINGS.maxLength);
    // Older third-level attempts above the new target need one final apple.
    if (value?.level === 3 && value.score >= GAUNTLET.appleGoal && value.score < 50) value.score = GAUNTLET.appleGoal-1;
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
