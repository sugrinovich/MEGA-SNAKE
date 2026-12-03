import type { GameResult, GameScene } from '../game/GameScene';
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
  element<HTMLImageElement>('snake-preview').src = snakeHeadUrl;
  element<HTMLImageElement>('brand-snake').src = snakeHeadUrl;
  element<HTMLImageElement>('apple-preview').src = appleUrl;
  element<HTMLImageElement>('hud-apple').src = appleUrl;

  let screen: Screen = 'main';
  let lobbyMode: LobbyMode = 'new';
  let hasSession = false;

  const canContinue = (): boolean => hasSession && scene.canContinue();

  function render(): void {
    overlay.hidden = screen === 'game';
    hud.hidden = screen !== 'game';
    pauseButton.hidden = screen !== 'game';
    screens.main.hidden = screen !== 'main';
    screens.lobby.hidden = screen !== 'lobby';
    screens.settings.hidden = screen !== 'settings';
    screens.exit.hidden = screen !== 'exit';
    screens.result.hidden = screen !== 'result';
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
  element<HTMLButtonElement>('result-restart').addEventListener('click', () => {
    scene.restartRun();
    hasSession = true;
    screen = 'game';
    render();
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
      resultTitle.textContent = won ? 'Уровень пройден' : 'Попытка окончена';
      resultReason.textContent = reason;
      resultScore.textContent = `${apples} / ${SNAKE_SETTINGS.applesToWin}`;
      screen = 'result';
      render();
    },
  };
}
