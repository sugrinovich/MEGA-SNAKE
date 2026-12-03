import Phaser from 'phaser';
import { SNAKE_SETTINGS } from '../settings/snake';
import snakeHeadUrl from '../characters/snake-head.png';
import appleUrl from './apple.png';

type Cell = { x: number; y: number };
type Direction = Cell;
type GameStatus = 'ready' | 'playing' | 'paused' | 'won' | 'lost';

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
  private boardGraphics!: Phaser.GameObjects.Graphics;
  private snakeGraphics!: Phaser.GameObjects.Graphics;
  private headSprite!: Phaser.GameObjects.Image;
  private appleSprite!: Phaser.GameObjects.Image;
  private scoreText!: Phaser.GameObjects.Text;
  private instructionText!: Phaser.GameObjects.Text;

  constructor(private readonly isGameActive: () => boolean) {
    super('GameScene');
  }

  preload(): void {
    if (!this.textures.exists('snake-head')) this.load.image('snake-head', snakeHeadUrl);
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

    this.boardGraphics = this.add.graphics();
    this.drawBoard();
    this.snakeGraphics = this.add.graphics();
    this.headSprite = this.add.image(0, 0, 'snake-head')
      .setDisplaySize(SNAKE_SETTINGS.cellSize * 1.3, SNAKE_SETTINGS.cellSize * 1.3);
    this.appleSprite = this.add.image(0, 0, 'apple')
      .setDisplaySize(SNAKE_SETTINGS.cellSize * 0.88, SNAKE_SETTINGS.cellSize * 0.88);
    this.scoreText = this.add.text(32, 26, '', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '24px',
      color: '#ecfff5',
    });
    this.instructionText = this.add.text(928, 70, 'Нажмите WASD / стрелку, чтобы начать', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '16px',
      color: '#a9c9b8',
    }).setOrigin(1, 0);
    this.updateScore();
    this.drawPieces();

    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('Keyboard input is unavailable.');
    keyboard.on('keydown', this.onKeyDown, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard.off('keydown', this.onKeyDown, this);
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
    if (!this.isGameActive()) return;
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
      this.instructionText.setText('WASD / стрелки');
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
      this.updateScore();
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

  private drawBoard(): void {
    const { boardX, boardY, cellSize, columns, rows } = SNAKE_SETTINGS;
    const board = this.boardGraphics;
    board.clear();
    board.fillStyle(0x102426).fillRect(boardX, boardY, columns * cellSize, rows * cellSize);
    if (this.gridVisible) {
      board.lineStyle(1, 0x37635c, 0.42);
      for (let x = 1; x < columns; x += 1) {
        board.lineBetween(boardX + x * cellSize, boardY, boardX + x * cellSize, boardY + rows * cellSize);
      }
      for (let y = 1; y < rows; y += 1) {
        board.lineBetween(boardX, boardY + y * cellSize, boardX + columns * cellSize, boardY + y * cellSize);
      }
    }
    board.lineStyle(3, 0x6ee7b7).strokeRect(boardX, boardY, columns * cellSize, rows * cellSize);
  }

  private drawPieces(progress = 1): void {
    const { boardX, boardY, cellSize } = SNAKE_SETTINGS;
    this.snakeGraphics.clear();
    this.snake.forEach((segment, index) => {
      const previous = this.previousSnake[index] ?? segment;
      const x = previous.x + (segment.x - previous.x) * progress;
      const y = previous.y + (segment.y - previous.y) * progress;
      if (index === 0) {
        this.headSprite.setPosition(
          boardX + (x + 0.5) * cellSize,
          boardY + (y + 0.5) * cellSize,
        );
        this.headSprite.setRotation(Math.atan2(this.direction.y, this.direction.x));
        return;
      }
      this.snakeGraphics.fillStyle(0x0d9488);
      this.snakeGraphics.fillRoundedRect(
        boardX + x * cellSize + 3,
        boardY + y * cellSize + 3,
        cellSize - 6,
        cellSize - 6,
        7,
      );
    });

    this.appleSprite.setVisible(this.apple !== null);
    if (this.apple) this.appleSprite.setPosition(
      boardX + (this.apple.x + 0.5) * cellSize,
      boardY + (this.apple.y + 0.5) * cellSize,
    );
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

  private updateScore(): void {
    this.scoreText.setText(`Яблоки: ${this.applesCollected} / ${SNAKE_SETTINGS.applesToWin}`);
  }

  private finish(status: 'won' | 'lost', reason: string): void {
    this.status = status;
    const { width, height } = this.scale;
    this.add.rectangle(width / 2, height / 2, width, height, 0x071719, 0.88);
    this.add.text(width / 2, height / 2 - 98, status === 'won' ? 'Уровень пройден' : 'Попытка окончена', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '42px',
      color: '#ecfff5',
    }).setOrigin(0.5);
    this.add.text(width / 2, height / 2 - 24, `${reason} · Яблоки: ${this.applesCollected}`, {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '22px',
      color: '#abc9bb',
    }).setOrigin(0.5);

    const restart = this.add.rectangle(width / 2, height / 2 + 64, 240, 58, 0xa9f3bc)
      .setInteractive({ useHandCursor: true });
    this.add.text(width / 2, height / 2 + 64, 'Сыграть снова', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '22px',
      color: '#0b2420',
    }).setOrigin(0.5);
    restart.on('pointerdown', () => this.scene.restart());
  }
}
