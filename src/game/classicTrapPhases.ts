import { CLASSIC } from '../settings/classic';
import { SNAKE_SETTINGS } from '../settings/snake';
import { inTrapRange, trapPhase, type Cell, type TrapPhase } from './trapCycle';

const directions = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
const key = ({ x, y }: Cell) => `${x},${y}`;

function pathToApple(head: Cell, apple: Cell, blocked: Set<string>): boolean {
  const goal = key(apple);
  const visited = new Set([key(head)]);
  const queue = [head];
  for (let i = 0; i < queue.length; i++) {
    if (key(queue[i]) === goal) return true;
    for (const direction of directions) {
      const next = { x: queue[i].x + direction.x, y: queue[i].y + direction.y };
      const id = key(next);
      if (next.x >= 0 && next.x < SNAKE_SETTINGS.columns && next.y >= 0 && next.y < SNAKE_SETTINGS.rows
        && !blocked.has(id) && !visited.has(id)) {
        visited.add(id);
        queue.push(next);
      }
    }
  }
  return false;
}

export function classicTrapPhases(time: number, traps: readonly Cell[], snake: readonly Cell[], apple: Cell | null): TrapPhase[] {
  const phases = traps.map((trap, index) => snake.some(segment => inTrapRange(segment, trap))
    ? 'safe' : trapPhase(time, index % 2));
  if (snake.length < CLASSIC.longSnakeLength || !apple) return phases;

  const blocked = new Set(snake.slice(1).map(key));
  for (let index = 0; index < traps.length; index++) {
    if (phases[index] !== 'active') continue;
    const trap = traps[index];
    const zone = [trap, ...directions.map(direction => ({ x: trap.x + direction.x, y: trap.y + direction.y }))];
    const withTrap = new Set(blocked);
    zone.forEach(cell => withTrap.add(key(cell)));
    if (pathToApple(snake[0], apple, blocked) && !pathToApple(snake[0], apple, withTrap)) {
      phases[index] = 'safe';
    } else {
      zone.forEach(cell => blocked.add(key(cell)));
    }
  }
  return phases;
}
