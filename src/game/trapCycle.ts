import { TRAPS } from '../settings/traps';
export type Cell = {x: number; y: number};
export type TrapPhase = 'safe' | 'warning' | 'active';
export const trapCycleMs = TRAPS.safeMs + TRAPS.warningMs + TRAPS.activeMs;
export function trapPhase(time: number, index: number): TrapPhase {
  // Delayed starts give every trap a full safe period at the beginning.
  const local = time - index * trapCycleMs / 2;
  if (local < 0) return 'safe';
  const phase = local % trapCycleMs;
  return phase < TRAPS.safeMs ? 'safe' : phase < TRAPS.safeMs + TRAPS.warningMs ? 'warning' : 'active';
}
export function inTrapRange(cell: Cell, centre: Cell): boolean {
  return Math.abs(cell.x-centre.x) + Math.abs(cell.y-centre.y) <= TRAPS.radius;
}

/** Time before the warning starts; zero if the trap is already warning/attacking. */
export function trapSafeRemaining(time: number, index: number): number {
  const local = time - index * trapCycleMs / 2;
  return local < 0 ? TRAPS.safeMs - local : Math.max(0,TRAPS.safeMs - local % trapCycleMs);
}
