import Phaser from 'phaser';
import { BATTLE } from '../settings/battle';
import { TrainingMob } from '../characters/TrainingMob';

type Cell = {x: number; y: number};
export type BattleState = {
  patrols: { index: number; elapsed: number; dead: boolean }[];
  trapCooldown: number;
  trapCount: number;
};

/** Owns level-two patrols and the periodic trap schedule. Scene owns all sprites. */
export class BattleLevel {
  readonly state: BattleState;
  private readonly mobs: TrainingMob[];
  private readonly previous: Cell[];
  private readonly headings: number[];

  constructor(scene: Phaser.Scene, saved?: BattleState) {
    this.state = saved ? structuredClone(saved) : {
      patrols: BATTLE.routes.map(() => ({ index: 0, elapsed: 0, dead: false })),
      trapCooldown: BATTLE.trapIntervalMs, trapCount: 0,
    };
    this.mobs = this.state.patrols.map((patrol,i) => new TrainingMob(scene, {...BATTLE.routes[i][patrol.index]}));
    this.headings = this.state.patrols.map((patrol,i) => {
      const route = BATTLE.routes[i], current = route[patrol.index], next = route[(patrol.index+1)%route.length];
      // The original beetle image faces down (+Y).
      return Math.atan2(next.y-current.y,next.x-current.x)-Math.PI/2;
    });
    this.previous = this.mobs.map(mob => ({...mob.cell}));
    this.state.patrols.forEach((patrol,i) => { if(patrol.dead) this.mobs[i].defeat(-10000); });
  }

  get defeated(): number { return this.state.patrols.filter(p => p.dead).length; }
  liveCells(): Cell[] { return this.mobs.filter((_,i) => !this.state.patrols[i].dead).map(mob => mob.cell); }
  at(cell: Cell): number { return this.mobs.findIndex((mob,i) => !this.state.patrols[i].dead && mob.cell.x === cell.x && mob.cell.y === cell.y); }

  defeat(index: number, time: number): void {
    if(this.state.patrols[index].dead) return;
    this.state.patrols[index].dead = true;
    this.mobs[index].defeat(time);
  }

  update(delta: number, blocked: (cell: Cell) => boolean, contact: (cell: Cell, index: number) => boolean): void {
    this.state.trapCooldown = Math.max(0, this.state.trapCooldown - delta);
    for(let i=0;i<this.mobs.length;i++) {
      const patrol = this.state.patrols[i];
      if(patrol.dead) continue;
      patrol.elapsed += delta;
      if(patrol.elapsed < BATTLE.patrolStepMs) continue;
      patrol.elapsed -= BATTLE.patrolStepMs;
      const nextIndex = (patrol.index + 1) % BATTLE.routes[i].length;
      const next = BATTLE.routes[i][nextIndex];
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
    this.mobs.forEach((mob,i) => {
      const t = Math.min(1,this.state.patrols[i].elapsed / BATTLE.patrolStepMs);
      const from = this.previous[i];
      mob.draw(time,layout,{x:from.x+(mob.cell.x-from.x)*t,y:from.y+(mob.cell.y-from.y)*t},this.headings[i]);
    });
  }

  trapTriggered(): void {
    this.state.trapCooldown = BATTLE.trapIntervalMs;
    this.state.trapCount++;
  }
}
