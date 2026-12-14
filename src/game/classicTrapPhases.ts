import { SNAKE_SETTINGS } from '../settings/snake';
import { inTrapRange, trapPhase, type Cell, type TrapPhase } from './trapCycle';

const directions = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
const key = ({ x, y }: Cell) => `${x},${y}`;

function safeMoves(head: Cell, direction: Cell, blocked: Set<string>): number {
  return directions.filter(step => {
    if (step.x === -direction.x && step.y === -direction.y) return false;
    const next = { x: head.x + step.x, y: head.y + step.y };
    return next.x >= 0 && next.x < SNAKE_SETTINGS.columns && next.y >= 0 && next.y < SNAKE_SETTINGS.rows
      && !blocked.has(key(next));
  }).length;
}

export function classicTrapPhases(time: number, traps: readonly Cell[], snake: readonly Cell[], direction: Cell): TrapPhase[] {
  const phases = traps.map((trap, index) => snake.some(segment => inTrapRange(segment, trap))
    ? 'safe' : trapPhase(time, index % 2));

  // The tail moves away on the next non-growing step, so its cell is a legal exit.
  const blocked = new Set(snake.slice(1, -1).map(key));
  for (let index = 0; index < traps.length; index++) {
    if (phases[index] !== 'active') continue;
    const trap = traps[index];
    const zone = [trap, ...directions.map(direction => ({ x: trap.x + direction.x, y: trap.y + direction.y }))];
    const withTrap = new Set(blocked);
    zone.forEach(cell => withTrap.add(key(cell)));
    if (safeMoves(snake[0], direction, blocked) > 0 && safeMoves(snake[0], direction, withTrap) === 0) {
      phases[index] = 'safe';
    } else {
      zone.forEach(cell => blocked.add(key(cell)));
    }
  }
  return phases;
}
