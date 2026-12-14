export type ClassicOptions = {
  beetles: number;
  traps: number;
  charge: boolean;
  slow: boolean;
};

export const CLASSIC = {
  maxBeetles: 4,
  maxTraps: 9,
  longSnakeLength: 18,
  defaults: { beetles: 0, traps: 0, charge: false, slow: false },
} as const;
