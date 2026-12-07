import type { GameResult, GameScene } from '../game/GameScene';
import { SKINS } from '../settings/skins';
import { buySkin, loadProfile, saveProfile } from '../game/profile';
import { SNAKE_SETTINGS } from '../settings/snake';
import snakeHeadUrl from '../characters/snake-head.png';
import appleUrl from '../game/apple.png';

type Screen = 'main' | 'lobby' | 'settings' | 'game' | 'exit' | 'result';
type LobbyMode = 'new' | 'continue';

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing menu element: ${id}`);
  return found as T;
}

export type MenuController = {
  isPlaying: () => boolean;
  setScore: (score: number) => void;
  setReady: (ready: boolean) => void;
  showResult: (result: GameResult) => void;
};

export function createMenu(scene: GameScene): MenuController {
  const overlay = element<HTMLDivElement>('menu');
  const hud = element<HTMLDivElement>('game-hud');
  const pauseButton = element<HTMLButtonElement>('pause-button');
  const screens = {
    main: element<HTMLElement>('main-menu'),
    lobby: element<HTMLElement>('lobby-menu'),
    settings: element<HTMLElement>('settings-menu'),
    exit: element<HTMLElement>('exit-menu'),
    result: element<HTMLElement>('result-menu'),
  };
  const continueButton = element<HTMLButtonElement>('continue-game');
  const lobbyTitle = element<HTMLElement>('lobby-title');
  const gridInput = element<HTMLInputElement>('show-grid');
  const readyHint = element<HTMLDivElement>('ready-hint');
  const scoreValue = element<HTMLElement>('score-value');
  const resultTitle = element<HTMLElement>('result-title');
  const resultReason = element<HTMLElement>('result-reason');
  const resultScore = element<HTMLElement>('result-score');
  element<HTMLImageElement>('brand-snake').src = snakeHeadUrl;
  element<HTMLImageElement>('hud-apple').src = appleUrl;

  const profile = loadProfile();
  let collection: 'inventory' | 'shop' = 'inventory';
  const collectionItems = element<HTMLDivElement>('collection-items');
  const collectionMessage = element<HTMLElement>('collection-message');
  function applySkins(): void {
    scene.setSkins(SKINS.find(s => s.id === profile.snake)!.tint, SKINS.find(s => s.id === profile.apple)!.tint);
  }
  function persist(): void {
    if (!saveProfile(profile)) collectionMessage.textContent = 'Браузер не разрешил сохранение. Прогресс доступен только в этой вкладке.';
  }
  function renderCollection(): void {
    element<HTMLElement>('wallet-value').textContent = String(profile.apples);
    element<HTMLElement>('collection-title').textContent = collection === 'inventory' ? 'Инвентарь · выбранные облики' : 'Магазин · цветовые варианты';
    element<HTMLButtonElement>('open-inventory').setAttribute('aria-pressed', String(collection === 'inventory'));
    element<HTMLButtonElement>('open-shop').setAttribute('aria-pressed', String(collection === 'shop'));
    collectionItems.replaceChildren();
    for (const skin of SKINS.filter(s => collection === 'shop' ? s.price > 0 : profile.owned.includes(s.id))) {
      const owned = profile.owned.includes(skin.id);
      const selected = profile[skin.kind] === skin.id;
      const row = document.createElement('div'); row.className = 'collection-row';
      const image = document.createElement('img'); image.src = skin.kind === 'snake' ? snakeHeadUrl : appleUrl; image.alt = skin.name; image.style.filter = skin.filter;
      const label = document.createElement('div');
      const name = document.createElement('strong'); name.textContent = skin.name;
      const detail = document.createElement('small'); detail.textContent = skin.kind === 'snake' ? 'Змейка' : 'Яблоко';
      label.append(name, detail);
      const button = document.createElement('button'); button.type = 'button'; button.className = 'menu-button item-action';
      button.textContent = selected ? 'Выбрано' : owned ? 'Выбрать' : `${skin.price} 🍎`;
      button.disabled = selected || (!owned && profile.apples < skin.price);
      button.addEventListener('click', () => {
        if (!owned && !buySkin(profile, skin.id)) return;
        profile[skin.kind] = skin.id;
        collectionMessage.textContent = `${skin.name}: выбран${skin.kind === 'snake' ? 'а' : 'о'}`;
        applySkins(); persist(); renderCollection();
      });
      row.append(image, label, button); collectionItems.append(row);
    }
  }
  for (const [id, mode] of [['open-inventory', 'inventory'], ['open-shop', 'shop']] as const) {
    element<HTMLButtonElement>(id).addEventListener('click', () => { collection = mode; collectionMessage.textContent = ''; renderCollection(); });
  }
  applySkins();
  let rewardGranted = false;
  let screen: Screen = 'main';
  let lobbyMode: LobbyMode = 'new';
  // A finished attempt does not end the player's saved game session.
  const canContinue = (): boolean => profile.hasStartedGame || scene.canContinue();
  if (scene.canContinue() && !profile.hasStartedGame) {
    profile.hasStartedGame = true;
    persist();
  }

  function startRun(): void {
    rewardGranted = false;
    profile.hasStartedGame = true;
    persist();
    scene.restartRun();
  }

  function render(): void {
    overlay.hidden = screen === 'game';
    hud.hidden = screen !== 'game';
    pauseButton.hidden = screen !== 'game';
    screens.main.hidden = screen !== 'main';
    screens.lobby.hidden = screen !== 'lobby';
    screens.settings.hidden = screen !== 'settings';
    screens.exit.hidden = screen !== 'exit';
    screens.result.hidden = screen !== 'result';
    renderCollection();
    continueButton.disabled = !canContinue();
    continueButton.title = canContinue() ? 'Вернуться к текущей арене' : 'Сначала начните новую игру';
    lobbyTitle.textContent = lobbyMode === 'new' ? 'Новая игра' : 'Продолжить';
  }

  function openLobby(mode: LobbyMode): void {
    if (mode === 'continue' && !canContinue()) return;
    lobbyMode = mode;
    screen = 'lobby';
    render();
  }

  function pause(): void {
    if (screen !== 'game') return;
    scene.pauseRun();
    openLobby(canContinue() ? 'continue' : 'new');
  }

  element<HTMLButtonElement>('new-game').addEventListener('click', () => openLobby('new'));
  continueButton.addEventListener('click', () => openLobby('continue'));
  element<HTMLButtonElement>('play-game').addEventListener('click', () => {
    if (lobbyMode === 'new' || !scene.canContinue()) {
      startRun();
    } else {
      scene.resumeRun();
    }
    screen = 'game';
    render();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  element<HTMLButtonElement>('open-settings').addEventListener('click', () => {
    screen = 'settings';
    render();
  });
  element<HTMLButtonElement>('back-main').addEventListener('click', () => {
    screen = 'main';
    render();
  });
  element<HTMLButtonElement>('back-lobby').addEventListener('click', () => {
    screen = 'lobby';
    render();
  });
  element<HTMLButtonElement>('exit-game').addEventListener('click', () => {
    window.close();
    screen = 'exit';
    render();
  });
  element<HTMLButtonElement>('exit-back').addEventListener('click', () => {
    screen = 'main';
    render();
  });
  element<HTMLButtonElement>('result-restart').addEventListener('click', () => {
    startRun();
    screen = 'game';
    render();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  element<HTMLButtonElement>('result-main').addEventListener('click', () => {
    screen = 'main';
    render();
  });
  pauseButton.addEventListener('click', pause);
  gridInput.addEventListener('change', () => scene.setGridVisible(gridInput.checked));

  window.addEventListener('keydown', (event) => {
    if (event.code !== 'Escape') return;
    event.preventDefault();
    if (screen === 'game') pause();
    else if (screen === 'settings') screen = 'lobby';
    else if (screen === 'lobby' || screen === 'exit' || screen === 'result') screen = 'main';
    render();
  });

  render();
  return {
    isPlaying: () => screen === 'game',
    setScore: (score) => {
      scoreValue.textContent = `${score} / ${SNAKE_SETTINGS.applesToWin}`;
    },
    setReady: (ready) => {
      readyHint.hidden = !ready;
    },
    showResult: ({ won, reason, apples }) => {
      if (won && !rewardGranted) { profile.apples += apples; rewardGranted = true; persist(); }
      resultTitle.textContent = won ? 'Уровень пройден' : 'Попытка окончена';
      resultReason.textContent = won ? `${reason}. Начислено ${apples} яблок.` : `${reason}. Награда не начислена.`;
      resultScore.textContent = `${apples} / ${SNAKE_SETTINGS.applesToWin}`;
      screen = 'result';
      render();
    },
  };
}
