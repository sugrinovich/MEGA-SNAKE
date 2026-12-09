import Phaser from 'phaser';
import { TRAINING_SETTINGS } from '../settings/training';

/** A stationary training target. Movement/AI will be added separately. */
export class TrainingMob {
  private readonly sprite: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, readonly cell: { x: number; y: number }) {
    // The scene owns and destroys the image on shutdown; no timers or tweens.
    this.sprite = scene.add.image(0, 0, 'training-mob').setDepth(3);
  }

  draw(time: number, layout: { x: number; y: number; cellSize: number }): void {
    const phase = time * Math.PI * 2 / TRAINING_SETTINGS.mobIdlePeriodMs;
    const breath = Math.sin(phase);
    const size = layout.cellSize * TRAINING_SETTINGS.mobSize;
    this.sprite.setPosition(
      layout.x + (this.cell.x + 0.5) * layout.cellSize,
      layout.y + (this.cell.y + 0.5) * layout.cellSize,
    ).setDisplaySize(size * (1 + breath * 0.035), size * (1 - breath * 0.035))
      .setRotation(Math.sin(phase * 0.5) * 0.045);
  }

  defeat(): void {
    this.sprite.setVisible(false);
  }
}
