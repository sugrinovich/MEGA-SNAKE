import Phaser from 'phaser';
import { BATTLE } from '../settings/battle';
import { TrainingMob } from '../characters/TrainingMob';

type Cell = {x: number; y: number};
export type BattleState = {
  patrols: { index: number; elapsed: number; dead: boolean; emergence: number }[];
};

/** Owns patrols for the campaign battle and optional classic mode. Scene owns all sprites. */
export class BattleLevel {
  readonly state: BattleState;
  private readonly mobs: TrainingMob[];
  private readonly previous: Cell[];
  private readonly headings: number[];
  private readonly holes: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, saved?: BattleState, private readonly routes: readonly (readonly Cell[])[] = BATTLE.routes, private readonly staggerWaves = true) {
    this.holes = scene.add.graphics().setDepth(2);
    this.state = saved ? structuredClone(saved) : {
      patrols: this.routes.map((_,i) => ({ index: 0, elapsed: 0, dead: false, emergence: !this.staggerWaves || i < BATTLE.waveSize ? BATTLE.emergenceMs : -1 })),
    };
    this.mobs = this.state.patrols.map((patrol,i) => new TrainingMob(scene, {...this.routes[i][patrol.index]}));
    this.headings = this.state.patrols.map((patrol,i) => {
      const route = this.routes[i], current = route[patrol.index], next = route[(patrol.index+1)%route.length];
      // The original beetle image faces down (+Y).
      return Math.atan2(next.y-current.y,next.x-current.x)-Math.PI/2;
    });
    this.previous = this.mobs.map(mob => ({...mob.cell}));
    this.state.patrols.forEach((patrol,i) => { if(patrol.dead) this.mobs[i].defeat(-10000); });
  }

  get defeated(): number { return this.state.patrols.filter(p => p.dead).length; }
  setBeetleSkin(id: string): void { this.mobs.forEach(mob => mob.setSkin(id)); }
  liveCells(): Cell[] { return this.mobs.filter((_,i) => !this.state.patrols[i].dead && this.state.patrols[i].emergence >= 0).map(mob => mob.cell); }
  at(cell: Cell): number { return this.mobs.findIndex((mob,i) => this.isActive(i) && mob.cell.x === cell.x && mob.cell.y === cell.y); }

  isActive(index: number): boolean {
    const p = this.state.patrols[index];
    return !!p && !p.dead && p.emergence === BATTLE.emergenceMs;
  }

  defeat(index: number, time: number): void {
    if(!this.isActive(index)) return;
    this.state.patrols[index].dead = true;
    this.mobs[index].defeat(time);
  }

  update(delta: number, blocked: (cell: Cell) => boolean, contact: (cell: Cell, index: number) => boolean, spawnBlocked = blocked): void {
    for(let i=0;i<this.mobs.length;i++) {
      const patrol = this.state.patrols[i];
      if(patrol.dead) continue;
      if (patrol.emergence < BATTLE.emergenceMs) {
        if (this.staggerWaves && i >= BATTLE.waveSize && !this.state.patrols.slice(0,BATTLE.waveSize).every(p=>p.dead)) continue;
        // Wait for the snake/apple to clear the hole, including at the end of the animation.
        if (spawnBlocked(this.mobs[i].cell)) continue;
        patrol.emergence = Math.min(BATTLE.emergenceMs, Math.max(0,patrol.emergence) + delta);
        continue;
      }
      patrol.elapsed += delta;
      if(patrol.elapsed < BATTLE.patrolStepMs) continue;
      patrol.elapsed -= BATTLE.patrolStepMs;
      const nextIndex = (patrol.index + 1) % this.routes[i].length;
      const next = this.routes[i][nextIndex];
      this.previous[i] = {...this.mobs[i].cell};
      if(blocked(next)) continue;
      if(contact(next,i)) return;
      if(patrol.dead) continue;
      this.headings[i] = Math.atan2(next.y-this.mobs[i].cell.y,next.x-this.mobs[i].cell.x)-Math.PI/2;
      patrol.index = nextIndex;
      Object.assign(this.mobs[i].cell,next);
    }
  }

  draw(time: number, layout: {x:number;y:number;cellSize:number}): void {
    this.holes.clear();
    this.mobs.forEach((mob,i) => {
      const p = this.state.patrols[i];
      if (p.emergence < 0) { mob.setVisible(false); return; }
      const emergence = p.emergence / BATTLE.emergenceMs;
      if (emergence < 1) {
        const size=layout.cellSize, x=layout.x+(mob.cell.x+.5)*size, y=layout.y+(mob.cell.y+.5)*size;
        this.holes.fillStyle(0x4a2715,1).fillEllipse(x,y+size*.25,size*1.3,size*.65);
        this.holes.lineStyle(size*.08,0xb77a40,1).strokeEllipse(x,y+size*.25,size*1.3,size*.65);
        for(let n=0;n<8;n++) {
          const angle=n*Math.PI/4, radius=size*(.4+emergence*.6);
          this.holes.fillStyle(0xd8a35e,1-emergence).fillCircle(x+Math.cos(angle)*radius,y+Math.sin(angle)*radius*.5,size*.08);
        }
      }
      const t = Math.min(1,this.state.patrols[i].elapsed / BATTLE.patrolStepMs);
      const from = this.previous[i];
      mob.draw(time,layout,{x:from.x+(mob.cell.x-from.x)*t,y:from.y+(mob.cell.y-from.y)*t},this.headings[i],emergence);
    });
  }

}
