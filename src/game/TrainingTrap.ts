import type Phaser from 'phaser';
import { TRAPS } from '../settings/traps';
import { EFFECT } from './effects';
import { inTrapRange, type Cell, type TrapPhase } from './trapCycle';

export class TrainingTrap {
  private readonly image: Phaser.GameObjects.Image;
  private readonly rings: Phaser.GameObjects.Graphics;
  private readonly arms: { dx: number; dy: number; sprite: Phaser.GameObjects.Image }[] = [];

  constructor(scene: Phaser.Scene) {
    this.image = scene.add.image(0, 0, 'trap-0').setDepth(3).setVisible(false);
    this.rings = scene.add.graphics().setDepth(1);
    for (let dx = -TRAPS.radius; dx <= TRAPS.radius; dx++) {
      for (let dy = -TRAPS.radius; dy <= TRAPS.radius; dy++) {
        if ((!dx && !dy) || !inTrapRange({x: dx, y: dy}, {x: 0, y: 0})) continue;
        const sprite = scene.add.image(0, 0, 'effects', EFFECT.target).setDepth(1.5).setVisible(false);
        this.arms.push({dx, dy, sprite});
      }
    }
  }

  draw(cell: Cell, phase: TrapPhase, kind: number, time: number, layout: { x: number; y: number; cellSize: number }, skin?: string): void {
    const { cellSize: size } = layout;
    const x = layout.x + (cell.x + .5) * size;
    const y = layout.y + (cell.y + .5) * size;
    const pulse = (1 + Math.sin(time / 95)) / 2;
    const frame = skin ? EFFECT.traps.indexOf(skin) : kind;
    const variant = frame < 0 ? kind : frame;
    const family = variant % 3;
    const active = phase === 'active';
    const warning = phase === 'warning';
    const color = active ? 0xff4029 : warning ? 0xffd65c : 0x73cfb1;
    this.rings.clear().lineStyle(size * (active ? .075 : .04), color, phase === 'safe' ? .55 : 1)
      .strokeCircle(x, y, size * .47);
    for (const {dx, dy, sprite} of this.arms) {
      const cx = x + dx * size, cy = y + dy * size;
      this.rings.strokeCircle(cx, cy, size * .46);
      sprite.setVisible(active || warning);
      if (phase === 'safe') continue;
      sprite.setFrame(warning ? EFFECT.target : variant).setPosition(cx, cy);
      if (warning) {
        const d = size * (.6 + pulse * .26);
        sprite.setDisplaySize(d, d).setRotation(0);
      } else if (family === 0) {
        const height = size * (.63 + pulse * .3);
        sprite.setDisplaySize(size * .84, height).setY(cy + (size * .93 - height) / 2).setRotation(0);
      } else if (family === 1) {
        sprite.setDisplaySize(size * .9, size * (.58 + pulse * .34)).setRotation(Math.sin(time / 130) * .18);
      } else {
        const d = size * (.78 + pulse * .17);
        sprite.setDisplaySize(d, d).setRotation(time / 700 + dx + dy);
      }
    }
    const texture = variant >= 3 ? `skin-${skin}` : `trap-${family}`;
    const d = size * (active ? .94 + pulse * .1 : .95);
    this.image.setVisible(true).setTexture(texture).setPosition(x,y).setRotation(warning ? Math.sin(time/70)*.08 : 0)
      .setAlpha(phase === 'safe' ? .65 : 1).setDisplaySize(d,d);
  }
}
