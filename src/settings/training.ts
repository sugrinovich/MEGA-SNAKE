export const TRAINING_SETTINGS = {
  mobStart: { x: 21, y: 8 },
  mobIdlePeriodMs: 1200,
  mobSize: 1.65,
  mobDeathMs: 1000,
  victoryDelayMs: 2200,
  chargeSparkCount: 9,
  chargeSparkPeriodMs: 700,
  trapStepMs: 280,
  firstStageApples: 5,
  dodgesToWin: 3,
  finishSurvivalMs: 3500,
  slowTraps: [{ x: 12, y: 7 }, { x: 15, y: 9 }, { x: 18, y: 7 }],
  // Safe gaps between the traps, then the exit beyond the last trap.
  slowPassage: [{ x: 13, y: 8 }, { x: 16, y: 8 }, { x: 19, y: 8 }],
} as const;
