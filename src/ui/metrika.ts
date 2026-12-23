import type { ClassicOptions } from '../settings/classic';

type MetrikaCall = (counter: number, method: 'init' | 'hit' | 'reachGoal', ...args: unknown[]) => void;
type QueuedMetrika = MetrikaCall & { a?: unknown[][]; l?: number };

declare global {
  interface Window { ym?: MetrikaCall }
}

const configuredId = import.meta.env?.VITE_YANDEX_METRIKA_ID;
const counterId = configuredId && /^[1-9]\d*$/.test(configuredId) ? Number(configuredId) : 0;
const enabled = Number.isSafeInteger(counterId) && counterId > 0;
const gameVersion = '1.1.0';
let initialized = false;

export type EventParams = Record<string, string | number | boolean>;

export function initMetrika(): void {
  if (!enabled || !import.meta.env?.PROD || initialized) return;
  initialized = true;
  try {
    if (!window.ym) {
      const queued: QueuedMetrika = (...args) => { (queued.a ??= []).push(args); };
      queued.l = Date.now();
      window.ym = queued;
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://mc.yandex.ru/metrika/tag.js';
      document.head.append(script);
    }
    window.ym(counterId, 'init', { defer: true, clickmap: true, trackLinks: true, accurateTrackBounce: true });
  } catch (error) { console.warn('Analytics error', error); }
}

export function trackScreen(screen: string): void {
  if (!enabled || !window.ym) return;
  const url = `${window.location.origin}${window.location.pathname}#/${screen}`;
  try { window.ym(counterId, 'hit', url, { title: `Mega Snake — ${screen}` }); }
  catch (error) { console.warn('Analytics error', error); }
}

export function trackEvent(event: string, params: EventParams = {}): void {
  const data = { ...params, game_version: gameVersion };
  if (import.meta.env?.DEV) console.info('[analytics]', event, data);
  if (!enabled || !import.meta.env?.PROD || typeof window === 'undefined' || !window.ym) return;
  try { window.ym(counterId, 'reachGoal', event, data); }
  catch (error) { console.warn('Analytics error', error); }
}

const lastClassicKey = 'mega-snake-last-played-classic-v1';
let fallbackClassic: string | null = null;

export function trackClassicStart(runId: string, options: ClassicOptions): void {
  const params = { run_id: runId, mode: 'classic', ...options };
  trackEvent('classic_started', params);
  // Menu preferences can change without a run ever starting.
  const current = JSON.stringify(options);
  let previous = fallbackClassic;
  try {
    const saved = localStorage.getItem(lastClassicKey);
    localStorage.setItem(lastClassicKey, current);
    previous = saved;
  } catch { /* Keep comparing starts in this tab when storage is blocked. */ }
  if (previous !== null && previous !== current) trackEvent('classic_settings_changed', params);
  fallbackClassic = current;
}
