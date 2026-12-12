export const GAUNTLET = {
  columns: 26,
  appleGoal: 50,
  reward: 30,
  victoryDelayMs: 1800,
  // Two close pairs and two isolated traps; the central corridor stays open.
  traps: [{x:6,y:4},{x:8,y:4},{x:17,y:10},{x:19,y:10},{x:20,y:3},{x:6,y:12}],
} as const;
