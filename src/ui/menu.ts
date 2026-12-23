import { METEORS } from '../settings/meteors';
import { GAUNTLET } from '../settings/gauntlet';
import { BATTLE, type LevelId } from '../settings/battle';
import type { TimeSlowState } from '../game/TimeSlow';
import { TRAINING_SETTINGS } from '../settings/training';
import { TIME_SLOW } from '../settings/abilities';
import slowIconUrl from './assets/time-slow.png';
import type { GameResult, GameScene } from '../game/GameScene';
import { SKINS } from '../settings/skins';
import { loadProfile } from '../game/profile';
import { createInventory } from './inventory';
import { createLevelMap } from './levelMap';
import './levelMap.css';
import { SNAKE_SETTINGS } from '../settings/snake';
import { LEVEL_MAP } from '../settings/levels';
import { CLASSIC, type ClassicOptions } from '../settings/classic';
import { loadClassicOptions, saveClassicOptions } from '../game/classicOptions';
import snakeHeadUrl from '../characters/snake-head.png';
import chargeAbilityUrl from './assets/charged-head.png';
import type { TrainingStage } from '../game/trainingProgress';
import { trackEvent, trackScreen } from './metrika';
import { getVolume, setVolume, playSound } from './sound';

type Screen = 'main' | 'lobby' | 'map' | 'settings' | 'classic' | 'game' | 'pause' | 'exit' | 'result';
type LobbyMode = 'new' | 'continue';

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing menu element: ${id}`);
  return found as T;
}

export type MenuController = {
  isPlaying: () => boolean;
  setLevel: (level: LevelId, defeated: number, apples: number) => void;
  setSlow: (state: TimeSlowState) => void;
  setCharge: (score: number) => void;
  setReady: (ready: boolean) => void;
  showResult: (result: GameResult) => void;
  setTutorial: (stage: TrainingStage | null) => void;
  setTraining: (stage: TrainingStage, progress: number) => void;
  setClassicScore: (apples: number) => void;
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
    classic: element<HTMLElement>('classic-menu'),
    exit: element<HTMLElement>('exit-menu'),
    result: element<HTMLElement>('result-menu'),
  };
  const quickTraining = element<HTMLButtonElement>('quick-training');
  const continueButton = element<HTMLButtonElement>('continue-game');
  const classicBeetles = element<HTMLInputElement>('classic-beetles');
  const classicTraps = element<HTMLInputElement>('classic-traps');
  const classicCharge = element<HTMLInputElement>('classic-charge');
  const classicSlow = element<HTMLInputElement>('classic-slow');
  const classicMeteors = element<HTMLInputElement>('classic-meteors');
  const classicReverse = element<HTMLInputElement>('classic-reverse');
  const savedClassic = loadClassicOptions();
  classicBeetles.value = String(savedClassic.beetles);
  classicTraps.value = String(savedClassic.traps);
  classicCharge.checked = savedClassic.charge;
  classicSlow.checked = savedClassic.slow;
  classicMeteors.checked = savedClassic.meteors;
  classicReverse.checked = savedClassic.reverse;
  classicBeetles.max = String(CLASSIC.maxBeetles);
  classicTraps.max = String(CLASSIC.maxTraps);
  const showClassicCounts = () => {
    element<HTMLElement>('classic-beetles-value').textContent = classicBeetles.value;
    element<HTMLElement>('classic-traps-value').textContent = classicTraps.value;
  };
  const selectedClassicOptions = (): ClassicOptions => ({
    beetles: Number(classicBeetles.value), traps: Number(classicTraps.value),
    charge: classicCharge.checked, slow: classicSlow.checked,
    meteors: classicMeteors.checked, reverse: classicReverse.checked,
  });
  const saveSelection = () => { showClassicCounts(); saveClassicOptions(selectedClassicOptions()); };
  classicBeetles.addEventListener('input', saveSelection);
  classicTraps.addEventListener('input', saveSelection);
  for (const toggle of [classicCharge, classicSlow, classicMeteors, classicReverse]) {
    toggle.addEventListener('change', saveSelection);
  }
  showClassicCounts();
  const lobbyTitle = element<HTMLElement>('lobby-title');
  const gridInput = element<HTMLInputElement>('show-grid');
  const volumeInput = element<HTMLInputElement>('sound-volume');
  const volumeValue = element<HTMLElement>('sound-volume-value');
  volumeInput.value = String(Math.round(getVolume() * 100));
  volumeValue.textContent = `${volumeInput.value}%`;
  volumeInput.addEventListener('input', () => {
    setVolume(Number(volumeInput.value) / 100);
    volumeValue.textContent = `${volumeInput.value}%`;
  });
  volumeInput.addEventListener('change', () => playSound('apple'));
  const readyHint = element<HTMLDivElement>('ready-hint');
  const slowButton = element<HTMLButtonElement>('slow-ability');
  element<HTMLImageElement>('slow-icon').src = slowIconUrl;
  slowButton.addEventListener('click', () => scene.activateSlow());
  const chargeMeter = element<HTMLElement>('charge-meter');
  const tutorial = element<HTMLElement>('tutorial-overlay');
  let tutorialStage: TrainingStage | null = null;
  let currentLevel: LevelId = 1;
  const lessons = {
    1: [`Собери ${TRAINING_SETTINGS.firstStageApples} яблок`, 'Поворачивай стрелками, клавишами WASD или свайпом по полю. Собирай яблоки и избегай стен и собственного хвоста.'],
    2: ['Заряди голову', `Собери ещё ${SNAKE_SETTINGS.applesToCharge - TRAINING_SETTINGS.firstStageApples} яблок. Когда шкала заполнится и голова засияет, атакуй жука. До полного заряда он опасен.`],
    3: ['Зоны ловушек', 'Сначала ловушки выключены, затем включаются после предупреждения. Их зона — клетка ловушки и четыре соседние клетки, диагонали безопасны. Зелёная зона безопасна, жёлтая предупреждает, красная атакует. Обойди ловушки и пройди три светящиеся отметки по порядку: они находятся вне опасных зон. После последней продержись ещё 3,5 секунды. Опасность проверяется по голове.'],
    4: ['Замедли время', 'У первой отметки нажми пробел или кнопку с песочными часами. На 8 секунд движение, жуки и циклы ловушек замедлятся. Пройди отметки в узких проходах между ловушками и на выходе, пока действует способность. Здесь ловушки постоянно активны: обходи красные зоны, замедление их не отключает. После ошибки способность снова готова.'],
  } as const;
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
    scene.setTrapSkins(profile.trap);
    scene.setSkins(profile.snake, profile.apple, profile.beetle);
  }
  const inventory = createInventory(profile, applySkins);
  const persist = inventory.persist;
  applySkins();
  let rewardGranted = false;
  let screen: Screen = 'main';
  let trackedScreen = '';
  let lobbyMode: LobbyMode = 'new';
  // A finished attempt does not end the player's saved game session.
  const canContinue = (): boolean => profile.hasStartedGame || scene.canContinue();
  if (scene.canContinue() && !profile.hasStartedGame) {
    profile.hasStartedGame = true;
    persist();
  }

  function startRun(fromBeginning = false): void {
    rewardGranted = false;
    profile.hasStartedGame = true;
    persist();
    scene.restartRun(fromBeginning);
  }

  const levelMap = createLevelMap(beginLevel, level => profile.levelStars[level - 1]);

  const field = element<HTMLElement>('game');
  let swipe: PointerEvent | null = null;
  field.addEventListener('pointerdown', event => {
    if (screen !== 'game' || tutorialStage !== null || !event.isPrimary || event.button !== 0) return;
    swipe = event;
    field.setPointerCapture(event.pointerId);
  });
  function handleSwipe(event: PointerEvent): void {
    if (swipe?.pointerId !== event.pointerId) return;
    const dx = event.clientX - swipe.clientX;
    const dy = event.clientY - swipe.clientY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SNAKE_SETTINGS.swipeThresholdPx) return;
    swipe = null;
    const code = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft')
      : (dy > 0 ? 'ArrowDown' : 'ArrowUp');
    if (!scene.startCheckpoint(code)) scene.turn(code);
  }
  field.addEventListener('pointermove', handleSwipe);
  function clearSwipe(event: PointerEvent): void {
    if (swipe?.pointerId === event.pointerId) swipe = null;
  }
  field.addEventListener('pointerup', event => {
    handleSwipe(event);
    clearSwipe(event);
  });
  field.addEventListener('pointercancel', clearSwipe);
  field.addEventListener('lostpointercapture', clearSwipe);

  function render(): void {
    if (screen !== 'game' || tutorialStage !== null) swipe = null;
    const virtualScreen = screen === 'game' || screen === 'pause' || screen === 'result'
      ? `${scene.getMode()}/${screen}${scene.getMode() === 'campaign' ? `/level-${scene.getLevel()}` : ''}` : screen;
    if (virtualScreen !== trackedScreen) { trackScreen(virtualScreen); trackedScreen = virtualScreen; }
    overlay.hidden = screen === 'game';
    overlay.classList.toggle('is-game-overlay', screen === 'pause' || screen === 'result');
    hud.hidden = screen !== 'game' && screen !== 'pause' && screen !== 'result';
    hud.classList.toggle('is-paused', screen !== 'game');
    pauseButton.hidden = screen !== 'game';
    tutorial.hidden = screen !== 'game' || tutorialStage === null;
    screens.pause.hidden = screen !== 'pause';
    screens.main.hidden = screen !== 'main';
    screens.lobby.hidden = screen !== 'lobby';
    screens.map.hidden = screen !== 'map';
    screens.settings.hidden = screen !== 'settings';
    screens.classic.hidden = screen !== 'classic';
    screens.exit.hidden = screen !== 'exit';
    screens.result.hidden = screen !== 'result';
    inventory.render();
    const continuing = canContinue();
    element<HTMLElement>('main-caption').textContent = continuing ? 'АРКАДНАЯ ИГРА' : `ПЕРВАЯ ЦЕЛЬ — СОБЕРИ ${TRAINING_SETTINGS.firstStageApples} ЯБЛОК`;
    quickTraining.hidden = continuing;
    continueButton.hidden = !continuing;
    continueButton.disabled = !continuing;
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
  quickTraining.addEventListener('click', () => {
    if (canContinue()) return;
    lobbyMode = 'new';
    beginLevel(1);
  });
  continueButton.addEventListener('click', () => openLobby('continue'));
  function beginLevel(level: LevelId): void {
    if (scene.getMode() === 'classic' && lobbyMode === 'continue' && scene.resumeCampaign(level)) {
      rewardGranted = false;
    } else if (scene.getMode() === 'classic' || level !== scene.getLevel()) {
      rewardGranted = false;
      profile.hasStartedGame = true; persist();
      scene.startLevel(level);
    } else if (lobbyMode === 'new' || !scene.canContinue()) {
      startRun(lobbyMode === 'new');
    } else {
      scene.resumeRun();
    }
    screen = 'game';
    lobbyMode = 'continue';
    render();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  element<HTMLButtonElement>('play-game').addEventListener('click', () => {
    screen = 'map';
    render();
    levelMap.open();
  });
  element<HTMLButtonElement>('classic-game').addEventListener('click', () => {
    screen = 'classic';
    render();
    classicBeetles.focus();
  });
  element<HTMLButtonElement>('classic-start').addEventListener('click', () => {
    const options = selectedClassicOptions();
    saveClassicOptions(options);
    rewardGranted = false;
    scene.startClassic(options);
    screen = 'game';
    render();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  element<HTMLButtonElement>('classic-back').addEventListener('click', () => {
    screen = 'lobby';
    render();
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
    trackEvent('restart', { mode: scene.getMode(), level: scene.getLevel() });
    startRun();
    screen = 'game';
    render();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  element<HTMLButtonElement>('result-main').addEventListener('click', () => {
    screen = scene.getMode() === 'classic' ? 'classic' : 'map';
    render();
    if (screen === 'map') levelMap.open();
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
    screen = 'lobby';
    render();
  });
  pauseButton.addEventListener('click', pause);
  element<HTMLButtonElement>('tutorial-start').addEventListener('click', () => scene.dismissTutorial());
  window.addEventListener('keydown', (event) => {
    if (screen !== 'game') return;
    if (tutorialStage === null) return;
    if (event.code !== 'Tab' && event.code !== 'Enter' && event.code !== 'Space') event.preventDefault();
    event.stopImmediatePropagation();
    // Only the visible button confirms a lesson. Allow its keyboard activation.
  }, true);
  gridInput.addEventListener('change', () => scene.setGridVisible(gridInput.checked));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'game' && tutorialStage === null) pause();
  });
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
    else if (screen === 'settings' || screen === 'map' || screen === 'classic') screen = 'lobby';
    else if (screen === 'lobby' || screen === 'exit' || screen === 'result') screen = 'main';
    render();
  });

  render();
  return {
    isPlaying: () => screen === 'game',
    setClassicScore: (apples) => {
      slowButton.hidden = !scene.getClassicOptions().slow;
      element<HTMLElement>('charge-panel').hidden = !scene.getClassicOptions().charge;
      element<HTMLElement>('training-stage-label').textContent = 'ОБЫЧНЫЙ РЕЖИМ';
      trainingGoal.textContent = `Яблоки ${apples}`;
    },
    setLevel: (level, defeated, apples) => {
      currentLevel = level;
      if (level >= 3) {
        slowButton.hidden = false;
        element<HTMLElement>('charge-panel').hidden = true;
        element<HTMLElement>('training-stage-label').textContent = level === 5 ? 'УРОВЕНЬ 5 · РЕВЕРС' : level === 4 ? 'УРОВЕНЬ 4 · МЕТЕОРИТЫ' : 'УРОВЕНЬ 3 · ЛОВУШКИ';
        trainingGoal.textContent = `Яблоки ${apples} / ${level >= 4 ? METEORS.appleGoal : GAUNTLET.appleGoal}`;
      }
      if (level === 2) {
        slowButton.hidden = false;
        element<HTMLElement>('charge-panel').hidden = false;
        element<HTMLElement>('training-stage-label').textContent = 'УРОВЕНЬ 2 · АТАКА ЖУКОВ';
        trainingGoal.textContent = `Жуки ${defeated} / ${BATTLE.routes.length}`;
      }
    },
    setSlow: ({ remaining, cooldown }) => {
      const active = remaining > 0;
      slowButton.classList.toggle('is-active', active);
      slowButton.disabled = cooldown > 0;
      const label = active ? `Замедление · ${Math.ceil(remaining / 1000)} с` : cooldown > 0 ? `Зарядка · ${Math.ceil(cooldown / 1000)} с` : 'Готово · Пробел';
      const status = element<HTMLElement>('slow-status');
      if (status.textContent !== label) status.textContent = label;
      element<HTMLElement>('slow-fill').style.width = `${100 * (active ? remaining / (scene.getMode() === 'campaign' && currentLevel === 1 ? TIME_SLOW.trainingDurationMs : TIME_SLOW.durationMs) : 1 - cooldown / TIME_SLOW.cooldownMs)}%`;
      slowButton.setAttribute('aria-label', `Поток времени. ${label}`);
    },
    setTutorial: (stage) => {
      tutorialStage = stage;
      if (stage !== null) {
        element<HTMLElement>('tutorial-step').textContent = stage === 2
          ? `ЯБЛОКИ ${TRAINING_SETTINGS.firstStageApples} / ${TRAINING_SETTINGS.firstStageApples} · ЭТАП 2 ИЗ 4`
          : `ОБУЧЕНИЕ · ЭТАП ${stage} ИЗ 4`;
        element<HTMLElement>('tutorial-title').textContent = lessons[stage][0];
        element<HTMLElement>('tutorial-description').textContent = lessons[stage][1];
      }
      render();
      if (!tutorial.hidden) element<HTMLButtonElement>('tutorial-start').focus({ preventScroll: true });
    },
    setTraining: (stage, progress) => {
      slowButton.hidden = stage !== 4;
      element<HTMLElement>('charge-panel').hidden = stage !== 2;
      element<HTMLElement>('training-stage-label').textContent = `ОБУЧЕНИЕ · ${stage} / 4`;
      if (stage === 1) {
        trainingGoal.textContent = `Яблоки ${progress} / ${TRAINING_SETTINGS.firstStageApples}`;
      } else if (stage === 2) {
        trainingGoal.textContent = 'Победи жука';
      } else {
        const goal = stage === 3 ? TRAINING_SETTINGS.dodgesToWin : TRAINING_SETTINGS.slowPassage.length;
        trainingGoal.textContent = progress === goal ? 'Продержись 3,5 с' : `Проход ${progress} / ${goal}`;
      }
    },
    setCharge: (score) => {
      const charged = score >= SNAKE_SETTINGS.applesToCharge;
      const charge = Math.max(0, Math.min(score, SNAKE_SETTINGS.applesToCharge));
      chargeMeter.setAttribute('aria-valuenow', String(charge));
      chargeMeter.setAttribute('aria-valuetext', charged ? 'Голова заряжена' : `${charge} из ${SNAKE_SETTINGS.applesToCharge}`);
      chargeMeter.classList.toggle('is-charged', charged);
      chargeMeter.style.setProperty('--charge-cutoff', `${100 - charge / SNAKE_SETTINGS.applesToCharge * 100}%`);
      chargeMeter.style.setProperty('--charge-strength', String(charge / SNAKE_SETTINGS.applesToCharge));
      chargeCells.forEach((cell, index) => cell.classList.toggle('is-filled', index < charge));
    },
    setReady: (ready) => {
      readyHint.hidden = !ready;
      if (!ready) return;
      const hints = {
        1: 'Попробуй ещё раз.',
        2: `Победи ${BATTLE.routes.length} жуков. Для каждой атаки собери ${SNAKE_SETTINGS.applesToCharge} яблок.`,
        3: `Собери ${GAUNTLET.appleGoal} яблок. Успей покинуть зону ловушки до красной вспышки.`,
        4: `Собери ${METEORS.appleGoal} яблок. Уведи всю змейку с золотых меток и обходи горячие кратеры.`,
        5: `Собери ${METEORS.appleGoal} яблок. Береги всю змейку от метеоритов. Голубой хвост скоро станет головой!`,
      };
      const classic = scene.getMode() === 'classic';
      const goal = classic ? `Собирай яблоки. На поле их до ${CLASSIC.appleCount}.` : hints[currentLevel];
      const slow = classic ? scene.getClassicOptions().slow : currentLevel !== 1 || !slowButton.hidden;
      readyHint.textContent = [goal, slow ? 'Замедление — пробел или часы.' : '', 'Для старта нажми стрелку или проведи по полю.'].filter(Boolean).join(' ');
    },
    showResult: ({ won, reason, apples, level = 1, reward = LEVEL_MAP.completionReward, mode = 'campaign' }) => {
      if (mode === 'classic') {
        resultTitle.textContent = won ? 'Поле заполнено!' : 'Попытка окончена';
        resultStars.hidden = true;
        resultReason.textContent = reason;
        resultScore.textContent = String(apples);
        element<HTMLElement>('result-level-label').textContent = 'ОБЫЧНЫЙ РЕЖИМ · РЕЗУЛЬТАТ';
        element<HTMLButtonElement>('result-main').textContent = 'К настройкам ←';
        screen = 'result'; render();
        element<HTMLButtonElement>('result-main').focus({ preventScroll: true });
        return;
      }
      element<HTMLButtonElement>('result-main').textContent = 'На карту ←';
      if (won && !rewardGranted) {
        const completed = profile.levelStars.every(stars => stars > 0);
        profile.apples += reward;
        profile.levelStars[level - 1] = 3;
        profile.stars = profile.levelStars[0];
        rewardGranted = true;
        persist();
        if (!completed && profile.levelStars.every(stars => stars > 0)) {
          trackEvent('campaign_completed', { mode: 'campaign', level, levels_completed: LEVEL_MAP.levelCount });
        }
      }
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
      resultReason.textContent = won ? `${reason}. Начислено ${reward} яблок.` : `${reason}. Награда не начислена.`;
      resultScore.textContent = level !== 1 ? `${apples}` : `${apples} / ${SNAKE_SETTINGS.applesToCharge}`;
      element<HTMLElement>('result-level-label').textContent = `АРЕНА 0${level} · РЕЗУЛЬТАТ`;
      screen = 'result';
      render();
      element<HTMLButtonElement>('result-main').focus({ preventScroll: true });
    },
  };
}
