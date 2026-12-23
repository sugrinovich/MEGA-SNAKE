import { SKINS, DEFAULT_TRAPS } from '../settings/skins';

export type Profile = { apples: number; owned: string[]; snake: string; apple: string; beetle: string; trap: string[]; hasStartedGame: boolean; stars: number; levelStars: [number, number, number, number, number] };
const KEY = 'mega-snake-profile-v1';
export function loadProfile(): Profile {
  const profile: Profile = { apples: 0, owned: ['emerald', 'ruby', 'jungle-beetle', ...DEFAULT_TRAPS], snake: 'emerald', apple: 'ruby', beetle: 'jungle-beetle', trap: [...DEFAULT_TRAPS], hasStartedGame: false, stars: 0, levelStars: [0,0,0,0,0] };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!saved || typeof saved !== 'object') return profile;
    if (Number.isInteger(saved.stars) && saved.stars >= 0 && saved.stars <= 3) profile.stars = saved.stars;
    profile.levelStars[0] = profile.stars;
    if (Array.isArray(saved.levelStars)) {
      for (const index of [0,1,2,3,4] as const) {
        const stars = saved.levelStars[index];
        if (Number.isInteger(stars) && stars >= 0 && stars <= 3) profile.levelStars[index] = stars;
      }
      profile.stars = profile.levelStars[0];
    }
    profile.hasStartedGame = saved.hasStartedGame === true;
    if (Number.isSafeInteger(saved.apples) && saved.apples >= 0) profile.apples = saved.apples;
    if (Array.isArray(saved.owned)) profile.owned = [...new Set([...profile.owned, ...saved.owned.filter((id: unknown) => SKINS.some(s => s.id === id))])];
    for (const kind of ['snake', 'apple', 'beetle'] as const) {
      if (profile.owned.includes(saved[kind]) && SKINS.some(s => s.id === saved[kind] && s.kind === kind)) profile[kind] = saved[kind];
    }
    if (Array.isArray(saved.trap) && saved.trap.length === 3 && new Set(saved.trap).size === 3
      && saved.trap.every((id: unknown) => typeof id === 'string' && profile.owned.includes(id) && SKINS.some(s => s.id === id && s.kind === 'trap'))) profile.trap = [...saved.trap];
  } catch { /* A missing or damaged save starts a fresh profile. */ }
  return profile;
}
export function saveProfile(profile: Profile): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(profile)); return true; }
  catch { return false; }
}
export function buySkin(profile: Profile, id: string): boolean {
  const skin = SKINS.find(s => s.id === id);
  if (!skin || profile.owned.includes(id) || profile.apples < skin.price) return false;
  profile.apples -= skin.price;
  profile.owned.push(id);
  return true;
}

/** Three distinct slots; choosing an equipped skin swaps it with the target slot. */
export function equipTrap(profile: Profile, id: string, slot: number): boolean {
  if (!Number.isInteger(slot) || slot < 0 || slot > 2 || !profile.owned.includes(id)
    || !SKINS.some(s => s.id === id && s.kind === 'trap')) return false;
  const previous = profile.trap.indexOf(id);
  if (previous >= 0) profile.trap[previous] = profile.trap[slot];
  profile.trap[slot] = id;
  return true;
}
