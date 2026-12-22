const STORAGE_KEY = 'mega-snake-volume';
const DEFAULT_VOLUME = 0.45;

export type SoundEffect = 'meteor' | 'apple' | 'ability' | 'hit' | 'win' | 'stage';

function storedVolume(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return DEFAULT_VOLUME;
    const value = Number(raw);
    return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : DEFAULT_VOLUME;
  } catch {
    return DEFAULT_VOLUME;
  }
}

let volume = storedVolume();
let context: AudioContext | undefined;

export function getVolume(): number { return volume; }

export function setVolume(value: number): void {
  volume = Math.max(0, Math.min(1, value));
  try { localStorage.setItem(STORAGE_KEY, String(volume)); } catch { /* Storage may be disabled. */ }
}

function tone(frequency: number, delay: number, duration: number, type: OscillatorType = 'sine', endFrequency?: number): void {
  if (!context) return;
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.12), start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.01);
}

export function playSound(effect: SoundEffect): void {
  if (volume === 0 || typeof window === 'undefined' || !window.AudioContext) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    if (effect === 'meteor') {
      tone(1050, 0, .65, 'sawtooth', 240);
      tone(1320, .05, .55, 'triangle', 310);
    }
    else if (effect === 'apple') { tone(660, 0, 0.11); tone(880, 0.08, 0.14); }
    else if (effect === 'ability') { tone(440, 0, 0.18, 'triangle'); tone(660, 0.1, 0.22, 'triangle'); }
    else if (effect === 'hit') { tone(190, 0, 0.25, 'sawtooth'); }
    else if (effect === 'stage') { tone(523, 0, 0.13); tone(659, 0.12, 0.13); tone(784, 0.24, 0.2); }
    else { tone(523, 0, 0.18); tone(659, 0.16, 0.18); tone(784, 0.32, 0.18); tone(1047, 0.48, 0.3); }
  } catch { /* Audio can be unavailable in restricted browsers. */ }
}
