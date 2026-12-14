import Phaser from 'phaser';
import { TRAPS } from '../settings/traps';
import type { Cell, TrapPhase } from './trapCycle';

export class TrainingTrap {
  private readonly image: Phaser.GameObjects.Image;
  private readonly effect: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.image = scene.add.image(0, 0, 'trap-0').setDepth(3).setVisible(false);
    this.effect = scene.add.graphics().setDepth(2);
  }

  draw(cell: Cell, phase: TrapPhase, kind: number, time: number, layout: { x: number; y: number; cellSize: number }, skin?: string): void {
    this.effect.clear();
    this.image.setVisible(true);
    const { cellSize: size } = layout;
    const x = layout.x + (cell.x + .5) * size;
    const y = layout.y + (cell.y + .5) * size;
    const pulse = (1 + Math.sin(time / 95)) / 2;
    const visualKind = skin === 'trap-spikes' || skin === 'trap-frost' ? 0
      : skin === 'trap-flower' || skin === 'trap-sunflower' ? 1
        : skin === 'trap-spores' || skin === 'trap-moonspore' ? 2 : kind;
    const color = phase === 'safe' ? 0x73cfb1 : phase === 'warning' ? 0xffd65c : 0xff634b;
    // Draw exactly the same cells that the collision rule checks.
    for (let dx = -TRAPS.radius; dx <= TRAPS.radius; dx++) {
      for (let dy = -TRAPS.radius; dy <= TRAPS.radius; dy++) {
        if (Math.abs(dx) + Math.abs(dy) > TRAPS.radius) continue;
        this.effect.fillStyle(color, phase === 'active' ? .35 : phase === 'warning' ? .15 + pulse * .2 : .08)
          .fillRect(x + (dx-.5)*size, y + (dy-.5)*size, size, size);
        this.effect.lineStyle(size*.035, color, phase === 'safe' ? .45 : .95)
          .strokeRect(x + (dx-.5)*size, y + (dy-.5)*size, size, size);
      }
    }
    const texture = skin && !['trap-spikes', 'trap-flower', 'trap-spores'].includes(skin) ? `skin-${skin}` : `trap-${visualKind}`;
    this.image.setTexture(texture).setPosition(x,y).setRotation(0)
      .setAlpha(phase === 'safe' ? .65 : 1).setDisplaySize(size*.95,size*.95);
    if (phase === 'safe') return;
    if (phase === 'warning') {
      this.image.setRotation(Math.sin(time/70)*.08);
      this.effect.lineStyle(size*.08,0xfff2a7,1).lineBetween(x,y-size*.3,x,y);
      this.effect.fillStyle(0xfff2a7,1).fillCircle(x,y+size*.2,size*.05);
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
