import type Phaser from 'phaser';
import { METEORS } from '../settings/meteors';
import { SNAKE_SETTINGS } from '../settings/snake';

type Cell = { x: number; y: number };
export type Shower = { elapsed: number; targets: Cell[] };
export const impactEnd = METEORS.warningMs + METEORS.impactMs;
export const cycleMs = impactEnd + METEORS.restMs;

export function startShower(head: Cell, direction: Cell): Shower {
  const { columns, rows, stepMs } = SNAKE_SETTINGS;
  const ahead = Math.floor(METEORS.warningMs / stepMs);
  const clamp = (n: number, size: number) => Math.max(METEORS.radius, Math.min(size - 1 - METEORS.radius, n));
  const aimed = {
    x: clamp(head.x + direction.x * ahead, columns),
    y: clamp(head.y + direction.y * ahead, rows),
  };
  const random = (size: number) => METEORS.radius + Math.floor(Math.random() * (size - 2 * METEORS.radius));
  const other = { x: random(columns), y: random(rows) };
  if (Math.abs(other.x - aimed.x) <= 2 * METEORS.radius) {
    other.x = aimed.x < columns / 2 ? columns - 1 - METEORS.radius : METEORS.radius;
  }
  return { elapsed: 0, targets: [aimed, other] };
}

export function meteorHit(shower: Shower, head: Cell): boolean {
  return shower.elapsed >= METEORS.warningMs && shower.elapsed < impactEnd &&
    shower.targets.some(t => Math.max(Math.abs(head.x - t.x), Math.abs(head.y - t.y)) <= METEORS.radius);
}

export function drawShower(g: Phaser.GameObjects.Graphics, shower: Shower, layout: Cell & { cellSize: number }): void {
  if (shower.elapsed >= impactEnd) return;
  const s = layout.cellSize;
  const width = (2 * METEORS.radius + 1) * s;
  const progress = shower.elapsed / METEORS.warningMs;
  for (const target of shower.targets) {
    const x = layout.x + (target.x + .5) * s;
    const y = layout.y + (target.y + .5) * s;
    const left = x - width / 2, top = y - width / 2;
    if (progress >= 1) {
      const burst = (shower.elapsed - METEORS.warningMs) / METEORS.impactMs;
      g.fillStyle(0xff3215, .65).fillRect(left, top, width, width)
        .lineStyle(s * .09, 0xffef99).strokeRect(left, top, width, width)
        .fillStyle(0xffda58, 1 - burst).fillCircle(x, y, width * burst / 2);
      continue;
    }
    g.fillStyle(0xff6412, .22).fillRect(left, top, width, width)
      .lineStyle(s * .07, 0xffb224).strokeRect(left, top, width, width)
      .strokeCircle(x, y, s * (1.25 - progress))
      .lineStyle(s * .08, 0xffed92).lineBetween(x-s*.25,y,x+s*.25,y).lineBetween(x,y-s*.25,x,y+s*.25);
    const startY = layout.y + s * .5;
    const h = startY + (y - startY) * progress * progress;
    g.fillStyle(0xff5115, .8).fillTriangle(x-s*.46,h,x+s*.46,h,x,h-s*2)
      .fillStyle(0xffda41).fillCircle(x,h,s*.5)
      .fillStyle(0x54242a).fillCircle(x,h,s*.41)
      .fillStyle(0xffefba).fillCircle(x-s*.16,h-s*.1,s*.08).fillCircle(x+s*.16,h-s*.1,s*.08)
      .fillStyle(0x160f20).fillEllipse(x,h+s*.16,s*.23,s*.32);
  }
}
