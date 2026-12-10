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
  trapTransformMs: 240,
  trapTriggerDistance: 1,
  trapWarningSteps: 1,
  trapLifetimes: [6, 7, 8],
  dodgesToWin: 3,
  // Approach from the left: up, right past the first trap, then down.
  slowTraps: [{ x: 15, y: 8 }, { x: 14, y: 6 }, { x: 17, y: 7 }],
  slowPassage: [{ x: 14, y: 7 }, { x: 16, y: 7 }, { x: 16, y: 8 }],
} as const;
