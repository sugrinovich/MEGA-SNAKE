export type ClassicOptions = {
  beetles: number;
  traps: number;
  charge: boolean;
  slow: boolean;
  meteors: boolean;
  reverse: boolean;
};

export const CLASSIC = {
  maxBeetles: 4,
  maxTraps: 9,
  appleCount: 10,
  defaults: { beetles: 0, traps: 0, charge: false, slow: false, meteors: false, reverse: false },
} as const;
