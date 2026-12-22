import type Phaser from 'phaser';
import { METEORS } from '../settings/meteors';
import { SNAKE_SETTINGS } from '../settings/snake';

type Cell = { x: number; y: number };
export type Shower = { elapsed: number; targets: Cell[] };
export const impactEnd = METEORS.warningMs + METEORS.impactMs;
export const cycleMs = impactEnd + METEORS.restMs;

export function startShower(snake: readonly Cell[]): Shower {
  const { columns, rows } = SNAKE_SETTINGS;
  const occupied = new Set(snake.map(cell => cell.y * columns + cell.x));
  const available = Array.from({ length: columns }, (_, x) => x);
  const targets: Cell[] = [];
  // One flight path per column keeps the falling sprites apart.
  while (targets.length < METEORS.count && available.length) {
    const [x] = available.splice(Math.floor(Math.random() * available.length), 1);
    const free = [];
    for (let y = 0; y < rows; y++) {
      if (!occupied.has(y * columns + x)) free.push(y);
    }
    if (free.length) targets.push({ x, y: free[Math.floor(Math.random() * free.length)] });
  }
  return { elapsed: 0, targets };
}

export function meteorHit(shower: Shower, cells: readonly Cell[]): boolean {
  return shower.elapsed >= METEORS.warningMs && shower.elapsed < impactEnd &&
    cells.some(cell => shower.targets.some(t => t.x === cell.x && t.y === cell.y));
}

export function drawShower(g: Phaser.GameObjects.Graphics, sprites: Phaser.GameObjects.Image[],
  shower: Shower | undefined, layout: Cell & { cellSize: number }): void {
  const s = layout.cellSize;
  sprites.forEach((sprite, i) => {
    const target = shower?.targets[i];
    if (!shower || !target || shower.elapsed >= impactEnd) {
      sprite.setVisible(false);
      return;
    }
    const x = layout.x + (target.x + .5) * s;
    const y = layout.y + (target.y + .5) * s;
    const progress = shower.elapsed / METEORS.warningMs;
    const left = x - s / 2, top = y - s / 2;
    if (progress >= 1) {
      sprite.setVisible(false);
      const burst = (shower.elapsed - METEORS.warningMs) / METEORS.impactMs;
      g.fillStyle(0xdc2010, .85).fillRect(left, top, s, s)
        .lineStyle(s * .06, 0xffb438).strokeRect(left, top, s, s)
        .fillStyle(0xffef99, 1 - burst).fillCircle(x, y, s * .48);
      for (let j = 0; j < 6; j++) {
        const angle = j * Math.PI / 3 + i;
        const r = s * (.18 + .62 * burst);
        g.fillStyle(0xffec87, 1 - burst).fillCircle(x + r*Math.cos(angle), y + r*Math.sin(angle), s*.07);
      }
      return;
    }
    // The ring closes as the rock approaches. Only the marked tile can burn.
    g.fillStyle(0x601204, .55).fillRect(left, top, s, s)
      .lineStyle(s * .06, 0xffbf38).strokeRect(left, top, s, s)
      .lineStyle(s * .07, 0xffef9b).strokeCircle(x, y, s * (.42 - .34 * progress))
      .fillStyle(0xff9521).fillCircle(x, y, s * .08);
    const startY = layout.y + s * .5;
    const h = startY + (y - startY) * progress * progress;
    const size = s * (.65 + .35 * progress);
    const trail = Math.min(h - layout.y, size * (1 + progress));
    g.fillStyle(0xff5709, .42).fillTriangle(x-size*.4,h,x+size*.4,h,x,h-trail)
      .fillStyle(0xffad22, .18).fillCircle(x,h,size*.56);
    sprite.setVisible(true).setPosition(x,h).setDisplaySize(size,size)
      .setAngle(12 * Math.sin(i + progress * 8));
  });
}
