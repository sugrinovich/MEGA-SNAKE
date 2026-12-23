import effectsUrl from './effects.png';
import { EFFECT } from './effects';
import meteorUrl from './meteor.png';
import Phaser from 'phaser';
import { METEORS } from '../settings/meteors';
import { cycleMs, drawShower, impactEnd, meteorHit, startShower, type Shower } from './meteors';
import { GAUNTLET } from '../settings/gauntlet';
import { CLASSIC, type ClassicOptions } from '../settings/classic';
import { generateClassicLayout, type ClassicLayout } from './classicLayout';
import { classicTrapPhases } from './classicTrapPhases';
import { LEVEL_MAP } from '../settings/levels';
import { BATTLE, type LevelId } from '../settings/battle';
import { BattleLevel } from './BattleLevel';
import { DEFAULT_TRAPS } from '../settings/skins';
import { TIME_SLOW } from '../settings/abilities';
import { TimeSlow, type TimeSlowState } from './TimeSlow';
import { SNAKE_SETTINGS } from '../settings/snake';
import snakeHeadUrl from '../characters/snake-head.png';
import snakeBodyUrl from '../characters/snake-body.png';
import appleUrl from './apple.png';
import jungleUrl from '../ui/assets/wood-bg.png';
import arenaUrl from './arena.png';
import { loadRun, saveRun } from './savedRun';
import { loadTrainingCheckpoint, saveTrainingCheckpoint, type TrainingStage } from './trainingProgress';
import { TrainingTrap } from './TrainingTrap';
import { TRAPS } from '../settings/traps';
import { inTrapRange, trapPhase, trapSafeRemaining } from './trapCycle';
import spikesUrl from './trap-spikes.png';
import flowerUrl from './trap-flower.png';
import sporesUrl from './trap-spores.png';
import { TRAINING_SETTINGS } from '../settings/training';
import { TrainingMob } from '../characters/TrainingMob';
import mobUrl from '../characters/jungle-beetle.png';
import { trackClassicStart, trackEvent } from '../ui/metrika';
import { playSound } from '../ui/sound';
import { SKIN_ART } from './skinArt';
import { SKINS } from '../settings/skins';

type Cell = { x: number; y: number };
type Direction = Cell;
type GameStatus = 'intro' | 'ready' | 'playing' | 'celebrating' | 'dying' | 'paused' | 'won' | 'lost';
type BoardLayout = { x: number; y: number; cellSize: number };

export type GameResult = { won: boolean; reason: string; apples: number; level?: LevelId; reward?: number; mode?: 'campaign' | 'classic' };

export type GameSceneCallbacks = {
  isGameActive: () => boolean;
  onChargeChange: (score: number) => void;
  onReadyChange: (ready: boolean) => void;
  onResult: (result: GameResult) => void;
  onTutorialChange?: (stage: TrainingStage | null) => void;
  onLevelChange?: (level: LevelId, defeated: number, apples: number) => void;
  onSlowChange?: (state: TimeSlowState) => void;
  onTrainingChange?: (stage: TrainingStage, progress: number) => void;
  onClassicScore?: (apples: number) => void;
};

const CARDINAL_DIRECTIONS: Direction[] = [
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
];

const DIRECTIONS: Record<string, Direction> = {
  ArrowUp: CARDINAL_DIRECTIONS[0],
  ArrowDown: CARDINAL_DIRECTIONS[1],
  ArrowLeft: CARDINAL_DIRECTIONS[2],
  ArrowRight: CARDINAL_DIRECTIONS[3],
  KeyW: CARDINAL_DIRECTIONS[0],
  KeyS: CARDINAL_DIRECTIONS[1],
  KeyA: CARDINAL_DIRECTIONS[2],
  KeyD: CARDINAL_DIRECTIONS[3],
};

function sameCell(a: Cell, b: Cell): boolean {
  return a.x === b.x && a.y === b.y;
}

