export const GAUNTLET = {
  columns: 26,
  appleGoal: 25,
  reward: 30,
  victoryDelayMs: 1800,
  riskyAppleEvery: 4,
  escapeMarginMs: 600,
  // Three distinct groups; four cells between neighbouring centres leave a safe cell between their zones.
  traps: [{x:6,y:4},{x:10,y:4},{x:8,y:7}, {x:18,y:4},{x:22,y:4},{x:22,y:8}, {x:9,y:12},{x:13,y:12},{x:17,y:12}],
} as const;
