import Phaser from 'phaser';
import { SNAKE_SETTINGS } from '../settings/snake';
import snakeHeadUrl from '../characters/snake-head.png';
import snakeBodyUrl from '../characters/snake-body.png';
import snakeTailUrl from '../characters/snake-tail.png';
import appleUrl from './apple.png';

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
  private layout: BoardLayout = { x: 0, y: 0, cellSize: 32 };
  private boardGraphics!: Phaser.GameObjects.Graphics;
  private glowGraphics!: Phaser.GameObjects.Graphics;
  private snakeGraphics!: Phaser.GameObjects.Graphics;
  private headSprite!: Phaser.GameObjects.Image;
  private bodySprites: Phaser.GameObjects.Image[] = [];
  private tailSprite!: Phaser.GameObjects.Image;
  private appleSprite!: Phaser.GameObjects.Image;

  constructor(private readonly callbacks: GameSceneCallbacks) {
    super('GameScene');
  }

  preload(): void {
    if (!this.textures.exists('snake-head')) this.load.image('snake-head', snakeHeadUrl);
    if (!this.textures.exists('snake-body')) this.load.image('snake-body', snakeBodyUrl);
    if (!this.textures.exists('snake-tail')) this.load.image('snake-tail', snakeTailUrl);
    if (!this.textures.exists('apple')) this.load.image('apple', appleUrl);
  }

  create(): void {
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

    this.updateLayout();
    this.boardGraphics = this.add.graphics();
    this.drawBoard();
    this.glowGraphics = this.add.graphics();
    this.snakeGraphics = this.add.graphics();
    this.bodySprites = [];
    this.tailSprite = this.add.image(0, 0, 'snake-tail').setDepth(2);
    this.appleSprite = this.add.image(0, 0, 'apple').setDepth(3);
    this.headSprite = this.add.image(0, 0, 'snake-head').setDepth(4);
    this.updateSpriteSizes();
    this.drawPieces();
    this.callbacks.onScoreChange(0);
    this.callbacks.onReadyChange(true);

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
    if (this.status !== 'playing') return;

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
    this.bodySprites.forEach((sprite) => sprite.setDisplaySize(
      this.layout.cellSize * 1.2, this.layout.cellSize * 1.3,
    ));
    this.tailSprite.setDisplaySize(this.layout.cellSize * 1.35, this.layout.cellSize * 1.2);
    this.appleSprite.setDisplaySize(this.layout.cellSize * 1.2, this.layout.cellSize * 1.2);
  }

  private drawBoard(): void {
    const { columns, rows } = SNAKE_SETTINGS;
    const { x: boardX, y: boardY, cellSize } = this.layout;
    const boardWidth = columns * cellSize;
    const boardHeight = rows * cellSize;
    const board = this.boardGraphics;
    board.clear();
    board.fillStyle(0x071b1c).fillRect(0, 0, this.scale.width, this.scale.height);
    board.fillStyle(0x0c2626).fillRoundedRect(boardX - 16, boardY - 16, boardWidth + 32, boardHeight + 32, 18);
    board.lineStyle(2, 0x4baf87, 0.45).strokeRect(boardX - 12, boardY - 12, boardWidth + 24, boardHeight + 24);
    board.fillStyle(0x173b37).fillRect(boardX, boardY, boardWidth, boardHeight);
    if (this.gridVisible) {
      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < columns; x += 1) {
          if ((x + y) % 2 === 0) continue;
          board.fillStyle(0x1e4941).fillRect(boardX + x * cellSize, boardY + y * cellSize, cellSize, cellSize);
        }
      }
    }
    board.lineStyle(4, 0x92f4b8).strokeRect(boardX, boardY, boardWidth, boardHeight);
    const marker = Math.max(14, cellSize * 0.7);
    board.lineStyle(5, 0xe4ffdc);
    board.lineBetween(boardX, boardY, boardX + marker, boardY);
    board.lineBetween(boardX, boardY, boardX, boardY + marker);
    board.lineBetween(boardX + boardWidth, boardY + boardHeight, boardX + boardWidth - marker, boardY + boardHeight);
    board.lineBetween(boardX + boardWidth, boardY + boardHeight, boardX + boardWidth, boardY + boardHeight - marker);
  }

  private drawPieces(progress = 1): void {
    const { x: boardX, y: boardY, cellSize } = this.layout;
    this.snakeGraphics.clear();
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

    for (let index = 0; index < positions.length - 1; index += 1) {
      const from = positions[index];
      const to = positions[index + 1];
      this.snakeGraphics.lineStyle(cellSize * 0.78, 0x063b35).lineBetween(from.x, from.y, to.x, to.y);
      this.snakeGraphics.lineStyle(cellSize * 0.62, 0x0b9f72).lineBetween(from.x, from.y, to.x, to.y);
    }

    while (this.bodySprites.length < this.snake.length - 2) {
      const sprite = this.add.image(0, 0, 'snake-body').setDisplaySize(cellSize * 1.2, cellSize * 1.3);
      sprite.setDepth(2);
      this.bodySprites.push(sprite);
    }
    for (let index = 1; index < positions.length - 1; index += 1) {
      const sprite = this.bodySprites[index - 1];
      const towardHead = positions[index - 1];
      const towardTail = positions[index + 1];
      sprite.setPosition(positions[index].x, positions[index].y);
      sprite.setRotation(Math.atan2(towardHead.y - towardTail.y, towardHead.x - towardTail.x));
    }

    const head = positions[0];
    this.glowGraphics.fillStyle(0x91fbc0, 0.2).fillCircle(head.x, head.y, cellSize * 0.65);
    this.headSprite.setPosition(head.x, head.y);
    this.headSprite.setRotation(Math.atan2(this.direction.y, this.direction.x));

    const tail = positions.at(-1)!;
    const beforeTail = positions[positions.length - 2];
    this.tailSprite.setPosition(tail.x, tail.y);
    this.tailSprite.setRotation(Math.atan2(tail.y - beforeTail.y, tail.x - beforeTail.x));

    this.appleSprite.setVisible(this.apple !== null);
    if (this.apple) {
      const x = boardX + (this.apple.x + 0.5) * cellSize;
      const y = boardY + (this.apple.y + 0.5) * cellSize;
      this.glowGraphics.fillStyle(0xff795d, 0.28).fillCircle(x, y, cellSize * 0.72);
      this.appleSprite.setPosition(x, y);
    }
  }

  restartRun(): void {
    this.scene.restart();
  }

  pauseRun(): void {
    if (this.status !== 'ready' && this.status !== 'playing') return;
    this.statusBeforePause = this.status;
    this.status = 'paused';
  }

  resumeRun(): void {
    if (this.status === 'paused') this.status = this.statusBeforePause;
  }

  canContinue(): boolean {
    return this.status === 'ready' || this.status === 'playing' || this.status === 'paused';
  }

  setGridVisible(visible: boolean): void {
    this.gridVisible = visible;
    if (this.boardGraphics) this.drawBoard();
  }

  private finish(status: 'won' | 'lost', reason: string): void {
    this.status = status;
    this.callbacks.onResult({ won: status === 'won', reason, apples: this.applesCollected });
  }
}
