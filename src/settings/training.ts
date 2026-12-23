export const TRAINING_SETTINGS = {
  mobStart: { x: 21, y: 8 },
  mobIdlePeriodMs: 1200,
  mobSize: 1.65,
  mobDeathMs: 1000,
  victoryDelayMs: 2200,
  chargeSparkCount: 9,
  chargeSparkPeriodMs: 700,
  firstStageApples: 5,
  dodgesToWin: 3,
  finishSurvivalMs: 3500,
  slowStartOffsetX: -2,
  slowTraps: [{ x: 12, y: 7 }, { x: 15, y: 9 }, { x: 18, y: 7 }],
  // Weave below, between and above the traps, then leave below the final trap.
  slowPassage: [{ x: 11, y: 9 }, { x: 13, y: 8 }, { x: 15, y: 7 }, { x: 17, y: 8 }, { x: 19, y: 9 }],
} as const;
