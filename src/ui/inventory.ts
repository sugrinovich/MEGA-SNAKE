import { buySkin, saveProfile, equipTrap, type Profile } from '../game/profile';
import { SKINS } from '../settings/skins';
import snakeHeadUrl from '../characters/snake-head.png';
import appleUrl from '../game/apple.png';
import beetleUrl from '../characters/jungle-beetle.png';
import trapUrl from '../game/trap-flower.png';
import spikesUrl from '../game/trap-spikes.png';
import sporesUrl from '../game/trap-spores.png';
const trapImages: Record<string, string> = { 'trap-spikes': spikesUrl, 'trap-flower': trapUrl, 'trap-spores': sporesUrl };

const categories = {
  snake: { title: 'Облики змейки', label: 'ОБЛИК ЗМЕЙКИ', image: snakeHeadUrl },
  apple: { title: 'Облики яблока', label: 'ОБЛИК ЯБЛОКА', image: appleUrl },
  beetle: { title: 'Облики жука', label: 'ОБЛИК ЖУКА', image: beetleUrl },
  trap: { title: 'Облики ловушек', label: 'ОБЛИК ЛОВУШЕК', image: trapUrl },
};
const kinds = ['snake', 'apple', 'beetle', 'trap'] as const;

type Skin = typeof SKINS[number];
type Category = Skin['kind'];

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing inventory element: ${id}`);
  return found as T;
}

export function createInventory(profile: Profile, onSelect: () => void) {
  const overview = element<HTMLDivElement>('inventory-overview');
  const catalogue = element<HTMLDivElement>('skin-catalogue');
  const grid = element<HTMLDivElement>('skin-grid');
  const title = element<HTMLElement>('collection-title');
  const message = element<HTMLElement>('collection-message');
  const dialog = element<HTMLDialogElement>('skin-dialog');
  const action = element<HTMLButtonElement>('skin-action');
  const close = element<HTMLButtonElement>('skin-close');
  const back = element<HTMLButtonElement>('inventory-back');
  let category: Category | null = null;
  let inspected: Skin | null = null;
  let trapSlot = 0;
  const slots = element<HTMLDivElement>('trap-slots');

  function persist(): void {
    if (!saveProfile(profile)) message.textContent = 'Браузер не разрешил сохранение. Изменения доступны только в этой вкладке.';
  }

  function preview(image: HTMLImageElement, skin: Skin): void {
    image.src = skin.kind === 'trap' ? trapImages[skin.id] : categories[skin.kind].image;
    image.alt = '';
    image.style.filter = skin.filter;
  }

  function renderDetails(): void {
    if (!inspected) return;
    const owned = profile.owned.includes(inspected.id);
    const selected = inspected.kind === 'trap' ? profile.trap.includes(inspected.id) : profile[inspected.kind] === inspected.id;
    element<HTMLElement>('skin-name').textContent = inspected.name;
    element<HTMLElement>('skin-kind').textContent = categories[inspected.kind].label;
    preview(element<HTMLImageElement>('skin-preview'), inspected);
    element<HTMLElement>('skin-description').textContent = inspected.description;
    element<HTMLElement>('skin-price').hidden = owned;
    element<HTMLElement>('skin-balance').hidden = owned;
    element<HTMLElement>('skin-notice').hidden = owned;
    element<HTMLElement>('skin-price').textContent = owned ? '' : `Цена: ${inspected.price} яблок`;
    element<HTMLElement>('skin-balance').textContent = owned ? '' : `У тебя: ${profile.apples} яблок`;
    element<HTMLElement>('skin-notice').textContent = !owned && profile.apples < inspected.price
      ? `Не хватает ${inspected.price - profile.apples} яблок. Их можно заработать на арене.`
      : owned ? '' : 'После покупки облик останется в инвентаре.';
    slots.hidden = inspected.kind !== 'trap' || !owned;
    slots.replaceChildren();
    if (!slots.hidden) profile.trap.forEach((id, index) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'menu-button';
      button.textContent = `${index + 1}: ${SKINS.find(s => s.id === id)!.name}`;
      button.setAttribute('aria-pressed', String(trapSlot === index));
      button.addEventListener('click', () => { trapSlot = index; renderDetails(); });
      slots.append(button);
    });
    action.textContent = inspected.kind === 'trap' && owned ? `Выбрать в слот ${trapSlot + 1}` : selected ? 'Выбрано' : owned ? 'Выбрать' : 'Купить';
    action.disabled = (selected && inspected.kind !== 'trap') || (!owned && profile.apples < inspected.price);
  }

  function openDetails(skin: Skin): void {
    inspected = skin;
    renderDetails();
    dialog.showModal();
    close.focus();
  }

  function render(): void {
    element<HTMLElement>('inventory-apples').textContent = String(profile.apples);
    overview.hidden = category !== null;
    catalogue.hidden = category === null;
    back.hidden = category === null;
    title.textContent = category === null ? 'Инвентарь' : categories[category].title;
    for (const kind of kinds) {
      const skin = SKINS.find(s => s.id === (kind === 'trap' ? profile.trap[0] : profile[kind]))!;
      preview(element<HTMLImageElement>(`${kind}-equipped-image`), skin);
      element<HTMLElement>(`${kind}-equipped-name`).textContent = kind === 'trap' ? 'Выбрано 3 / 3' : skin.name;
    }
    grid.replaceChildren();
    for (const skin of SKINS.filter(s => s.kind === category)) {
      const owned = profile.owned.includes(skin.id);
      const selected = skin.kind === 'trap' ? profile.trap.includes(skin.id) : profile[skin.kind] === skin.id;
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.id = `skin-cell-${skin.id}`;
      cell.className = `skin-cell${owned ? '' : ' is-locked'}${selected ? ' is-equipped' : ''}`;
      cell.setAttribute('aria-haspopup', 'dialog');
      cell.setAttribute('aria-label', `${skin.name}. ${selected ? 'Выбрано' : owned ? 'Куплено' : `Не куплено. ${skin.price} яблок`}`);
      const art = document.createElement('span'); art.className = 'skin-cell-art';
      const image = document.createElement('img'); preview(image, skin); art.append(image);
      const name = document.createElement('strong'); name.textContent = skin.name;
      const status = document.createElement('small');
      status.textContent = selected ? '✓ Выбрано' : owned ? 'Куплено' : `${skin.price} яблок`;
      cell.append(art, name, status);
      cell.addEventListener('click', () => openDetails(skin));
      grid.append(cell);
    }
  }

  for (const kind of kinds) {
    element<HTMLButtonElement>(`open-${kind}-skins`).addEventListener('click', () => {
      category = kind;
      message.textContent = '';
      render();
      back.focus();
    });
  }
  back.addEventListener('click', () => {
    const previous = category;
    category = null;
    render();
    if (previous) element<HTMLButtonElement>(`open-${previous}-skins`).focus();
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', event => {
    // Escape closes only the detail window, not the lobby behind it.
    if (event.key === 'Escape') event.stopPropagation();
  });
  dialog.addEventListener('close', () => {
    if (inspected) document.getElementById(`skin-cell-${inspected.id}`)?.focus();
    inspected = null;
  });
  action.addEventListener('click', () => {
    if (!inspected) return;
    if (!profile.owned.includes(inspected.id)) {
      if (!buySkin(profile, inspected.id)) return;
      message.textContent = '';
      persist();
      render();
      renderDetails();
      return;
    }
    if (inspected.kind === 'trap') equipTrap(profile, inspected.id, trapSlot);
    else profile[inspected.kind] = inspected.id;
    message.textContent = '';
    onSelect();
    persist();
    render();
    dialog.close();
  });

  return { render, persist };
}
