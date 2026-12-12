// Expand axis-aligned corners into adjacent cells, closing the patrol loop.
function patrol(corners: readonly (readonly [number, number])[]) {
  return corners.flatMap(([x,y], index) => {
    const [nextX,nextY] = corners[(index + 1) % corners.length];
    const length = Math.abs(nextX-x) + Math.abs(nextY-y);
    return Array.from({length}, (_,step) => ({x:x+Math.sign(nextX-x)*step,y:y+Math.sign(nextY-y)*step}));
  });
}

export type LevelId = 1 | 2 | 3;
export const BATTLE = {
  reward: 20,
  columns: 26,
  appleGoal: 50,
  waveSize: 2,
  emergenceMs: 1600,
  patrolStepMs: 650,
  victoryDelayMs: 1800,
  routes: [
    // Long horizontal rectangle in the upper-left part of the arena.
    patrol([[5,3],[10,3],[10,5],[5,5]]),
    // L-shaped loop: a short upper arm and a long vertical leg.
    patrol([[19,3],[23,3],[23,4],[21,4],[21,7],[19,7]]),
    // Three ascending steps with a return along the lower edge.
    patrol([[18,10],[20,10],[20,11],[22,11],[22,12],[24,12],[24,14],[18,14]]),
    // A tall narrow loop with an inset on the lower-left side.
    patrol([[4,10],[8,10],[8,12],[6,12],[6,14],[4,14]]),
  ],
} as const;
