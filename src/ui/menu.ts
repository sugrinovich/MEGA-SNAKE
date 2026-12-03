import type { GameScene } from '../game/GameScene';
import snakeHeadUrl from '../characters/snake-head.png';
import appleUrl from '../game/apple.png';

type Screen = 'main' | 'lobby' | 'settings' | 'game' | 'exit';
type LobbyMode = 'new' | 'continue';

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing menu element: ${id}`);
  return found as T;
}

export function createMenu(scene: GameScene): { isPlaying: () => boolean } {
  const overlay = element<HTMLDivElement>('menu');
  const pauseButton = element<HTMLButtonElement>('pause-button');
  const screens = {
    main: element<HTMLElement>('main-menu'),
    lobby: element<HTMLElement>('lobby-menu'),
    settings: element<HTMLElement>('settings-menu'),
    exit: element<HTMLElement>('exit-menu'),
  };
  const continueButton = element<HTMLButtonElement>('continue-game');
  const lobbyTitle = element<HTMLElement>('lobby-title');
  const gridInput = element<HTMLInputElement>('show-grid');
  element<HTMLImageElement>('snake-preview').src = snakeHeadUrl;
  element<HTMLImageElement>('apple-preview').src = appleUrl;

  let screen: Screen = 'main';
  let lobbyMode: LobbyMode = 'new';
  let hasSession = false;

  const canContinue = (): boolean => hasSession && scene.canContinue();

  function render(): void {
    overlay.hidden = screen === 'game';
    pauseButton.hidden = screen !== 'game';
    screens.main.hidden = screen !== 'main';
    screens.lobby.hidden = screen !== 'lobby';
    screens.settings.hidden = screen !== 'settings';
    screens.exit.hidden = screen !== 'exit';
    continueButton.disabled = !canContinue();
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
    if (lobbyMode === 'new') {
      scene.restartRun();
      hasSession = true;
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
  pauseButton.addEventListener('click', pause);
  gridInput.addEventListener('change', () => scene.setGridVisible(gridInput.checked));

  window.addEventListener('keydown', (event) => {
    if (event.code !== 'Escape') return;
    event.preventDefault();
    if (screen === 'game') pause();
    else if (screen === 'settings') screen = 'lobby';
    else if (screen === 'lobby' || screen === 'exit') screen = 'main';
    render();
  });

  render();
  return { isPlaying: () => screen === 'game' };
}
