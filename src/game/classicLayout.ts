import { SNAKE_SETTINGS } from '../settings/snake';
import type { ClassicOptions } from '../settings/classic';

export type Cell = { x: number; y: number };
export type ClassicLayout = { traps: Cell[]; routes: Cell[][] };

const directions = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
const key = ({ x, y }: Cell) => `${x},${y}`;
const distance = (a: Cell, b: Cell) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const inside = ({ x, y }: Cell) => x >= 0 && x < SNAKE_SETTINGS.columns && y >= 0 && y < SNAKE_SETTINGS.rows;

function shuffled<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function routeAt(x: number, y: number): Cell[] {
  return [
    { x, y }, { x: x + 1, y }, { x: x + 2, y },
    { x: x + 2, y: y + 1 }, { x: x + 1, y: y + 1 }, { x, y: y + 1 },
  ];
}

function trapZone(centre: Cell): Cell[] {
  return [centre, ...directions.map(direction => ({ x: centre.x + direction.x, y: centre.y + direction.y }))];
}

function safeAreaConnected(blocked: Set<string>, start: Cell): boolean {
  const visited = new Set([key(start)]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const direction of directions) {
      const next = { x: queue[i].x + direction.x, y: queue[i].y + direction.y };
      const id = key(next);
      if (inside(next) && !blocked.has(id) && !visited.has(id)) {
        visited.add(id);
        queue.push(next);
      }
    }
  }
  return visited.size + blocked.size === SNAKE_SETTINGS.columns * SNAKE_SETTINGS.rows;
}

/** Keep at least one free cell between every trap zone, patrol route and the initial snake. */
export function generateClassicLayout(options: ClassicOptions, snake: readonly Cell[], random = Math.random): ClassicLayout {
  const routePositions = Array.from({ length: (SNAKE_SETTINGS.columns - 5) * (SNAKE_SETTINGS.rows - 4) }, (_, i) => ({
    x: 2 + i % (SNAKE_SETTINGS.columns - 5),
    y: 2 + Math.floor(i / (SNAKE_SETTINGS.columns - 5)),
  }));
  const trapPositions = Array.from({ length: (SNAKE_SETTINGS.columns - 2) * (SNAKE_SETTINGS.rows - 2) }, (_, i) => ({
    x: 1 + i % (SNAKE_SETTINGS.columns - 2),
    y: 1 + Math.floor(i / (SNAKE_SETTINGS.columns - 2)),
  }));
  const protectedCells = [...snake, { x: snake[0].x + 1, y: snake[0].y }];

  for (let attempt = 0; attempt < 100; attempt++) {
    const routes: Cell[][] = [];
    const traps: Cell[] = [];
    const danger: Cell[] = [];
    const place = (cells: Cell[]) => cells.every(cell => inside(cell)
      && protectedCells.every(start => distance(cell, start) >= 2)
      && danger.every(other => distance(cell, other) >= 2));

    for (let i = 0; i < options.beetles; i++) {
      const position = shuffled(routePositions, random).find(({ x, y }) => place(routeAt(x, y)));
      if (!position) break;
      const route = routeAt(position.x, position.y);
      routes.push(route);
      danger.push(...route);
    }
    if (routes.length !== options.beetles) continue;

    for (let i = 0; i < options.traps; i++) {
      const centre = shuffled(trapPositions, random).find(cell => place(trapZone(cell)));
      if (!centre) break;
      traps.push(centre);
      danger.push(...trapZone(centre));
    }
    if (traps.length !== options.traps) continue;
    if (safeAreaConnected(new Set(danger.map(key)), snake[0])) return { traps, routes };
  }
  throw new Error('Не удалось разместить ловушки и жуков с безопасными проходами');
}
