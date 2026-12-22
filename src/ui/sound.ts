const STORAGE_KEY = 'mega-snake-volume';
const DEFAULT_VOLUME = 0.45;

export type SoundEffect = 'impact' | 'trap' | 'meteor' | 'apple' | 'ability' | 'hit' | 'win' | 'stage';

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
  if (master && context) master.gain.setTargetAtTime(volume, context.currentTime, .01);
  try { localStorage.setItem(STORAGE_KEY, String(volume)); } catch { /* Storage may be disabled. */ }
}

let noise: AudioBuffer | undefined;
let master: GainNode | undefined;

// One short noise buffer shared by all the filtered layers.
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  return noise;
}

function render(ctx: AudioContext, output: GainNode, effect: SoundEffect): void {
  const now = ctx.currentTime;
  const pitch = .97 + Math.random() * .06;

  function envelope(delay: number, duration: number, peak: number, attack: number) {
    const start = now + delay;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    gain.connect(output);
    return { gain, start, end: start + duration };
  }

  function rustle(delay: number, duration: number, from: number, to: number, level: number, attack = .004, q = .8) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    const {gain, start, end} = envelope(delay, duration, level, attack);
    filter.frequency.setValueAtTime(from * pitch, start);
    filter.frequency.exponentialRampToValueAtTime(to * pitch, end);
    source.connect(filter).connect(gain);
    source.start(start, Math.random() * .4);
    source.stop(end);
  }

  function resonance(delay: number, duration: number, from: number, to: number, level: number, attack = .005) {
    const source = ctx.createOscillator();
    const {gain, start, end} = envelope(delay, duration, level, attack);
    source.frequency.setValueAtTime(from * pitch, start);
    source.frequency.exponentialRampToValueAtTime(to * pitch, end);
    source.connect(gain);
    source.start(start);
    source.stop(end);
  }

  switch (effect) {
    case 'apple':
      rustle(0, .14, 4600, 1050, .45);
      rustle(.035, .19, 2350, 470, .42);
      for (let i = 0; i < 6; i++) rustle(.016*i, .035, 6200, 2500, .24);
      resonance(.045, .12, 310, 115, .13);
      break;
    case 'meteor':
      rustle(0, 1.48, 1900, 170, .46, .84);
      rustle(.08, 1.24, 1800, 380, .65, .43, 15);
      rustle(.21, 1.12, 1360, 280, .48, .49, 12);
      break;
    case 'impact':
    case 'hit': {
      const blast = effect === 'impact';
      resonance(0, blast ? .81 : .33, 155, 38, .44);
      rustle(0, blast ? 1.1 : .48, 460, 75, .85);
      rustle(0, .21, 3400, 440, .34);
      if (blast) {
        for (let i = 0; i < 8; i++) rustle(.04 + i*.046, .11, 940 + Math.random()*2600, 380, .18);
      }
      break;
    }
    case 'trap':
      rustle(0, .34, 590, 3900, .39, .09);
      rustle(.09, .19, 4300, 530, .37);
      resonance(.09, .19, 205, 80, .19);
      break;
    case 'ability':
      rustle(0, .93, 3600, 140, .44, .18);
      resonance(.04, .95, 440, 94, .15, .13);
      resonance(.04, .86, 668, 140, .08, .12);
      break;
    case 'stage':
    case 'win': {
      const notes = effect === 'win' ? [392, 494, 587, 784] : [440, 659];
      notes.forEach((hz, index) => {
        const delay = index * .13;
        rustle(delay, .06, 2300, 680, .13);
        // Inharmonic upper partials decay faster than the body of the chime.
        resonance(delay, 1.15, hz, hz, .16);
        resonance(delay, .56, hz*2.71, hz*2.71, .065);
        resonance(delay, .28, hz*4.17, hz*4.17, .035);
      });
      break;
    }
  }
}

export function playSound(effect: SoundEffect): void {
  if (volume === 0 || typeof window === 'undefined' || !window.AudioContext) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    if (!master) {
      master = context.createGain();
      master.gain.value = volume;
      master.connect(context.createDynamicsCompressor()).connect(context.destination);
    }
    render(context, master, effect);
  } catch { /* Audio can be unavailable in restricted browsers. */ }
}
