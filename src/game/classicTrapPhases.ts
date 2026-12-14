import { SNAKE_SETTINGS } from '../settings/snake';
import { inTrapRange, trapPhase, type Cell, type TrapPhase } from './trapCycle';

const directions = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
const key = ({ x, y }: Cell) => `${x},${y}`;

function reachableCells(head: Cell, direction: Cell, blocked: Set<string>): Set<string> {
  const visited = new Set([key(head)]);
  const queue = [head];
  for (let index = 0; index < queue.length; index++) {
    for (const step of directions) {
      if (index === 0 && step.x === -direction.x && step.y === -direction.y) continue;
      const next = { x: queue[index].x + step.x, y: queue[index].y + step.y };
      const id = key(next);
      if (next.x < 0 || next.x >= SNAKE_SETTINGS.columns || next.y < 0 || next.y >= SNAKE_SETTINGS.rows
        || blocked.has(id) || visited.has(id)) continue;
      visited.add(id);
      queue.push(next);
    }
  }
  return visited;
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
    const zoneKeys = new Set(zone.map(key));
    const withTrap = new Set(blocked);
    zoneKeys.forEach(id => withTrap.add(id));
    const before = reachableCells(snake[0], direction, blocked);
    const after = reachableCells(snake[0], direction, withTrap);
    const cutsOffSafeArea = [...before].some(id => !zoneKeys.has(id) && !after.has(id));
    if (before.size > 1 && (after.size === 1 || cutsOffSafeArea)) {
      phases[index] = 'safe';
    } else {
      zoneKeys.forEach(id => blocked.add(id));
    }
  }
  return phases;
}
