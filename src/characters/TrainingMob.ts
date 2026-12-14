import Phaser from 'phaser';
import { TRAINING_SETTINGS } from '../settings/training';

/** Beetle sprite shared by the training target and moving battle enemies. */
export class TrainingMob {
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly burst: Phaser.GameObjects.Graphics;
  private defeatedAt: number | null = null;

  constructor(scene: Phaser.Scene, readonly cell: { x: number; y: number }) {
    // The scene owns and destroys the image on shutdown; no timers or tweens.
    this.sprite = scene.add.image(0, 0, 'training-mob').setDepth(3);
    this.burst = scene.add.graphics().setDepth(6);
  }

  setSkin(id: string): void { this.sprite.setTexture(id === 'jungle-beetle' ? 'training-mob' : `skin-${id}`); }

  draw(time: number, layout: { x: number; y: number; cellSize: number }, renderCell = this.cell, heading = 0, emergence = 1): void {
    this.burst.clear();
    if (this.defeatedAt !== null) {
      const t = Math.min(1, Math.max(0, (time - this.defeatedAt) / TRAINING_SETTINGS.mobDeathMs));
      const x = layout.x + (this.cell.x + 0.5) * layout.cellSize;
      const y = layout.y + (this.cell.y + 0.5) * layout.cellSize;
      const size = layout.cellSize * TRAINING_SETTINGS.mobSize * (1 + Math.sin(t * Math.PI) * 0.35 - t * 0.9);
      this.sprite.setPosition(x, y - Math.sin(t * Math.PI) * layout.cellSize * 0.45)
        .setDisplaySize(size, size).setRotation(t * Math.PI * 2)
        .setAlpha(1 - t).setVisible(t < 1);
      if (t < 0.2) this.sprite.setTint(0xffed9a).setTintMode(Phaser.TintModes.FILL);
      else this.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
      this.burst.lineStyle(layout.cellSize * 0.06, 0xffd96d, 1 - t)
        .strokeCircle(x, y, layout.cellSize * (0.25 + t * 1.6));
      for (let i = 0; i < 12; i += 1) {
        const angle = i * Math.PI / 6;
        const radius = layout.cellSize * (0.35 + t * 1.7);
        this.burst.fillStyle(i % 2 ? 0xffe49c : 0xc777d7, 1 - t)
          .fillCircle(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius,
            layout.cellSize * 0.09 * (1 - t));
      }
      return;
    }
    const phase = time * Math.PI * 2 / TRAINING_SETTINGS.mobIdlePeriodMs;
    const breath = Math.sin(phase);
    const size = layout.cellSize * TRAINING_SETTINGS.mobSize * (.15 + .85 * emergence);
    this.sprite.setPosition(
      layout.x + (renderCell.x + 0.5) * layout.cellSize,
      layout.y + (renderCell.y + 0.5 + (1-emergence)*.35) * layout.cellSize,
    ).setVisible(true).setAlpha(emergence).setDisplaySize(size * (1 + breath * 0.035), size * (1 - breath * 0.035))
      .setRotation(heading + Math.sin(phase * 0.5) * 0.045);
  }

  defeat(time: number): void {
    this.defeatedAt = time;
  }

  setVisible(visible: boolean): void {
    this.sprite.setVisible(visible);
    if (!visible) this.burst.clear();
  }
}
