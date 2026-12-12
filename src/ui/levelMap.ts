import levelButtonUrl from './assets/level-button.png';
import type { LevelId } from '../settings/battle';
import { LEVEL_MAP } from '../settings/levels';

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing map element: ${id}`);
  return found as T;
}

export function createLevelMap(onPlay: (level: LevelId) => void, getStars: (level: LevelId) => number) {
  const viewport = element<HTMLDivElement>('map-viewport');
  const previous = element<HTMLButtonElement>('map-prev');
  const next = element<HTMLButtonElement>('map-next');
  const range = element<HTMLElement>('map-range');
  const pageLabel = element<HTMLElement>('map-page-label');
  const pageCount = Math.ceil(LEVEL_MAP.levelCount / LEVEL_MAP.pageSize);
  let targetPage = 0;
  let lastWheelTime = -Infinity;
  let wheelDelta = 0;

  const ratings: HTMLElement[] = [];
  const nodes: HTMLButtonElement[] = [];
  viewport.replaceChildren();
  for (let page = 0; page < pageCount; page += 1) {
    const section = document.createElement('div');
    section.className = 'map-page';
    section.setAttribute('role', 'group');
    section.setAttribute('aria-label', `Страница ${page + 1}`);
    for (let slot = 0; slot < LEVEL_MAP.pageSize; slot += 1) {
      const level = page * LEVEL_MAP.pageSize + slot + 1;
      if (level > LEVEL_MAP.levelCount) break;
      const playable = level === 1 || ((level === 2 || level === 3) && getStars((level - 1) as LevelId) > 0);
      const button = document.createElement('button');
      button.type = 'button';
      button.id = `level-${level}`;
      button.className = `level-node${playable ? ' is-open' : ' is-closed'}`;
      button.disabled = !playable;
      nodes.push(button);
      button.setAttribute('aria-label', `Уровень ${level}. ${playable ? 'Джунгли. Играть' : 'Пока закрыт'}`);
      button.style.left = `${(slot + 0.5) * 100 / LEVEL_MAP.pageSize}%`;
      button.style.top = `${LEVEL_MAP.trailHeights[slot]}%`;
      const number = document.createElement('strong'); number.textContent = String(level);
      const label = document.createElement('span'); label.className = 'level-node-label';
      label.textContent = level === 1 ? 'Обучение' : level === 2 ? 'Атака жуков' : level === 3 ? 'Ловушечное безумие' : 'Закрыт';
      const stars = document.createElement('span'); stars.className = 'level-stars';
      stars.dataset.level = String(level);
      ratings.push(stars);
      const artwork = document.createElement('img');
      artwork.src = levelButtonUrl; artwork.alt = ''; artwork.className = 'level-node-art';
      artwork.draggable = false;
      button.append(artwork, number, label, stars);
      if (level === 1 || level === 2 || level === 3) button.addEventListener('click', () => {
        if (level === 1 || getStars((level - 1) as LevelId) > 0) onPlay(level);
      });
      section.append(button);
    }
    viewport.append(section);
  }

  function updateNavigation(page: number): void {
    previous.disabled = page === 0;
    next.disabled = page === pageCount - 1;
    range.textContent = `${page * LEVEL_MAP.pageSize + 1}–${Math.min((page + 1) * LEVEL_MAP.pageSize, LEVEL_MAP.levelCount)} / ${LEVEL_MAP.levelCount}`;
    pageLabel.textContent = `${page + 1} / ${pageCount}`;
  }

  function goTo(page: number, smooth = true): void {
    targetPage = Math.max(0, Math.min(pageCount - 1, page));
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    viewport.scrollTo({ left: targetPage * viewport.clientWidth, behavior: smooth && !reduceMotion ? 'smooth' : 'instant' });
    updateNavigation(targetPage);
  }

  previous.addEventListener('click', () => goTo(targetPage - 1));
  next.addEventListener('click', () => goTo(targetPage + 1));
  viewport.addEventListener('scroll', () => {
    const page = Math.round(viewport.scrollLeft / Math.max(1, viewport.clientWidth));
    targetPage = Math.max(0, Math.min(pageCount - 1, page));
    updateNavigation(targetPage);
  }, { passive: true });
  viewport.addEventListener('keydown', event => {
    if (event.code !== 'ArrowLeft' && event.code !== 'ArrowRight') return;
    event.preventDefault();
    goTo(targetPage + (event.code === 'ArrowRight' ? 1 : -1));
  });
  viewport.addEventListener('wheel', event => {
    // Native horizontal trackpad gestures and touch keep their usual behavior.
    if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    event.preventDefault();
    if (event.timeStamp - lastWheelTime < LEVEL_MAP.wheelCooldownMs) return;
    wheelDelta += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientWidth : 1);
    if (Math.abs(wheelDelta) < LEVEL_MAP.wheelThreshold) return;
    goTo(targetPage + Math.sign(wheelDelta));
    wheelDelta = 0;
    lastWheelTime = event.timeStamp;
  }, { passive: false });
  // The menu owns this map for the lifetime of the page, including its resize listener.
  window.addEventListener('resize', () => {
    if (viewport.clientWidth > 0) goTo(targetPage, false);
  });
  updateNavigation(0);

  return {
    open(): void {
      nodes.forEach((button,index) => {
        const level = index + 1;
        const playable = level === 1 || ((level === 2 || level === 3) && getStars((level - 1) as LevelId) > 0);
        button.disabled = !playable;
        button.classList.toggle('is-open', playable);
        button.classList.toggle('is-closed', !playable);
        button.setAttribute('aria-label', `Уровень ${level}. ${playable ? 'Играть' : 'Пока закрыт'}`);
      });
      for (const rating of ratings) {
        const count = Number(rating.dataset.level) <= 3 ? getStars(Number(rating.dataset.level) as LevelId) : 0;
        rating.replaceChildren();
        rating.setAttribute('aria-label', `${count} из 3 звёзд`);
        for (let i = 0; i < 3; i += 1) {
          const star = document.createElement('span'); star.textContent = '★';
          star.className = i < count ? 'earned' : ''; rating.append(star);
        }
      }
      goTo(0, false);
      viewport.focus({ preventScroll: true });
    },
  };
}