function createRunId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export class GameScene extends Phaser.Scene {
  private mode: 'campaign' | 'classic' = 'campaign';
  private classicOptions: ClassicOptions = { ...CLASSIC.defaults };
  private classicLayout: ClassicLayout = { traps: [], routes: [] };
  private classicPhases: ReturnType<typeof classicTrapPhases> = [];
  private classicPhaseTime = -1;
  private classicPhaseDirty = true;
  private checkpoint: TrainingStage = loadTrainingCheckpoint();
  private stage: TrainingStage = 1;
  private dodges = 0;
  private meteorSprites: { rock: Phaser.GameObjects.Image; mark: Phaser.GameObjects.Image }[] = [];
  private shower?: Shower;
  private reverseSteps = 0;
  private trapTime = 0;
  private savedRun = loadRun();
  private level: LevelId = this.savedRun?.level ?? 1;
  private battle: BattleLevel | null = null;
  private runAvailable = this.savedRun !== null || this.checkpoint > 1;
  private resumeOnCreate = false;
  private snake: Cell[] = [];
  private previousSnake: Cell[] = [];
  private direction: Direction = DIRECTIONS.ArrowRight;
  private turnQueue: Direction[] = [];
  private apple: Cell | null = null;
  private classicApples: Cell[] = [];
  private slow = new TimeSlow();
  private trapSkins = [...DEFAULT_TRAPS];
  private slowPassed = 0;
  private finishSurvivalTime = 0;
  private courseTraps: TrainingTrap[] = [];
  private retryCheckpoint = false;
  private status: GameStatus = 'intro';
  private statusBeforePause: 'intro' | 'ready' | 'playing' | 'celebrating' | 'dying' = 'ready';
  private deathTime = 0;
  private deathReason = '';
  private victoryTime = 0;
  private gridVisible = true;
  private applesCollected = 0;
  private charge = 0;
  private timeSinceStep = 0;
  private animationTime = 0;
  private glowTime = 0;
  private layout: BoardLayout = { x: 0, y: 0, cellSize: 32 };
  private snakeTint = 0xffffff;
  private appleTint = 0xffffff;
  private snakeSkinId = 'emerald';
  private appleSkinId = 'ruby';
  private beetleSkinId = 'jungle-beetle';
  private runId: string = createRunId();
  private activeMs = 0;
  private runStarted = false;
  private arenaBackdrop!: Phaser.GameObjects.Image;
  private arenaFrame!: Phaser.GameObjects.Image;
  private boardGraphics!: Phaser.GameObjects.Graphics;
  private glowGraphics!: Phaser.GameObjects.Graphics;
  private headSprite!: Phaser.GameObjects.Image;
  private bodySprites: Phaser.GameObjects.Rope[] = [];
  private tailSprite!: Phaser.GameObjects.Rope;
  private appleSprite!: Phaser.GameObjects.Image;
  private classicAppleSprites: Phaser.GameObjects.Image[] = [];
  private mob!: TrainingMob;
  private chargeGraphics!: Phaser.GameObjects.Graphics;

  constructor(private readonly callbacks: GameSceneCallbacks) {
    super('GameScene');
  }

  preload(): void {
    if (!this.textures.exists('effects')) {
      this.load.spritesheet('effects', effectsUrl, { frameWidth: EFFECT.size, frameHeight: EFFECT.size });
    }
    if (this.meteorsEnabled && !this.textures.exists('meteor')) this.load.image('meteor', meteorUrl);
    if (!this.textures.exists('jungle')) this.load.image('jungle', jungleUrl);
    if (!this.textures.exists('arena-frame')) this.load.image('arena-frame', arenaUrl);
    if (!this.textures.exists('snake-head')) this.load.image('snake-head', snakeHeadUrl);
    if (!this.textures.exists('snake-body')) this.load.image('snake-body', snakeBodyUrl);
    [spikesUrl, flowerUrl, sporesUrl].forEach((url, index) => {
      if (!this.textures.exists(`trap-${index}`)) this.load.image(`trap-${index}`, url);
    });
    if (!this.textures.exists('apple')) this.load.image('apple', appleUrl);
    if (!this.textures.exists('training-mob')) this.load.image('training-mob', mobUrl);
    for (const skin of SKINS) {
      if (['emerald', 'forest', 'ruby', 'sunset', 'jungle-beetle', ...DEFAULT_TRAPS].includes(skin.id)) continue;
      const key = `skin-${skin.id}`;
      if (!this.textures.exists(key)) this.load.image(key, SKIN_ART[skin.id]);
    }
  }

  create(): void {
    const body = this.textures.get('snake-body');
    if (!body.has('open-ends')) body.add('open-ends', 0, 32, 0, 256, 166);
    this.animationTime = 0;
    this.glowTime = 0;
    this.victoryTime = 0;
    this.deathTime = 0;
    this.deathReason = '';
    this.stage = this.mode === 'classic' || this.level !== 1 ? 1 : this.checkpoint;
    this.dodges = 0;
    this.slowPassed = 0;
    this.finishSurvivalTime = 0;
    if (this.mode === 'classic' || this.stage === 4 || this.level !== 1) this.slow = new TimeSlow();
    this.trapTime = 0;
    this.classicPhaseDirty = true;
    const { columns, rows, startingLength } = SNAKE_SETTINGS;
    const startX = Math.floor(columns / 3) + (this.stage === 4 ? TRAINING_SETTINGS.slowStartOffsetX : 0);
    const startY = Math.floor(rows / 2);

    const checkpointScore = this.stage === 1 ? 0 : this.stage === 2 ? TRAINING_SETTINGS.firstStageApples : SNAKE_SETTINGS.applesToCharge;
    const length = startingLength + checkpointScore;
    this.snake = Array.from({ length }, (_, index) => index <= startX
      ? { x: startX - index, y: startY }
      : { x: index - startX - 1, y: startY - 1 });
    this.previousSnake = this.snake.map((segment) => ({ ...segment }));
    this.direction = DIRECTIONS.ArrowRight;
    this.turnQueue = [];
    this.apple = null;
    this.classicApples = [];
    this.status = this.mode === 'classic' || this.level !== 1 || this.retryCheckpoint ? 'ready' : 'intro';
    this.retryCheckpoint = false;
    this.applesCollected = checkpointScore;
    this.charge = this.stage === 2 ? checkpointScore : 0;
    this.timeSinceStep = 0;

    this.shower = this.savedRun?.shower;
    this.reverseSteps = this.reverseEnabled ? this.savedRun?.reverseSteps ?? this.nextReverseSteps() : 0;
    const savedMob = this.savedRun?.mob;
    const savedBattle = this.savedRun?.battle;
    if (this.savedRun && this.mode === 'campaign') {
      this.runId = this.savedRun.runId ?? createRunId();
      this.activeMs = this.savedRun.activeMs ?? 0;
      this.runStarted = this.savedRun.started;
      Object.assign(this.slow, this.savedRun.slow ?? { remaining: 0, cooldown: 0 });
      this.snake = this.savedRun.snake;
      this.previousSnake = this.snake.map(segment => ({ ...segment }));
      this.direction = this.savedRun.direction;
      this.apple = this.savedRun.apple;
      this.applesCollected = this.savedRun.score;
      this.stage = this.savedRun.stage ?? (this.savedRun.score >= TRAINING_SETTINGS.firstStageApples ? 2 : 1);
      if (this.level === 1) { this.checkpoint = this.stage; saveTrainingCheckpoint(this.stage); }
      this.charge = this.level === 2 || this.stage === 2 ? (this.savedRun.charge ?? this.savedRun.score) : 0;
      this.dodges = this.savedRun.dodges ?? 0;
      this.slowPassed = this.savedRun.slowPassed ?? 0;
      this.finishSurvivalTime = this.savedRun.finishSurvivalTime ?? 0;
      this.trapTime = this.savedRun.trapTime ?? 0;
      this.statusBeforePause = this.savedRun.started ? 'playing' : this.savedRun.intro === false ? 'ready' : 'intro';
      this.status = this.resumeOnCreate ? this.statusBeforePause : 'paused';
      this.timeSinceStep = 0;
      this.savedRun = null;
    }
    this.resumeOnCreate = false;
    this.classicLayout = this.mode === 'classic'
      ? generateClassicLayout(this.classicOptions, this.snake) : { traps: [], routes: [] };

    this.updateLayout();
    this.arenaBackdrop = this.add.image(0, 0, 'jungle').setOrigin(0);
    this.arenaFrame = this.add.image(0, 0, 'arena-frame');
    this.boardGraphics = this.add.graphics();
    this.drawBoard();
    this.glowGraphics = this.add.graphics();
    this.bodySprites = [];
    this.tailSprite = this.add.rope(0, 0, 'snake-body', 'open-ends').setDepth(2);
    this.appleSprite = this.add.image(0, 0, 'apple').setDepth(3);
    this.classicAppleSprites = this.mode === 'classic'
      ? Array.from({ length: CLASSIC.appleCount - 1 }, () => this.add.image(0, 0, 'apple').setDepth(3).setVisible(false)) : [];
    this.headSprite = this.add.image(0, 0, 'snake-head').setDepth(4);
    this.meteorSprites = this.meteorsEnabled
      ? Array.from({ length: METEORS.count }, () => ({
          rock: this.add.image(0, 0, 'meteor').setDepth(1).setVisible(false),
          mark: this.add.image(0, 0, 'effects', EFFECT.target).setDepth(.5).setVisible(false),
        }))
      : [];
    this.chargeGraphics = this.add.graphics().setDepth(5);
    this.mob = new TrainingMob(this, savedMob ?? this.findMobCell());
    this.battle = this.mode === 'classic' && this.classicOptions.beetles > 0
      ? new BattleLevel(this, undefined, this.classicLayout.routes, false)
      : this.mode === 'campaign' && this.level === 2 ? new BattleLevel(this,savedBattle) : null;
    // Old saves may contain a target on an apple. Restart that wave with a full warning.
    if (this.apple && this.reservedForMeteor(this.apple)) this.shower = undefined;
    this.courseTraps = this.trapCells.map(() => new TrainingTrap(this));
    if (this.apple && ((this.level !== 3 && this.trapCells.some(trap => inTrapRange(this.apple!,trap)))
      || (this.level === 2 && BATTLE.routes.some(route=>route.some(cell=>sameCell(cell,this.apple!)))))) {
      this.apple = null;
      this.spawnApple();
    }
    this.updateSpriteSizes();
    this.setSkins(this.snakeSkinId, this.appleSkinId, this.beetleSkinId);
    this.drawPieces();
    this.callbacks.onChargeChange(this.charge);
    if (this.mode === 'classic') { this.callbacks.onTutorialChange?.(null); this.callbacks.onClassicScore?.(0); }
    else this.notifyTraining();
    this.callbacks.onSlowChange?.(this.slow.snapshot());
    this.callbacks.onReadyChange(this.status === 'ready');
    this.persistRun();

    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('Keyboard input is unavailable.');
    keyboard.on('keydown', this.onKeyDown, this);
    this.scale.on('resize', this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard.off('keydown', this.onKeyDown, this);
      this.scale.off('resize', this.onResize, this);
    });
  }

  update(_time: number, delta: number): void {
    if (!this.callbacks.isGameActive() || !['intro', 'playing', 'ready', 'celebrating', 'dying'].includes(this.status)) return;
    const finishing = (this.stage === 3 && this.dodges === TRAINING_SETTINGS.dodgesToWin)
      || (this.stage === 4 && this.slowPassed === TRAINING_SETTINGS.slowPassage.length);
    const realDelta = Math.min(delta, this.stepMs);
    if (this.status === 'playing') {
      this.activeMs += realDelta;
      delta = this.slow.advance(Math.min(delta, this.stepMs));
      this.callbacks.onSlowChange?.(this.slow.snapshot());
    }
    this.glowTime += Math.min(delta, this.stepMs);
    if (this.status === 'dying') {
      this.deathTime += Math.min(delta, this.stepMs);
      this.drawPieces();
      if (this.deathTime >= SNAKE_SETTINGS.deathResultDelayMs) {
        if (this.mode === 'classic' || this.level !== 1) this.finish('lost', this.deathReason);
        else { this.trackEnd('defeat'); this.retryCheckpoint = true; this.restartRun(); }
      }
      return;
    }
    if (this.status === 'celebrating') {
      this.victoryTime += Math.min(delta, this.stepMs);
      this.drawPieces(Math.min(1, this.victoryTime / this.stepMs));
      if (this.victoryTime >= (this.level >= 4 ? METEORS.victoryDelayMs : this.level === 3 ? GAUNTLET.victoryDelayMs : this.level === 2 ? BATTLE.victoryDelayMs : TRAINING_SETTINGS.victoryDelayMs)) {
        if (this.level >= 4) this.finish('won', `Собрано ${METEORS.appleGoal} яблок под метеоритным дождём`);
        else if (this.level === 3) this.finish('won', `Собраны ${GAUNTLET.appleGoal} яблок среди ловушек`);
        else if (this.level === 2) this.finish('won', 'Побеждены четыре жука');
        else this.advanceStage(3);
      }
      return;
    }
    if (this.status === 'ready' || this.status === 'intro') {
      this.drawPieces();
      return;
    }

    if (this.meteorsEnabled) {
      if (this.shower) {
        const falling = this.shower.elapsed < METEORS.warningMs;
        this.shower.elapsed += delta;
        if (falling && this.shower.elapsed >= METEORS.warningMs) playSound('impact');
      }
      if (!this.shower || this.shower.elapsed >= cycleMs) {
        this.shower = startShower(this.snake, this.apples);
        playSound('meteor');
      }
      if (meteorHit(this.shower, this.snake)) {
        this.beginDeath('Змейку задел осколок метеорита');
        return;
      }
    }
    const warning = this.trapCells.map((_, index) => this.trapPhaseAt(index) === 'warning');
    this.trapTime += delta;
    if (warning.some((wasWarning, index) => wasWarning && this.trapPhaseAt(index) === 'active')) {
      playSound('trap');
    }
    if (this.trapDanger(this.snake[0])) {
      this.beginDeath('Голова попала в зону атаки ловушки');
      return;
    }
    if (this.mode === 'campaign' && this.battle?.defeated === BATTLE.routes.length) {
      this.checkBattleVictory();
      this.drawPieces();
      return;
    }
    if (this.battle) {
      this.battle.update(delta,
        cell => this.snake.slice(1).some(part => sameCell(part,cell)) || this.hasApple(cell) || this.trapCells.some(trap => inTrapRange(cell,trap)),
        (cell,index) => {
          if (!sameCell(cell,this.snake[0])) return false;
          this.hitBattleMob(index);
          return true;
        }, cell => this.snake.some(part=>sameCell(part,cell)) || this.hasApple(cell));
      if (this.status !== 'playing') { this.drawPieces(); return; }
    }
    this.animationTime += Math.min(delta, this.stepMs);
    // A hidden tab or slow frame must not move the snake several cells at once.
    this.timeSinceStep += Math.min(delta, this.stepMs);
    if (this.timeSinceStep >= this.stepMs) {
      this.timeSinceStep -= this.stepMs;
      this.step();
    }
    if (this.status === 'playing') {
      this.drawPieces(this.timeSinceStep / this.stepMs);
      if (finishing) {
        this.finishSurvivalTime += realDelta;
        if (this.finishSurvivalTime >= TRAINING_SETTINGS.finishSurvivalMs) {
          if (this.stage === 3) this.advanceStage(4);
          else this.finish('won', 'Все четыре этапа обучения пройдены');
        }
      }
    }
  }

  private get stepMs(): number { return SNAKE_SETTINGS.stepMs; }

  private onKeyDown(event: KeyboardEvent): void {
    if (!this.callbacks.isGameActive()) return;
    if (['KeyP', 'Escape', 'Tab'].includes(event.code) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!event.repeat && this.startCheckpoint(event.code)) { event.preventDefault(); return; }
    if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) this.activateSlow();
      return;
    }
    if (DIRECTIONS[event.code]) {
      event.preventDefault();
      this.turn(event.code);
    }
  }

  turn(code: string): void {
    const next = DIRECTIONS[code];
    if (!next || this.status !== 'playing' || !this.callbacks.isGameActive()) return;

    const lastDirection = this.turnQueue.at(-1) ?? this.direction;
    if (this.turnQueue.length === 2 || sameCell(next, lastDirection)) return;
    if (next.x === -lastDirection.x && next.y === -lastDirection.y) return;
    this.turnQueue.push(next);
  }

  private nextReverseSteps(): number {
    const { reverseMinSteps, reverseMaxSteps } = METEORS;
    return reverseMinSteps + Math.floor(Math.random() * (reverseMaxSteps - reverseMinSteps + 1));
  }

  private step(): void {
    if (this.reverseEnabled && --this.reverseSteps === 0) {
      // Swap ends at a cell boundary. Leave one beat to steer away from a wall.
      this.snake.reverse();
      this.classicPhaseDirty = true;
      const [head, neck] = this.snake;
      this.direction = { x: head.x - neck.x, y: head.y - neck.y };
      this.previousSnake = this.snake.slice();
      this.turnQueue = [];
      this.reverseSteps = this.nextReverseSteps();
      playSound('ability');
      this.persistRun();
      return;
    }
    this.direction = this.turnQueue.shift() ?? this.direction;
    this.classicPhaseDirty = true;

    const head = this.snake[0];
    const next = { x: head.x + this.direction.x, y: head.y + this.direction.y };
    if (!this.isInsideBoard(next)) {
      this.beginDeath('Вы столкнулись со стеной');
      return;
    }

    const ateApple = this.hasApple(next);
    const grows = ateApple && (this.mode === 'classic' || this.snake.length < SNAKE_SETTINGS.maxLength);
    const occupied = grows ? this.snake : this.snake.slice(0, -1);
    if (occupied.some((segment) => sameCell(segment, next))) {
      this.beginDeath('Вы столкнулись с хвостом');
      return;
    }

    if (this.shower && meteorHit(this.shower, [next])) {
      this.beginDeath('Змейку задел осколок метеорита');
      return;
    }
    if (this.trapDanger(next)) {
      this.beginDeath('Голова попала в зону атаки ловушки');
      return;
    }
    const battleHit = this.battle?.at(next) ?? -1;
    if (battleHit >= 0 && !this.isCharged()) { this.beginDeath('Жук опасен без заряда головы'); return; }
    const hitMob = this.mode === 'campaign' && this.level === 1 && this.stage === 2 && sameCell(next, this.mob.cell);
    if (hitMob && !this.isCharged()) {
      this.beginDeath('Для атаки жука сначала соберите 10 яблок');
      return;
    }

    this.previousSnake = this.snake.map((segment) => ({ ...segment }));
    this.snake.unshift(next);
    this.classicPhaseDirty = true;
    if (ateApple && this.stage < 3) {
      if (!grows) this.snake.pop();
      this.applesCollected += 1;
      playSound('apple');
      this.charge = this.mode === 'classic' ? this.classicOptions.charge ? Math.min(SNAKE_SETTINGS.applesToCharge, this.charge + 1) : 0
        : this.level === 2 ? Math.min(SNAKE_SETTINGS.applesToCharge, this.charge + 1) : this.stage === 2 ? this.applesCollected : 0;
      if (this.mode === 'classic') this.classicApples = this.classicApples.filter(cell => !sameCell(cell, next));
      else this.apple = null;
      this.callbacks.onChargeChange(this.charge);
    } else {
      this.snake.pop();
      if (ateApple) this.apple = null;
    }

    if (this.mode === 'classic') {
      if (battleHit >= 0) this.hitBattleMob(battleHit);
      if (ateApple) this.callbacks.onClassicScore?.(this.applesCollected);
      if (!this.apple) this.spawnApple();
      return;
    }

    if (this.battle) {
      if (battleHit >= 0) this.hitBattleMob(battleHit);
      if (this.status !== 'playing') return;
      if (!this.apple) this.spawnApple();
      this.checkBattleVictory();
      if (this.status !== 'playing') return;
      this.persistRun();
      return;
    }
    if (this.level >= 3) {
      this.callbacks.onLevelChange?.(this.level,0,this.applesCollected);
      if (this.applesCollected >= (this.level >= 4 ? METEORS.appleGoal : GAUNTLET.appleGoal)) {
        this.status = 'celebrating'; this.victoryTime = 0; this.runAvailable = false; saveRun(null);
      } else {
        if (!this.apple) this.spawnApple();
        this.persistRun();
      }
      return;
    }
    if (this.stage === 1 && ateApple) {
      this.callbacks.onTrainingChange?.(1, this.applesCollected);
      if (this.applesCollected === TRAINING_SETTINGS.firstStageApples) {
        this.advanceStage(2);
        return;
      }
    }
    if (hitMob) {
      this.resetCharge();
      this.runAvailable = false;
      saveRun(null);
      this.status = 'celebrating';
      this.victoryTime = 0;
      this.mob.defeat(this.glowTime);
      this.drawPieces(0);
      return;
    }
    if (this.stage === 3 && this.dodges < TRAINING_SETTINGS.dodgesToWin && sameCell(next, TRAPS.trainingPassage[this.dodges])) {
      this.dodges++;
      this.callbacks.onTrainingChange?.(this.stage, this.dodges);
    }
    if (this.stage === 4 && this.slowPassed < TRAINING_SETTINGS.slowPassage.length && this.slow.remaining > 0 && sameCell(next, TRAINING_SETTINGS.slowPassage[this.slowPassed])) {
      this.slowPassed++;
      this.callbacks.onTrainingChange?.(this.stage, this.slowPassed);

    }
    if (this.apple === null && (this.stage !== 2 || !this.isCharged())) this.spawnApple();
    this.persistRun();
  }

  private hitBattleMob(index: number): void {
    if (!this.battle || !this.battle.isActive(index)) return;
    if (!this.isCharged()) { this.beginDeath('Жук опасен без заряда головы'); return; }
    this.battle.defeat(index,this.glowTime);
    this.resetCharge();
    if (this.mode === 'campaign') this.checkBattleVictory();
    if (this.status === 'playing') this.persistRun();
  }

  private checkBattleVictory(): void {
    if (!this.battle) return;
    this.callbacks.onLevelChange?.(this.level,this.battle.defeated,this.applesCollected);
    if (this.battle.defeated === BATTLE.routes.length) {
      this.status = 'celebrating'; this.victoryTime = 0; this.runAvailable = false; saveRun(null);
    }
  }

  private isCharged(): boolean {
    return this.charge >= SNAKE_SETTINGS.applesToCharge;
  }

  private notifyTraining(): void {
    this.callbacks.onLevelChange?.(this.level,this.battle?.defeated ?? 0,this.applesCollected);
    if (this.level !== 1) { this.callbacks.onTutorialChange?.(null); return; }
    const progress = this.stage === 1 ? this.applesCollected : this.stage === 4 ? this.slowPassed : this.dodges;
    this.callbacks.onTrainingChange?.(this.stage, progress);
    this.callbacks.onTutorialChange?.(this.status === 'intro' || (this.status === 'paused' && this.statusBeforePause === 'intro') ? this.stage : null);
  }

  activateSlow(): void {
    if ((this.mode === 'classic' && !this.classicOptions.slow) || (this.mode === 'campaign' && this.level === 1 && this.stage !== 4) || this.status !== 'playing' || !this.callbacks.isGameActive() || !this.slow.activate(this.mode === 'campaign' && this.level === 1 ? TIME_SLOW.trainingDurationMs : TIME_SLOW.durationMs)) return;
    this.callbacks.onSlowChange?.(this.slow.snapshot());
    playSound('ability');
    trackEvent('ability_used', { run_id: this.runId, mode: this.mode, level: this.level, phase: this.stage, ability: 'time_slow' });
    this.persistRun();
  }

  private trackStart(): void {
    if (this.runStarted) return;
    this.runStarted = true;
    trackEvent('game_start', { run_id: this.runId, mode: this.mode, level: this.level, phase: this.stage });
    if (this.mode === 'classic') trackClassicStart(this.runId, this.classicOptions);
  }

  private trackEnd(outcome: 'victory' | 'defeat'): void {
    if (!this.runStarted) return;
    trackEvent('game_over', { run_id: this.runId, mode: this.mode, level: this.level,
      phase: this.stage, score: this.applesCollected, duration_sec: Math.floor(this.activeMs / 1000), outcome });
    this.runStarted = false;
  }

  private newRunId(): void {
    this.runId = createRunId();
    this.activeMs = 0;
    this.runStarted = false;
  }

  startCheckpoint(code?: string): boolean {
    if (this.status !== 'ready') return false;
    this.status = 'playing';
    this.trackStart();
    this.timeSinceStep = 0;
    this.spawnApple();
    this.callbacks.onReadyChange(false);
    if (code) this.turn(code);
    this.persistRun();
    return true;
  }

  dismissTutorial(): void {
    if (this.status !== 'intro') return;
    this.status = 'playing';
    this.trackStart();
    this.timeSinceStep = 0;
    if (this.stage !== 2 || !this.isCharged()) this.spawnApple();
    this.callbacks.onTutorialChange?.(null);
    this.callbacks.onReadyChange(false);
    this.persistRun();
  }

  private advanceStage(stage: TrainingStage): void {
    playSound('stage');
    trackEvent(`phase_${stage}_reached`, { run_id: this.runId, mode: this.mode, level: this.level,
      phase: stage, score: this.applesCollected, duration_sec: Math.floor(this.activeMs / 1000) });
    this.checkpoint = stage;
    saveTrainingCheckpoint(stage);
    this.savedRun = null;
    this.runAvailable = true;
    saveRun(null);
    this.scene.restart();
  }

  private get trapCells(): readonly Cell[] {
    return this.mode === 'classic' ? this.classicLayout.traps
      : this.level === 3 ? GAUNTLET.traps : this.level === 2 ? [] : this.stage === 3 ? TRAPS.trainingCells : this.stage === 4 ? TRAINING_SETTINGS.slowTraps : [];
  }

  private get meteorsEnabled(): boolean {
    return this.mode === 'classic' ? this.classicOptions.meteors : this.level >= 4;
  }

  private get reverseEnabled(): boolean {
    return this.mode === 'classic' ? this.classicOptions.reverse : this.level === 5;
  }

  private get apples(): Cell[] {
    return this.mode === 'classic' ? this.classicApples : this.apple ? [this.apple] : [];
  }

  private reservedForMeteor(cell: Cell): boolean {
    return !!this.shower && this.shower.elapsed < impactEnd && this.shower.targets.some(t => sameCell(t, cell));
  }

  private hasApple(cell: Cell): boolean {
    return this.mode === 'classic' ? this.classicApples.some(apple => sameCell(apple, cell))
      : this.apple !== null && sameCell(this.apple, cell);
  }

  private trapPhaseAt(index: number): ReturnType<typeof trapPhase> {
    if (this.mode === 'classic') {
      if (this.classicPhaseDirty || this.classicPhaseTime !== this.trapTime) {
        this.classicPhases = classicTrapPhases(this.trapTime, this.trapCells, this.snake, this.direction);
        this.classicPhaseTime = this.trapTime;
        this.classicPhaseDirty = false;
      }
      return this.classicPhases[index] ?? 'safe';
    }
    return this.level === 1 && this.stage === 4 ? 'active' : trapPhase(this.trapTime,this.level === 3 ? index % 2 : index);
  }

  private trapDanger(cell: Cell): boolean {
    return this.trapCells.some((centre,index) => this.trapPhaseAt(index) === 'active' && inTrapRange(cell,centre));
  }

  private resetCharge(): void {
    this.charge = 0;
    this.callbacks.onChargeChange(0);
  }

  private beginDeath(reason: string): void {
    playSound('hit');
    this.resetCharge();
    this.status = 'dying';
    this.deathReason = reason;
    this.deathTime = 0;
    this.turnQueue = [];
    this.previousSnake = this.snake.map(segment => ({ ...segment }));
    this.runAvailable = false;
    saveRun(null);
    this.drawPieces();
  }

  private findMobCell(): Cell {
    const free = (cell: Cell) => !this.snake.some(segment => sameCell(segment, cell))
      && (!this.apple || !sameCell(this.apple, cell))
      && Math.abs(cell.x - this.snake[0].x) + Math.abs(cell.y - this.snake[0].y) > 4;
    if (free(TRAINING_SETTINGS.mobStart)) return { ...TRAINING_SETTINGS.mobStart };
    // Older saves have no mob. Place it away from the restored snake and apple.
    for (let y = 1; y < SNAKE_SETTINGS.rows - 1; y += 1) {
      for (let x = 1; x < this.columns - 1; x += 1) {
        if (free({ x, y })) return { x, y };
      }
    }
    throw new Error('No free training mob cell');
  }

  private get columns(): number { return this.mode === 'classic' ? SNAKE_SETTINGS.columns : this.level === 3 ? GAUNTLET.columns : this.level === 2 ? BATTLE.columns : SNAKE_SETTINGS.columns; }

  private isInsideBoard(cell: Cell): boolean {
    return cell.x >= 0 && cell.x < this.columns
      && cell.y >= 0 && cell.y < SNAKE_SETTINGS.rows;
  }

  private spawnApple(): void {
    if (this.stage >= 3) return;
    if (this.mode === 'classic') { this.fillClassicApples(); return; }
    const occupied = new Set(this.snake.map(({ x, y }) => `${x},${y}`));
    if (this.stage === 2) occupied.add(`${this.mob.cell.x},${this.mob.cell.y}`);
    this.battle?.liveCells().forEach(cell => occupied.add(`${cell.x},${cell.y}`));
    const patrolCells = new Set((this.level === 2 ? BATTLE.routes : []).flat().map(cell=>`${cell.x},${cell.y}`));
    const reachable: Cell[] = [];
    const risky: Cell[] = [];
    const distances = new Map<string,number>([[`${this.snake[0].x},${this.snake[0].y}`,0]]);
    const visited = new Set<string>(occupied);
    const queue: Cell[] = [this.snake[0]];

    for (let index = 0; index < queue.length; index += 1) {
      const cell = queue[index];
      for (const direction of CARDINAL_DIRECTIONS) {
        const next = { x: cell.x + direction.x, y: cell.y + direction.y };
        const key = `${next.x},${next.y}`;
        if (!this.isInsideBoard(next) || visited.has(key)) continue;
        visited.add(key);
        const distance = (distances.get(`${cell.x},${cell.y}`) ?? 0) + 1;
        distances.set(key,distance);
        if (!this.reservedForMeteor(next) && !patrolCells.has(key) && !this.trapCells.some(trap => inTrapRange(next,trap))) reachable.push(next);
        else if (this.level === 3 && this.safeRiskApple(next,distance,occupied)) risky.push(next);
        if (this.level !== 3 || !this.trapCells.some(trap=>inTrapRange(next,trap)) || this.safeRiskApple(next,distance,occupied)) queue.push(next);
      }
    }

    const candidates = this.level === 3 && (this.applesCollected + 1) % GAUNTLET.riskyAppleEvery === 0 && risky.length ? risky : reachable;
    if (candidates.length > 0) {
      this.apple = candidates[Phaser.Math.Between(0, candidates.length - 1)];
      this.classicPhaseDirty = true;
    }
  }

  private fillClassicApples(): void {
    if (this.classicApples.length >= CLASSIC.appleCount) return;
    const blocked = new Set(this.snake.map(cell => `${cell.x},${cell.y}`));
    this.classicLayout.routes.flat().forEach(cell => blocked.add(`${cell.x},${cell.y}`));
    this.trapCells.forEach(trap => {
      for (const direction of [{ x: 0, y: 0 }, ...CARDINAL_DIRECTIONS])
        blocked.add(`${trap.x + direction.x},${trap.y + direction.y}`);
    });
    const existing = new Set(this.classicApples.map(cell => `${cell.x},${cell.y}`));
    const visited = new Set(this.snake.slice(1).map(cell => `${cell.x},${cell.y}`));
    const queue = [this.snake[0]];
    visited.add(`${queue[0].x},${queue[0].y}`);
    const candidates: Cell[] = [];
    let waitingForMeteor = false;
    for (let i = 0; i < queue.length; i++) for (const direction of CARDINAL_DIRECTIONS) {
      const next = { x: queue[i].x + direction.x, y: queue[i].y + direction.y };
      const key = `${next.x},${next.y}`;
      if (!this.isInsideBoard(next) || visited.has(key) || blocked.has(key)) continue;
      visited.add(key);
      queue.push(next);
      if (existing.has(key)) continue;
      if (this.reservedForMeteor(next)) waitingForMeteor = true;
      else candidates.push(next);
    }
    while (this.classicApples.length < CLASSIC.appleCount && candidates.length > 0) {
      const index = Phaser.Math.Between(0, candidates.length - 1);
      this.classicApples.push(candidates.splice(index, 1)[0]);
    }
    if (!waitingForMeteor && this.classicApples.length === 0) this.finish('won', 'Нет доступных клеток для яблок');
  }

  private safeRiskApple(cell: Cell, distance: number, occupied: Set<string>): boolean {
    // Edge cells only, with an immediately available exit out of every trap zone.
    if (this.trapCells.some(trap=>sameCell(cell,trap))) return false;
    const exit = CARDINAL_DIRECTIONS.some(dir=>{
      const next={x:cell.x+dir.x,y:cell.y+dir.y};
      return this.isInsideBoard(next) && !occupied.has(`${next.x},${next.y}`)
        && !this.trapCells.some(trap=>inTrapRange(next,trap));
    });
    return exit && this.trapCells.every((trap,index)=>!inTrapRange(cell,trap)
      || trapSafeRemaining(this.trapTime,index % 2) >= (distance+1)*this.stepMs+GAUNTLET.escapeMarginMs);
  }

  private updateLayout(): void {
    const { rows, sidePadding, topPadding, bottomPadding } = SNAKE_SETTINGS;
    const columns = this.columns;
    const { width, height } = this.scale;
    const density = width / this.scale.displaySize.width;
    const side = Math.min(sidePadding * density, Math.floor(width * 0.04));
    const top = Math.min(topPadding * density, Math.floor(height * 0.18));
    const bottom = Math.min(bottomPadding * density, Math.floor(height * 0.04));
    const cellSize = density * Math.max(1, Math.floor(Math.min(
      (width - side * 2) / SNAKE_SETTINGS.columns,
      (height - top - bottom) / rows,
    ) / density));
    const boardHeight = rows * cellSize;
    this.layout = {
      x: Math.floor((width - columns * cellSize) / 2),
      y: Math.floor(top + (height - top - bottom - boardHeight) / 2),
      cellSize,
    };
  }

  private onResize(): void {
    this.updateLayout();
    this.updateSpriteSizes();
    this.drawBoard();
    const celebrating = this.status === 'celebrating'
      || (this.status === 'paused' && this.statusBeforePause === 'celebrating');
    this.drawPieces(celebrating ? Math.min(1, this.victoryTime / this.stepMs)
      : this.status === 'playing' || this.status === 'paused'
        ? this.timeSinceStep / this.stepMs : 1);
  }

  private updateSpriteSizes(): void {
    this.headSprite.setDisplaySize(this.layout.cellSize * 1.45, this.layout.cellSize * 1.45);
    this.appleSprite.setDisplaySize(this.layout.cellSize * 1.2, this.layout.cellSize * 1.2);
    this.classicAppleSprites.forEach(sprite => sprite.setDisplaySize(this.layout.cellSize * 1.2, this.layout.cellSize * 1.2));
  }

  private drawBoard(): void {
    const { rows } = SNAKE_SETTINGS;
    const columns = this.columns;
    const { x: boardX, y: boardY, cellSize } = this.layout;
    const boardWidth = columns * cellSize;
    const boardHeight = rows * cellSize;
    const board = this.boardGraphics;
    board.clear();
    this.arenaBackdrop.setDisplaySize(this.scale.width, this.scale.height);
    // Keep the illustrated stone rim outside the playable cells.
    const border = cellSize * 0.5;
    this.arenaFrame.setPosition(boardX + boardWidth / 2, boardY + boardHeight / 2)
      .setDisplaySize(boardWidth + border * 2, boardHeight + border * 2);

    if (this.gridVisible) {
      board.lineStyle(1, 0xffe4af, 0.13);
      for (let x = 1; x < columns; x += 1) {
        board.lineBetween(boardX + x * cellSize, boardY, boardX + x * cellSize, boardY + boardHeight);
      }
      for (let y = 1; y < rows; y += 1) {
        board.lineBetween(boardX, boardY + y * cellSize, boardX + boardWidth, boardY + y * cellSize);
      }
    }
    board.lineStyle(2, 0xf0cf89, 0.8).strokeRect(boardX, boardY, boardWidth, boardHeight);
  }

  private drawPieces(progress = 1): void {
    const { x: boardX, y: boardY, cellSize } = this.layout;
    const dying = this.deathReason !== '';
    const deathProgress = Math.min(1, this.deathTime / SNAKE_SETTINGS.deathAnimationMs);
    const alpha = dying ? 1 - Math.max(0, (deathProgress - 0.2) / 0.8) : 1;
    const tint = dying && deathProgress < 0.2 ? 0xff9090 : this.snakeTint;
    const recoil = dying ? Math.sin(this.deathTime / 28) * Math.max(0, 1 - deathProgress * 3) * cellSize * 0.08 : 0;
    this.glowGraphics.clear();
    this.chargeGraphics.clear();
    if (this.meteorsEnabled) {
      drawShower(this.chargeGraphics, this.meteorSprites, this.status === 'celebrating' ? undefined : this.shower, this.layout);
    }
    this.battle?.draw(this.glowTime,this.layout);
    if (this.mode === 'campaign' && this.level === 1 && this.stage === 2) this.mob.draw(this.glowTime, this.layout);
    else this.mob.setVisible(false);
    this.courseTraps.forEach((trap, index) => {
      trap.draw(this.trapCells[index], this.trapPhaseAt(index), index % 3, this.glowTime, this.layout, this.trapSkins[index % 3]);
    });
    if (this.mode === 'campaign' && this.stage >= 3) {
      const passage = this.stage === 3 ? TRAPS.trainingPassage : TRAINING_SETTINGS.slowPassage;
      const passed = this.stage === 3 ? this.dodges : this.slowPassed;
      passage.forEach((gate, index) => {
        const color = index < passed ? 0x74ed9a : index === passed ? 0x55fff0 : 0xffdc83;
        this.chargeGraphics.lineStyle(cellSize * .06, color, .85)
          .strokeCircle(boardX + (gate.x + .5) * cellSize, boardY + (gate.y + .5) * cellSize, cellSize * .3);
      });
    }
    const positions = this.snake.map((segment, index) => {
      const previous = this.previousSnake[index] ?? segment;
      const x = previous.x + (segment.x - previous.x) * progress;
      const y = previous.y + (segment.y - previous.y) * progress;
      return {
        x: boardX + (x + 0.5) * cellSize - this.direction.x * recoil,
        y: boardY + (y + 0.5) * cellSize - this.direction.y * recoil,
      };
    });

    // Every piece is sampled from one curve: bends and the travelling wave
    // share endpoints, so the tail cannot drift away from the body.
    const samplesPerCell = 12;
    const curve: Cell[] = [];
    const interpolate = (a: number, b: number, c: number, d: number, t: number) =>
      0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t
        + (-a + 3 * b - 3 * c + d) * t * t * t);
    for (let step = 0; step <= (positions.length - 1) * samplesPerCell; step += 1) {
      const distance = step / samplesPerCell;
      const index = Math.min(Math.floor(distance), positions.length - 2);
      const t = distance - index;
      const a = positions[Math.max(0, index - 1)];
      const b = positions[index], c = positions[index + 1];
      const d = positions[Math.min(positions.length - 1, index + 2)];
      const dx = c.x - b.x, dy = c.y - b.y;
      const length = Math.hypot(dx, dy) || 1;
      const wave = Math.sin(this.animationTime / 180 - distance * 1.8)
        * cellSize * 0.055 * Math.min(1, distance);
      curve.push({ x: interpolate(a.x, b.x, c.x, d.x, t) - dy / length * wave,
        y: interpolate(a.y, b.y, c.y, d.y, t) + dx / length * wave });
    }
    while (this.bodySprites.length < positions.length - 2) {
      this.bodySprites.push(this.add.rope(0, 0, 'snake-body', 'open-ends').setDepth(2));
    }
    const tailStart = (positions.length - 2) * samplesPerCell;
    const fitRope = (rope: Phaser.GameObjects.Rope, start: number, end: number, width: number) => {
      const points = curve.slice(start, end);
      const scale = cellSize * width / rope.frame.height;
      rope.setScale(scale);
      rope.setPoints(points.map(point => ({ x: point.x / scale, y: point.y / scale })));
      rope.setColors(tint);
      rope.setAlpha(alpha);
      rope.updateVertices();
      // Use the same tangent on both sides of each seam, rather than
      // letting every piece calculate a different end-cap angle.
      for (let local = 0; local < points.length; local += 1) {
        const global = start + local;
        const before = curve[Math.max(0, global - 1)];
        const after = curve[Math.min(curve.length - 1, global + 1)];
        const dx = after.x - before.x, dy = after.y - before.y;
        const length = Math.hypot(dx, dy) || 1;
        // All pieces share the same width function, including their overlap.
        // Smoothstep leaves no sudden shoulder where the tail begins.
        const t = Math.max(0, Math.min(1, (global - tailStart) / samplesPerCell));
        const taper = 1 - t * t * (3 - 2 * t);
        const half = cellSize * width * taper / (2 * scale);
        const nx = dy / length * half, ny = -dx / length * half;
        const x = points[local].x / scale, y = points[local].y / scale;
        rope.vertices.set([x + nx, y + ny, x - nx, y - ny], local * 4);
      }
    };
    for (let index = 0; index < this.bodySprites.length; index += 1) {
      // A small overlap hides transparent sprite margins without separating the curve.
      const start = Math.max(0, index * samplesPerCell - 2);
      const end = Math.min(curve.length, (index + 1) * samplesPerCell + 3);
      fitRope(this.bodySprites[index], start, end, SNAKE_SETTINGS.bodyWidth);
    }
    fitRope(this.tailSprite, Math.max(0, tailStart - 2), curve.length, SNAKE_SETTINGS.bodyWidth);

    if (this.reverseEnabled && this.status === 'playing' && this.reverseSteps <= METEORS.reverseWarningSteps) {
      const tail = positions[positions.length - 1];
      this.drawGlow(tail.x, tail.y, cellSize * 1.6, 0x36eaff, 0);
      const radius = cellSize * (.56 + .09 * Math.sin(this.glowTime / 80));
      this.chargeGraphics.lineStyle(cellSize * .075, 0x89faff).strokeCircle(tail.x, tail.y, radius);
    }
    const head = positions[0];
    if (!dying) {
      this.drawGlow(head.x, head.y, cellSize * (this.isCharged() ? 1.8 : 1.2), this.isCharged() ? 0xffdc55 : 0x91fbc0, 0);
      if (this.isCharged()) this.drawCharge(head.x, head.y, cellSize);
    } else {
      const x = head.x + this.direction.x * cellSize * 0.45;
      const y = head.y + this.direction.y * cellSize * 0.45;
      for (let i = 0; i < 8; i += 1) {
        const angle = i * Math.PI / 4;
        const radius = cellSize * (0.15 + deathProgress * 0.8);
        this.chargeGraphics.lineStyle(Math.max(1, cellSize * 0.045), 0xffd19a, 1 - deathProgress)
          .lineBetween(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius,
            x + Math.cos(angle) * (radius + cellSize * 0.12), y + Math.sin(angle) * (radius + cellSize * 0.12));
      }
    }
    const headTint = dying && deathProgress < 0.2 ? 0xff9090
      : this.snakeSkinId === 'emerald' || this.snakeSkinId === 'forest' ? this.snakeTint : 0xffffff;
    this.headSprite.setTint(headTint).setAlpha(alpha);
    this.headSprite.setPosition(head.x, head.y);
    const previousHead = this.previousSnake[0];
    const previousNeck = this.previousSnake[1];
    const previousAngle = Math.atan2(previousHead.y - previousNeck.y, previousHead.x - previousNeck.x);
    const targetAngle = Math.atan2(this.direction.y, this.direction.x);
    const turn = Math.atan2(Math.sin(targetAngle - previousAngle), Math.cos(targetAngle - previousAngle));
    this.headSprite.setRotation(previousAngle + turn * progress);

    const apples = this.apples;
    [this.appleSprite, ...this.classicAppleSprites].forEach((sprite, index) => {
      const apple = apples[index];
      sprite.setVisible(apple !== undefined);
      if (!apple) return;
      const x = boardX + (apple.x + 0.5) * cellSize;
      const y = boardY + (apple.y + 0.5) * cellSize;
      this.drawGlow(x, y, cellSize * 1.35, 0xffb366, Math.PI * 0.7);
      sprite.setPosition(x, y);
    });
  }

  private drawGlow(x: number, y: number, radius: number, color: number, phase: number): void {
    const pulse = (1 + Math.sin(this.glowTime * Math.PI * 2 / SNAKE_SETTINGS.glowPeriodMs + phase)) / 2;
    const size = radius * (0.88 + pulse * 0.24);
    // Nested low-opacity layers form a soft falloff instead of a hard disc.
    for (let layer = 0; layer < SNAKE_SETTINGS.glowLayers; layer += 1) {
      const t = layer / SNAKE_SETTINGS.glowLayers;
      const alpha = (0.006 + t * 0.028) * (0.7 + pulse * 0.6);
      this.glowGraphics.fillStyle(color, alpha).fillCircle(x, y, size * (1 - t * 0.85));
    }
  }

  private drawCharge(x: number, y: number, size: number): void {
    const { chargeSparkCount, chargeSparkPeriodMs } = TRAINING_SETTINGS;
    for (let i = 0; i < chargeSparkCount; i += 1) {
      const age = (this.glowTime / chargeSparkPeriodMs + i / chargeSparkCount) % 1;
      const angle = i * Math.PI * 2 / chargeSparkCount + this.glowTime / 1800;
      const radius = size * (0.48 + age * 0.65);
      const sx = x + Math.cos(angle) * radius;
      const sy = y + Math.sin(angle) * radius;
      const ray = size * 0.075 * (1 - age);
      this.chargeGraphics.lineStyle(Math.max(1, size * 0.035), 0xffef9b, 1 - age);
      this.chargeGraphics.lineBetween(sx - ray, sy, sx + ray, sy);
      this.chargeGraphics.lineBetween(sx, sy - ray, sx, sy + ray);
    }
  }

  setTrapSkins(skins: string[]): void {
    this.trapSkins = [...skins];
  }

  setSkins(snakeId: string, appleId: string, beetleId: string): void {
    this.snakeSkinId = snakeId;
    this.appleSkinId = appleId;
    this.beetleSkinId = beetleId;
    this.snakeTint = SKINS.find(skin => skin.id === snakeId)?.tint ?? 0xffffff;
    this.appleTint = SKINS.find(skin => skin.id === appleId)?.tint ?? 0xffffff;
    if (!this.headSprite) return;
    this.headSprite.setTexture(snakeId === 'emerald' || snakeId === 'forest' ? 'snake-head' : `skin-${snakeId}`)
      .setTint(snakeId === 'emerald' || snakeId === 'forest' ? this.snakeTint : 0xffffff);
    this.tailSprite.setColors(this.snakeTint);
    this.bodySprites.forEach(sprite => sprite.setColors(this.snakeTint));
    const appleTexture = appleId === 'ruby' || appleId === 'sunset' ? 'apple' : `skin-${appleId}`;
    this.appleSprite.setTexture(appleTexture).setTint(this.appleTint);
    this.classicAppleSprites.forEach(sprite => sprite.setTexture(appleTexture).setTint(this.appleTint));
    this.mob.setSkin(beetleId);
    this.battle?.setBeetleSkin(beetleId);
  }

  getLevel(): LevelId { return this.level; }

  getMode(): 'campaign' | 'classic' { return this.mode; }

  getClassicOptions(): Readonly<ClassicOptions> { return this.classicOptions; }

  startClassic(options: ClassicOptions = { ...CLASSIC.defaults }): void {
    this.newRunId();
    this.classicOptions = {
      beetles: Math.max(0, Math.min(CLASSIC.maxBeetles, Math.trunc(options.beetles) || 0)),
      traps: Math.max(0, Math.min(CLASSIC.maxTraps, Math.trunc(options.traps) || 0)),
      charge: options.charge === true,
      slow: options.slow === true,
      meteors: options.meteors === true,
      reverse: options.reverse === true,
    };
    this.mode = 'classic';
    this.level = 1;
    this.savedRun = null;
    this.runAvailable = false;
    this.scene.restart();
  }

  resumeCampaign(level: LevelId): boolean {
    const saved = loadRun();
    if (!saved || saved.level !== level) return false;
    this.mode = 'campaign';
    this.level = level;
    this.savedRun = saved;
    this.runAvailable = true;
    this.resumeOnCreate = true;
    this.scene.restart();
    return true;
  }

  startLevel(level: LevelId): void {
    this.mode = 'campaign';
    this.level = level;
    this.restartRun(true);
  }

  restartRun(fromBeginning = false): void {
    this.newRunId();
    if (this.mode === 'classic') { this.savedRun = null; this.scene.restart(); return; }
    if (fromBeginning) { this.slow = new TimeSlow(); this.retryCheckpoint = false; this.checkpoint = 1; saveTrainingCheckpoint(1); }
    this.savedRun = null;
    this.runAvailable = true;
    this.resumeOnCreate = false;
    saveRun(null);
    this.scene.restart();
  }

  pauseRun(): void {
    if (this.status !== 'intro' && this.status !== 'ready' && this.status !== 'playing' && this.status !== 'celebrating' && this.status !== 'dying') return;
    this.statusBeforePause = this.status;
    this.status = 'paused';
    this.persistRun();
  }

  resumeRun(): void {
    if (this.status === 'lost') { this.restartRun(); return; }
    this.resumeOnCreate = true;
    if (this.status === 'paused') this.status = this.statusBeforePause;
    if (this.mode === 'campaign') this.notifyTraining();
  }

  canContinue(): boolean {
    return this.mode === 'classic' ? loadRun() !== null || this.checkpoint > 1
      : this.runAvailable || (this.level === 1 && this.checkpoint > 1);
  }

  private persistRun(): void {
    if (this.mode === 'classic' || !this.runAvailable) return;
    saveRun({
      runId: this.runId, activeMs: this.activeMs,
      reverseSteps: this.level === 5 ? this.reverseSteps : undefined,
      level: this.level, shower: this.shower, battle: this.battle?.state,
      snake: this.snake,
      direction: this.direction,
      apple: this.apple,
      score: this.applesCollected,
      mob: this.stage === 2 ? this.mob.cell : undefined,
      slow: this.slow.snapshot(), slowPassed: this.slowPassed, finishSurvivalTime: this.finishSurvivalTime,
      stage: this.stage, charge: this.charge, dodges: this.dodges, trapTime: this.trapTime,
      intro: this.status === 'intro',
      started: this.status === 'playing' || (this.status === 'paused' && this.statusBeforePause === 'playing'),
    });
  }

  setGridVisible(visible: boolean): void {
    this.gridVisible = visible;
    if (this.boardGraphics) this.drawBoard();
  }

  private finish(status: 'won' | 'lost', reason: string): void {
    this.status = status;
    if (status === 'won') playSound('win');
    this.trackEnd(status === 'won' ? 'victory' : 'defeat');
    if (this.mode === 'classic') { this.callbacks.onResult({ won: status === 'won', reason, apples: this.applesCollected, mode: 'classic', reward: 0 }); return; }
    if (status === 'won' && this.level === 1) { this.checkpoint = 1; saveTrainingCheckpoint(1); }
    this.runAvailable = false;
    saveRun(null);
    this.callbacks.onResult({ won: status === 'won', reason, apples: this.applesCollected, level: this.level, reward: status === 'won' ? LEVEL_MAP.completionReward : 0 });
  }
}
