// Manhattan radius: centre plus four neighbouring cells; diagonals stay safe.
export const TRAPS = {
  radius: 1,
  safeMs: 4000,
  warningMs: 1000,
  activeMs: 1500,
  trainingCells: [{x: 14, y: 7}, {x: 19, y: 9}, {x: 24, y: 7}],
  trainingPassage: [{x: 15, y: 8}, {x: 20, y: 8}, {x: 25, y: 8}],
} as const;
