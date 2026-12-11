import Phaser from 'phaser';
import { TRAINING_SETTINGS } from '../settings/training';

export type TrapState = {
  cell: { x: number; y: number };
  kind: 0 | 1 | 2;
  age: number;
  turned: boolean;
  approach: { x: number; y: number };
};

export class TrainingTrap {
  private readonly image: Phaser.GameObjects.Image;
  private readonly bait: Phaser.GameObjects.Image;
  private readonly effect: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.image = scene.add.image(0, 0, 'trap-0').setDepth(3).setVisible(false);
    this.bait = scene.add.image(0, 0, 'apple').setDepth(2).setVisible(false);
    this.effect = scene.add.graphics().setDepth(2);
  }

  draw(state: TrapState | null, time: number, layout: { x: number; y: number; cellSize: number }, stepElapsed: number, skin?: string): void {
    this.effect.clear();
    this.image.setVisible(state !== null);
    this.bait.setVisible(false);
    if (!state) return;
    const { cellSize: size } = layout;
    const x = layout.x + (state.cell.x + .5) * size;
    const y = layout.y + (state.cell.y + .5) * size;
    const warning = state.age < TRAINING_SETTINGS.trapWarningSteps;
    const pulse = (1 + Math.sin(time / 95)) / 2;
    const visualKind = skin === 'trap-spikes' ? 0 : skin === 'trap-flower' ? 1 : skin === 'trap-spores' ? 2 : state.kind;
    this.image.setTexture(`trap-${visualKind}`).setPosition(x, y).setAlpha(warning ? .85 + pulse*.15 : 1)
      .setRotation(0).setDisplaySize(size*1.1, size*1.1);
    this.effect.lineStyle(size*.06, warning ? 0xffd65c : 0xf77c58, .7 + pulse*.3)
      .strokeRect(x-size*.46,y-size*.46,size*.92,size*.92);
    const transformation = Math.min(1, (state.age * TRAINING_SETTINGS.trapStepMs + stepElapsed) / TRAINING_SETTINGS.trapTransformMs);
    if (transformation < 1) {
      this.bait.setVisible(true).setPosition(x, y).setAlpha(.25*(1-transformation))
        .setRotation(transformation * .6).setDisplaySize(size*(1+transformation*.35),size*(1-transformation*.5));
      // Reveal danger immediately. The fading apple must never cover an armed trap.
      this.image.setAlpha(1).setDisplaySize(size*(.9+transformation*.2),size*(.9+transformation*.2));
      this.effect.lineStyle(size*.05,0xffefad,1-transformation)
        .strokeCircle(x,y,size*(.2+transformation*.5));
    }
    if (warning) {
      this.effect.lineStyle(size*.07,0xfff2a7,1)
        .lineBetween(x,y-size*.28,x,y+size*.05);
      this.effect.fillStyle(0xfff2a7,1).fillCircle(x,y+size*.23,size*.045);
      return;
    }
    if (visualKind === 0) {
      // Stone spikes rise and settle, with short impact rays.
      this.image.setDisplaySize(size*(1.02+pulse*.12),size*(.9+pulse*.3));
      for (let i=0;i<6;i++) {
        const angle=i*Math.PI/3;
        this.effect.lineStyle(size*.035,0xffd69a,.55)
          .lineBetween(x+Math.cos(angle)*size*.35,y+Math.sin(angle)*size*.35,
            x+Math.cos(angle)*size*.6,y+Math.sin(angle)*size*.6);
      }
    } else if (visualKind === 1) {
      // The flower snaps its jaws shut and opens again.
      this.image.setDisplaySize(size*1.1,size*(.65+pulse*.5)).setRotation(Math.sin(time/130)*.12);
    } else {
      // The mushroom breathes out a rotating cloud of spores.
      this.image.setDisplaySize(size*(1+pulse*.12),size*(1.1-pulse*.08));
      for (let i=0;i<7;i++) {
        const phase=(time/1000+i/7)%1, angle=i*Math.PI*2/7+time/1800;
        this.effect.fillStyle(0xa4e270,(1-phase)*.65)
          .fillCircle(x+Math.cos(angle)*size*phase*.8,y+Math.sin(angle)*size*phase*.8,size*.1);
      }
    }
  }
}
