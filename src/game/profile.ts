import { SKINS } from '../settings/skins';

export type Profile = { apples: number; owned: string[]; snake: string; apple: string; beetle: string; trap: string; hasStartedGame: boolean; stars: number };
const KEY = 'mega-snake-profile-v1';
export function loadProfile(): Profile {
  const profile: Profile = { apples: 0, owned: ['emerald', 'ruby', 'jungle-beetle', 'jungle-traps'], snake: 'emerald', apple: 'ruby', beetle: 'jungle-beetle', trap: 'jungle-traps', hasStartedGame: false, stars: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!saved || typeof saved !== 'object') return profile;
    if (Number.isInteger(saved.stars) && saved.stars >= 0 && saved.stars <= 3) profile.stars = saved.stars;
    profile.hasStartedGame = saved.hasStartedGame === true;
    if (Number.isSafeInteger(saved.apples) && saved.apples >= 0) profile.apples = saved.apples;
    if (Array.isArray(saved.owned)) profile.owned = [...new Set([...profile.owned, ...saved.owned.filter((id: unknown) => SKINS.some(s => s.id === id))])];
    for (const kind of ['snake', 'apple', 'beetle', 'trap'] as const) {
      if (profile.owned.includes(saved[kind]) && SKINS.some(s => s.id === saved[kind] && s.kind === kind)) profile[kind] = saved[kind];
    }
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
