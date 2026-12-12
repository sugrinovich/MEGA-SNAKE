// Manhattan radius: centre plus four neighbouring cells; diagonals stay safe.
export const TRAPS = {
  radius: 1,
  safeMs: 4000,
  warningMs: 1000,
  activeMs: 1500,
  battleCells: [{x: 12, y: 4}, {x: 12, y: 12}],
  trainingCells: [{x: 14, y: 7}, {x: 19, y: 9}, {x: 24, y: 7}],
  trainingPassage: [{x: 14, y: 8}, {x: 19, y: 8}, {x: 24, y: 8}],
} as const;
