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
  const range = element<HTMLElement>('map-range');

  const ratings: HTMLElement[] = [];
  const nodes: HTMLButtonElement[] = [];
  viewport.replaceChildren();
  const section = document.createElement('div');
  section.className = 'map-page';
  section.setAttribute('role', 'group');
  section.setAttribute('aria-label', 'Карта кампании');
  for (let slot = 0; slot < LEVEL_MAP.levelCount; slot += 1) {
      const level = slot + 1;
      const playable = level === 1 || ((level === 2 || level === 3 || level === 4) && getStars((level - 1) as LevelId) > 0);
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
      label.textContent = level === 1 ? 'Обучение' : level === 2 ? 'Атака жуков' : level === 3 ? 'Ловушечное безумие' : level === 4 ? 'Метеоритный дождь' : 'Закрыт';
      const stars = document.createElement('span'); stars.className = 'level-stars';
      stars.dataset.level = String(level);
      ratings.push(stars);
      const artwork = document.createElement('img');
      artwork.src = levelButtonUrl; artwork.alt = ''; artwork.className = 'level-node-art';
      artwork.draggable = false;
      button.append(artwork, number, label, stars);
      if (level === 1 || level === 2 || level === 3 || level === 4) button.addEventListener('click', () => {
        if (level === 1 || getStars((level - 1) as LevelId) > 0) onPlay(level);
      });
      section.append(button);
  }
  viewport.append(section);

  range.textContent = `1–${LEVEL_MAP.levelCount} / ${LEVEL_MAP.levelCount}`;

  return {
    open(): void {
      nodes.forEach((button,index) => {
        const level = index + 1;
        const playable = level === 1 || ((level === 2 || level === 3 || level === 4) && getStars((level - 1) as LevelId) > 0);
        button.disabled = !playable;
        button.classList.toggle('is-open', playable);
        button.classList.toggle('is-closed', !playable);
        button.setAttribute('aria-label', `Уровень ${level}. ${playable ? 'Играть' : 'Пока закрыт'}`);
      });
      for (const rating of ratings) {
        const count = Number(rating.dataset.level) <= 4 ? getStars(Number(rating.dataset.level) as LevelId) : 0;
        rating.replaceChildren();
        rating.setAttribute('aria-label', `${count} из 3 звёзд`);
        for (let i = 0; i < 3; i += 1) {
          const star = document.createElement('span'); star.textContent = '★';
          star.className = i < count ? 'earned' : ''; rating.append(star);
        }
      }
      viewport.focus({ preventScroll: true });
    },
  };
}
