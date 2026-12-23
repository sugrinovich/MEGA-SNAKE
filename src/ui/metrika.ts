type MetrikaCall = (counter: number, method: 'init' | 'hit' | 'reachGoal', ...args: unknown[]) => void;
type QueuedMetrika = MetrikaCall & { a?: unknown[][]; l?: number };

declare global {
  interface Window { ym?: MetrikaCall }
}

const configuredId = import.meta.env?.VITE_YANDEX_METRIKA_ID;
const counterId = configuredId && /^[1-9]\d*$/.test(configuredId) ? Number(configuredId) : 0;
const enabled = Number.isSafeInteger(counterId) && counterId > 0;
const gameVersion = '1.0.0';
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
