export type LevelId = 1 | 2;
export const BATTLE = {
  reward: 20,
  patrolStepMs: 650,
  trapIntervalMs: 8000,
  victoryDelayMs: 1800,
  routes: [
    [{x:5,y:3},{x:6,y:3},{x:7,y:3},{x:8,y:3},{x:8,y:4},{x:8,y:5},{x:7,y:5},{x:6,y:5},{x:5,y:5},{x:5,y:4}],
    [{x:19,y:3},{x:20,y:3},{x:21,y:3},{x:22,y:3},{x:22,y:4},{x:22,y:5},{x:21,y:5},{x:20,y:5},{x:19,y:5},{x:19,y:4}],
    [{x:18,y:11},{x:19,y:11},{x:20,y:11},{x:21,y:11},{x:21,y:12},{x:21,y:13},{x:20,y:13},{x:19,y:13},{x:18,y:13},{x:18,y:12}],
  ],
} as const;
