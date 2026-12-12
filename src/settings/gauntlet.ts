export const GAUNTLET = {
  columns: 26,
  appleGoal: 25,
  reward: 30,
  victoryDelayMs: 1800,
  riskyAppleEvery: 4,
  escapeMarginMs: 600,
  // Three separate pairs with wide routes around each area.
  traps: [{x:6,y:4},{x:8,y:4},{x:18,y:4},{x:20,y:4},{x:12,y:11},{x:14,y:11}],
} as const;
