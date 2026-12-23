import { CLASSIC, type ClassicOptions } from '../settings/classic';

const KEY = 'mega-snake-classic-options-v1';

export function loadClassicOptions(): ClassicOptions {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!saved || typeof saved !== 'object') return { ...CLASSIC.defaults };
    const options = saved as Partial<ClassicOptions>;
    return {
      beetles: Number.isInteger(options.beetles) && options.beetles! >= 0 && options.beetles! <= CLASSIC.maxBeetles ? options.beetles! : CLASSIC.defaults.beetles,
      traps: Number.isInteger(options.traps) && options.traps! >= 0 && options.traps! <= CLASSIC.maxTraps ? options.traps! : CLASSIC.defaults.traps,
      charge: options.charge === true,
      slow: options.slow === true,
      meteors: options.meteors === true,
      reverse: options.reverse === true,
    };
  } catch { return { ...CLASSIC.defaults }; }
}

export function saveClassicOptions(options: ClassicOptions): void {
  try { localStorage.setItem(KEY, JSON.stringify(options)); }
  catch { /* Preferences remain available in this tab. */ }
}
