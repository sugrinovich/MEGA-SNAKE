export type TrainingStage = 1 | 2 | 3 | 4;
const KEY = 'mega-snake-training-checkpoint-v1';

export function loadTrainingCheckpoint(): TrainingStage {
  try {
    const stage = Number(localStorage.getItem(KEY));
    return stage === 2 || stage === 3 || stage === 4 ? stage : 1;
  } catch { return 1; }
}

export function saveTrainingCheckpoint(stage: TrainingStage): void {
  try { localStorage.setItem(KEY, String(stage)); } catch { /* In-memory checkpoint still works. */ }
}
