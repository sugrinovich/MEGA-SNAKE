import { TIME_SLOW } from '../settings/abilities';

export type TimeSlowState = { remaining: number; cooldown: number };

/** Timers use active real time; the returned delta drives the game world. */
export class TimeSlow {
  remaining = 0;
  cooldown = 0;

  activate(durationMs: number = TIME_SLOW.durationMs): boolean {
    if (this.cooldown > 0) return false;
    this.remaining = durationMs;
    this.cooldown = TIME_SLOW.cooldownMs;
    return true;
  }

  advance(delta: number): number {
    const slowed = Math.min(delta, this.remaining);
    this.remaining = Math.max(0, this.remaining - delta);
    this.cooldown = Math.max(0, this.cooldown - delta);
    return slowed * TIME_SLOW.speed + delta - slowed;
  }

  snapshot(): TimeSlowState {
    return { remaining: this.remaining, cooldown: this.cooldown };
  }
}
