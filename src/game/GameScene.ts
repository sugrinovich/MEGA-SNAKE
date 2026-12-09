import Phaser from 'phaser';
import { SNAKE_SETTINGS } from '../settings/snake';
import snakeHeadUrl from '../characters/snake-head.png';
import snakeBodyUrl from '../characters/snake-body.png';
import appleUrl from './apple.png';
import jungleUrl from '../ui/assets/wood-bg.png';
import panelUrl from '../ui/assets/panel.png';
import { loadRun, saveRun } from './savedRun';

type Cell = { x: number; y: number };
type Direction = Cell;
type GameStatus = 'ready' | 'playing' | 'paused' | 'won' | 'lost';
type BoardLayout = { x: number; y: number; cellSize: number };

export type GameResult = { won: boolean; reason: string; apples: number };

export type GameSceneCallbacks = {
  isGameActive: () => boolean;
  onScoreChange: (score: number) => void;
  onReadyChange: (ready: boolean) => void;
  onResult: (result: GameResult) => void;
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

export class GameScene extends Phaser.Scene {
  private savedRun = loadRun();
  private runAvailable = this.savedRun !== null;
  private resumeOnCreate = false;
  private snake: Cell[] = [];
  private previousSnake: Cell[] = [];
  private direction: Direction = DIRECTIONS.ArrowRight;
  private turnQueue: Direction[] = [];
  private apple: Cell | null = null;
  private status: GameStatus = 'ready';
  private statusBeforePause: 'ready' | 'playing' = 'ready';
  private gridVisible = true;
  private applesCollected = 0;
  private timeSinceStep = 0;
  private animationTime = 0;
  private glowTime = 0;
  private layout: BoardLayout = { x: 0, y: 0, cellSize: 32 };
  private snakeTint = 0xffffff;
  private appleTint = 0xffffff;
  private arenaBackdrop!: Phaser.GameObjects.Image;
  private arenaFrame!: Phaser.GameObjects.Image;
  private boardGraphics!: Phaser.GameObjects.Graphics;
  private glowGraphics!: Phaser.GameObjects.Graphics;
  private headSprite!: Phaser.GameObjects.Image;
  private bodySprites: Phaser.GameObjects.Rope[] = [];
  private tailSprite!: Phaser.GameObjects.Rope;
  private appleSprite!: Phaser.GameObjects.Image;

  constructor(private readonly callbacks: GameSceneCallbacks) {
    super('GameScene');
  }

  preload(): void {
    if (!this.textures.exists('jungle')) this.load.image('jungle', jungleUrl);
    if (!this.textures.exists('arena-frame')) this.load.image('arena-frame', panelUrl);
    if (!this.textures.exists('snake-head')) this.load.image('snake-head', snakeHeadUrl);
    if (!this.textures.exists('snake-body')) this.load.image('snake-body', snakeBodyUrl);
    if (!this.textures.exists('apple')) this.load.image('apple', appleUrl);
  }

  create(): void {
    const body = this.textures.get('snake-body');
    if (!body.has('open-ends')) body.add('open-ends', 0, 32, 0, 256, 166);
    this.animationTime = 0;
    this.glowTime = 0;
    const { columns, rows, startingLength } = SNAKE_SETTINGS;
    const startX = Math.floor(columns / 3);
    const startY = Math.floor(rows / 2);

    this.snake = Array.from({ length: startingLength }, (_, index) => ({
      x: startX - index,
      y: startY,
    }));
    this.previousSnake = this.snake.map((segment) => ({ ...segment }));
    this.direction = DIRECTIONS.ArrowRight;
    this.turnQueue = [];
    this.apple = null;
    this.status = 'ready';
    this.applesCollected = 0;
    this.timeSinceStep = 0;

    if (this.savedRun) {
      this.snake = this.savedRun.snake;
      this.previousSnake = this.snake.map(segment => ({ ...segment }));
      this.direction = this.savedRun.direction;
      this.apple = this.savedRun.apple;
      this.applesCollected = this.savedRun.score;
      this.statusBeforePause = this.savedRun.started ? 'playing' : 'ready';
      this.status = this.resumeOnCreate ? this.statusBeforePause : 'paused';
      this.timeSinceStep = this.savedRun.started ? SNAKE_SETTINGS.stepMs : 0;
      this.savedRun = null;
    }
    this.resumeOnCreate = false;

    this.updateLayout();
    this.arenaBackdrop = this.add.image(0, 0, 'jungle').setOrigin(0);
    this.arenaFrame = this.add.image(0, 0, 'arena-frame');
    this.boardGraphics = this.add.graphics();
    this.drawBoard();
    this.glowGraphics = this.add.graphics();
    this.bodySprites = [];
    this.tailSprite = this.add.rope(0, 0, 'snake-body', 'open-ends').setDepth(2);
    this.appleSprite = this.add.image(0, 0, 'apple').setDepth(3);
    this.headSprite = this.add.image(0, 0, 'snake-head').setDepth(4);
    this.updateSpriteSizes();
    this.setSkins(this.snakeTint, this.appleTint);
    this.drawPieces();
    this.callbacks.onScoreChange(this.applesCollected);
    this.callbacks.onReadyChange(this.status === 'ready' || (this.status === 'paused' && this.statusBeforePause === 'ready'));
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
    if (!this.callbacks.isGameActive() || (this.status !== 'playing' && this.status !== 'ready')) return;
    this.glowTime += Math.min(delta, SNAKE_SETTINGS.stepMs);
    if (this.status === 'ready') {
      this.drawPieces();
      return;
    }

    this.animationTime += Math.min(delta, SNAKE_SETTINGS.stepMs);
    // A hidden tab or slow frame must not move the snake several cells at once.
    this.timeSinceStep += Math.min(delta, SNAKE_SETTINGS.stepMs);
    if (this.timeSinceStep >= SNAKE_SETTINGS.stepMs) {
      this.timeSinceStep -= SNAKE_SETTINGS.stepMs;
      this.step();
    }
    if (this.status === 'playing') {
      this.drawPieces(this.timeSinceStep / SNAKE_SETTINGS.stepMs);
    }
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (!this.callbacks.isGameActive()) return;
    const next = DIRECTIONS[event.code];
    if (!next) return;
    event.preventDefault();
    if (this.status === 'ready') {
      const head = this.snake[0];
      this.direction = next;
      this.snake = Array.from({ length: SNAKE_SETTINGS.startingLength }, (_, index) => ({
        x: head.x - next.x * index,
        y: head.y - next.y * index,
      }));
      this.status = 'playing';
      this.callbacks.onReadyChange(false);
      this.spawnApple();
      this.step();
      this.drawPieces(0);
      return;
    }
    if (this.status !== 'playing') return;

    const lastDirection = this.turnQueue.at(-1) ?? this.direction;
    if (this.turnQueue.length === 2 || sameCell(next, lastDirection)) return;
    if (next.x === -lastDirection.x && next.y === -lastDirection.y) return;
    this.turnQueue.push(next);
  }

  private step(): void {
    this.direction = this.turnQueue.shift() ?? this.direction;

    const head = this.snake[0];
    const next = { x: head.x + this.direction.x, y: head.y + this.direction.y };
    if (!this.isInsideBoard(next)) {
      this.finish('lost', 'Вы столкнулись со стеной');
      return;
    }

    const ateApple = this.apple !== null && sameCell(next, this.apple);
    const occupied = ateApple ? this.snake : this.snake.slice(0, -1);
    if (occupied.some((segment) => sameCell(segment, next))) {
      this.finish('lost', 'Вы столкнулись с хвостом');
      return;
    }

    this.previousSnake = this.snake.map((segment) => ({ ...segment }));
    this.snake.unshift(next);
    if (ateApple) {
      this.applesCollected += 1;
      this.apple = null;
      this.callbacks.onScoreChange(this.applesCollected);
      if (this.applesCollected === SNAKE_SETTINGS.applesToWin) {
        this.drawPieces();
        this.finish('won', 'Все яблоки собраны');
        return;
      }
    } else {
      this.snake.pop();
    }

    if (this.apple === null) this.spawnApple();
    this.persistRun();
  }

  private isInsideBoard(cell: Cell): boolean {
    return cell.x >= 0 && cell.x < SNAKE_SETTINGS.columns
      && cell.y >= 0 && cell.y < SNAKE_SETTINGS.rows;
  }

  private spawnApple(): void {
    const occupied = new Set(this.snake.map(({ x, y }) => `${x},${y}`));
    const reachable: Cell[] = [];
    const visited = new Set<string>(occupied);
    const queue: Cell[] = [this.snake[0]];

    for (let index = 0; index < queue.length; index += 1) {
      const cell = queue[index];
      for (const direction of CARDINAL_DIRECTIONS) {
        const next = { x: cell.x + direction.x, y: cell.y + direction.y };
        const key = `${next.x},${next.y}`;
        if (!this.isInsideBoard(next) || visited.has(key)) continue;
        visited.add(key);
        reachable.push(next);
        queue.push(next);
      }
    }

    if (reachable.length > 0) {
      this.apple = reachable[Phaser.Math.Between(0, reachable.length - 1)];
    }
  }

  private updateLayout(): void {
    const { columns, rows, sidePadding, topPadding, bottomPadding } = SNAKE_SETTINGS;
    const { width, height } = this.scale;
    const side = Math.min(sidePadding, Math.floor(width * 0.04));
    const top = Math.min(topPadding, Math.floor(height * 0.18));
    const bottom = Math.min(bottomPadding, Math.floor(height * 0.04));
    const cellSize = Math.max(1, Math.floor(Math.min(
      (width - side * 2) / columns,
      (height - top - bottom) / rows,
    )));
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
    this.drawPieces(this.status === 'playing' || this.status === 'paused'
      ? this.timeSinceStep / SNAKE_SETTINGS.stepMs : 1);
  }

  private updateSpriteSizes(): void {
    this.headSprite.setDisplaySize(this.layout.cellSize * 1.45, this.layout.cellSize * 1.45);
    this.appleSprite.setDisplaySize(this.layout.cellSize * 1.2, this.layout.cellSize * 1.2);
  }

  private drawBoard(): void {
    const { columns, rows } = SNAKE_SETTINGS;
    const { x: boardX, y: boardY, cellSize } = this.layout;
    const boardWidth = columns * cellSize;
    const boardHeight = rows * cellSize;
    const board = this.boardGraphics;
    board.clear();
    this.arenaBackdrop.setDisplaySize(this.scale.width, this.scale.height);
    this.arenaFrame.setPosition(boardX + boardWidth / 2, boardY + boardHeight / 2 - 8).setDisplaySize(boardWidth + 52, boardHeight + 72);

    board.lineStyle(2, 0x61380f, 0.8).strokeRect(boardX - 12, boardY - 12, boardWidth + 24, boardHeight + 24);
    board.fillStyle(0x536b3c).fillRect(boardX, boardY, boardWidth, boardHeight);
    if (this.gridVisible) {
      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < columns; x += 1) {
          if ((x + y) % 2 === 0) continue;
          board.fillStyle(0x607a46).fillRect(boardX + x * cellSize, boardY + y * cellSize, cellSize, cellSize);
        }
      }
    }
    board.lineStyle(4, 0xd8af58).strokeRect(boardX, boardY, boardWidth, boardHeight);
    const marker = Math.max(14, cellSize * 0.7);
    board.lineStyle(5, 0xf3d28e);
    board.lineBetween(boardX, boardY, boardX + marker, boardY);
    board.lineBetween(boardX, boardY, boardX, boardY + marker);
    board.lineBetween(boardX + boardWidth, boardY + boardHeight, boardX + boardWidth - marker, boardY + boardHeight);
    board.lineBetween(boardX + boardWidth, boardY + boardHeight, boardX + boardWidth, boardY + boardHeight - marker);
  }

  private drawPieces(progress = 1): void {
    const { x: boardX, y: boardY, cellSize } = this.layout;
    this.glowGraphics.clear();
    const positions = this.snake.map((segment, index) => {
      const previous = this.previousSnake[index] ?? segment;
      const x = previous.x + (segment.x - previous.x) * progress;
      const y = previous.y + (segment.y - previous.y) * progress;
      return {
        x: boardX + (x + 0.5) * cellSize,
        y: boardY + (y + 0.5) * cellSize,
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
      rope.setColors(this.snakeTint);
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

    const head = positions[0];
    this.drawGlow(head.x, head.y, cellSize * 0.82, 0x91fbc0, 0);
    this.headSprite.setPosition(head.x, head.y);
    const previousHead = this.previousSnake[0];
    const previousNeck = this.previousSnake[1];
    const previousAngle = Math.atan2(previousHead.y - previousNeck.y, previousHead.x - previousNeck.x);
    const targetAngle = Math.atan2(this.direction.y, this.direction.x);
    const turn = Math.atan2(Math.sin(targetAngle - previousAngle), Math.cos(targetAngle - previousAngle));
    this.headSprite.setRotation(previousAngle + turn * progress);

    this.appleSprite.setVisible(this.apple !== null);
    if (this.apple) {
      const x = boardX + (this.apple.x + 0.5) * cellSize;
      const y = boardY + (this.apple.y + 0.5) * cellSize;
      this.drawGlow(x, y, cellSize * 0.9, 0xffb366, Math.PI * 0.7);
      this.appleSprite.setPosition(x, y);
    }
  }

  private drawGlow(x: number, y: number, radius: number, color: number, phase: number): void {
    const pulse = (1 + Math.sin(this.glowTime * Math.PI * 2 / SNAKE_SETTINGS.glowPeriodMs + phase)) / 2;
    const size = radius * (0.88 + pulse * 0.24);
    // Nested low-opacity layers form a soft falloff instead of a hard disc.
    for (let layer = 0; layer < SNAKE_SETTINGS.glowLayers; layer += 1) {
      const t = layer / SNAKE_SETTINGS.glowLayers;
      const alpha = (0.003 + t * 0.018) * (0.7 + pulse * 0.6);
      this.glowGraphics.fillStyle(color, alpha).fillCircle(x, y, size * (1 - t * 0.85));
    }
  }

  setSkins(snakeTint: number, appleTint: number): void {
    this.snakeTint = snakeTint;
    this.appleTint = appleTint;
    if (!this.headSprite) return;
    this.headSprite.setTint(snakeTint);
    this.tailSprite.setColors(snakeTint);
    this.bodySprites.forEach(sprite => sprite.setColors(snakeTint));
    this.appleSprite.setTint(appleTint);
  }

  restartRun(): void {
    this.savedRun = null;
    this.runAvailable = true;
    this.resumeOnCreate = false;
    saveRun(null);
    this.scene.restart();
  }

  pauseRun(): void {
    if (this.status !== 'ready' && this.status !== 'playing') return;
    this.statusBeforePause = this.status;
    this.status = 'paused';
  }

  resumeRun(): void {
    this.resumeOnCreate = true;
    if (this.status === 'paused') this.status = this.statusBeforePause;
  }

  canContinue(): boolean {
    return this.runAvailable;
  }

  private persistRun(): void {
    if (!this.runAvailable) return;
    saveRun({
      snake: this.snake,
      direction: this.direction,
      apple: this.apple,
      score: this.applesCollected,
      started: this.status === 'playing' || (this.status === 'paused' && this.statusBeforePause === 'playing'),
    });
  }

  setGridVisible(visible: boolean): void {
    this.gridVisible = visible;
    if (this.boardGraphics) this.drawBoard();
  }

  private finish(status: 'won' | 'lost', reason: string): void {
    this.status = status;
    this.runAvailable = false;
    saveRun(null);
    this.callbacks.onResult({ won: status === 'won', reason, apples: this.applesCollected });
  }
}
