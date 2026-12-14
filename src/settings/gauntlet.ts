export const GAUNTLET = {
  columns: 26,
  appleGoal: 25,
  reward: 30,
  victoryDelayMs: 1800,
  riskyAppleEvery: 4,
  escapeMarginMs: 600,
  // Three distinct groups plus three marked positions; safe routes remain between zones.
  traps: [{x:6,y:4},{x:10,y:4},{x:8,y:7}, {x:18,y:4},{x:22,y:4},{x:22,y:8}, {x:9,y:12},{x:13,y:12},{x:17,y:12}, {x:3,y:11},{x:15,y:7},{x:23,y:14}],
} as const;
