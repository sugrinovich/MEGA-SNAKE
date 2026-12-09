import type { GameResult, GameScene } from '../game/GameScene';
import { SKINS } from '../settings/skins';
import { loadProfile } from '../game/profile';
import { createInventory } from './inventory';
import { createLevelMap } from './levelMap';
import './levelMap.css';
import { SNAKE_SETTINGS } from '../settings/snake';
import snakeHeadUrl from '../characters/snake-head.png';
import chargeAbilityUrl from './assets/charged-head.png';

type Screen = 'main' | 'lobby' | 'map' | 'settings' | 'game' | 'pause' | 'exit' | 'result';
type LobbyMode = 'new' | 'continue';

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing menu element: ${id}`);
  return found as T;
}

export type MenuController = {
  isPlaying: () => boolean;
  setCharge: (score: number) => void;
  setReady: (ready: boolean) => void;
  showResult: (result: GameResult) => void;
};

export function createMenu(scene: GameScene): MenuController {
  const overlay = element<HTMLDivElement>('menu');
  const hud = element<HTMLDivElement>('game-hud');
  const pauseButton = element<HTMLButtonElement>('pause-button');
  const screens = {
    pause: element<HTMLElement>('pause-menu'),
    main: element<HTMLElement>('main-menu'),
    lobby: element<HTMLElement>('lobby-menu'),
    map: element<HTMLElement>('map-menu'),
    settings: element<HTMLElement>('settings-menu'),
    exit: element<HTMLElement>('exit-menu'),
    result: element<HTMLElement>('result-menu'),
  };
  const continueButton = element<HTMLButtonElement>('continue-game');
  const lobbyTitle = element<HTMLElement>('lobby-title');
  const gridInput = element<HTMLInputElement>('show-grid');
  const readyHint = element<HTMLDivElement>('ready-hint');
  const chargeMeter = element<HTMLElement>('charge-meter');
  const chargeHead = element<HTMLImageElement>('charge-head');
  chargeHead.src = chargeAbilityUrl;
  element<HTMLImageElement>('charge-head-lit').src = chargeAbilityUrl;
  const chargeSegments = element<HTMLElement>('charge-segments');
  chargeMeter.setAttribute('aria-valuemax', String(SNAKE_SETTINGS.applesToCharge));
  chargeSegments.replaceChildren();
  const chargeCells = Array.from({ length: SNAKE_SETTINGS.applesToCharge }, () => {
    const cell = document.createElement('span');
    cell.className = 'charge-cell';
    chargeSegments.append(cell);
    return cell;
  });
  const trainingGoal = element<HTMLElement>('training-goal');
  const resultTitle = element<HTMLElement>('result-title');
  const resultStars = element<HTMLElement>('result-stars');
  const resultReason = element<HTMLElement>('result-reason');
  const resultScore = element<HTMLElement>('result-score');

  element<HTMLImageElement>('brand-snake').src = snakeHeadUrl;

  const profile = loadProfile();
  function applySkins(): void {
    const snakeSkin = SKINS.find(s => s.id === profile.snake)!;
    scene.setSkins(snakeSkin.tint, SKINS.find(s => s.id === profile.apple)!.tint);
  }
  const inventory = createInventory(profile, applySkins);
  const persist = inventory.persist;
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

  const levelMap = createLevelMap(beginLevel, () => profile.stars);

  function render(): void {
    overlay.hidden = screen === 'game';
    overlay.classList.toggle('is-game-overlay', screen === 'pause' || screen === 'result');
    hud.hidden = screen !== 'game' && screen !== 'pause' && screen !== 'result';
    hud.classList.toggle('is-paused', screen !== 'game');
    pauseButton.hidden = screen !== 'game';
    screens.pause.hidden = screen !== 'pause';
    screens.main.hidden = screen !== 'main';
    screens.lobby.hidden = screen !== 'lobby';
    screens.map.hidden = screen !== 'map';
    screens.settings.hidden = screen !== 'settings';
    screens.exit.hidden = screen !== 'exit';
    screens.result.hidden = screen !== 'result';
    inventory.render();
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
    screen = 'pause';
    render();
    element<HTMLButtonElement>('pause-resume').focus();
  }

  element<HTMLButtonElement>('new-game').addEventListener('click', () => openLobby('new'));
  continueButton.addEventListener('click', () => openLobby('continue'));
  function beginLevel(): void {
    if (lobbyMode === 'new' || !scene.canContinue()) {
      startRun();
    } else {
      scene.resumeRun();
    }
    screen = 'game';
    render();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  element<HTMLButtonElement>('play-game').addEventListener('click', () => {
    screen = 'map';
    render();
    levelMap.open();
  });
  element<HTMLButtonElement>('map-back').addEventListener('click', () => {
    screen = 'lobby';
    render();
    element<HTMLButtonElement>('play-game').focus();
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
    screen = 'map';
    render();
    levelMap.open();
  });
  function resume(): void {
    if (screen !== 'pause') return;
    scene.resumeRun();
    screen = 'game';
    render();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  element<HTMLButtonElement>('pause-resume').addEventListener('click', resume);
  element<HTMLButtonElement>('pause-exit').addEventListener('click', () => {
    screen = 'main';
    render();
  });
  pauseButton.addEventListener('click', pause);
  gridInput.addEventListener('change', () => scene.setGridVisible(gridInput.checked));

  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyP') {
      if (event.repeat) return;
      if (screen === 'game' || screen === 'pause') {
        event.preventDefault();
        if (screen === 'game') pause(); else resume();
      }
      return;
    }
    if (event.code !== 'Escape' || event.repeat) return;
    event.preventDefault();
    if (screen === 'game') pause();
    else if (screen === 'pause') { resume(); return; }
    else if (screen === 'settings' || screen === 'map') screen = 'lobby';
    else if (screen === 'lobby' || screen === 'exit' || screen === 'result') screen = 'main';
    render();
  });

  render();
  return {
    isPlaying: () => screen === 'game',
    setCharge: (score) => {
      const charged = score >= SNAKE_SETTINGS.applesToCharge;
      const charge = Math.max(0, Math.min(score, SNAKE_SETTINGS.applesToCharge));
      chargeMeter.setAttribute('aria-valuenow', String(charge));
      chargeMeter.setAttribute('aria-valuetext', charged ? 'Голова заряжена' : `${charge} из ${SNAKE_SETTINGS.applesToCharge}`);
      chargeMeter.classList.toggle('is-charged', charged);
      chargeMeter.style.setProperty('--charge-cutoff', `${100 - charge / SNAKE_SETTINGS.applesToCharge * 100}%`);
      chargeMeter.style.setProperty('--charge-strength', String(charge / SNAKE_SETTINGS.applesToCharge));
      chargeCells.forEach((cell, index) => cell.classList.toggle('is-filled', index < charge));
      trainingGoal.textContent = charged ? 'Атакуй жука' : 'Собери яблоки';
    },
    setReady: (ready) => {
      readyHint.hidden = !ready;
    },
    showResult: ({ won, reason, apples }) => {
      if (won && !rewardGranted) { profile.apples += apples; profile.stars = 3; rewardGranted = true; persist(); }
      resultTitle.textContent = won ? 'Раунд пройден!' : 'Попытка окончена';
      resultStars.hidden = !won;
      resultStars.replaceChildren();
      if (won) {
        for (let i = 0; i < 3; i += 1) {
          const star = document.createElement('span');
          star.textContent = '★';
          star.setAttribute('aria-hidden', 'true');
          star.style.animationDelay = `${250 + i * 450}ms`;
          resultStars.append(star);
        }
      }
      resultReason.textContent = won ? `${reason}. Начислено ${apples} яблок.` : `${reason}. Награда не начислена.`;
      resultScore.textContent = `${apples} / ${SNAKE_SETTINGS.applesToCharge}`;
      screen = 'result';
      render();
      element<HTMLButtonElement>('result-main').focus({ preventScroll: true });
    },
  };
}
