import Phaser from 'phaser';
import { SNAKE_SETTINGS } from '../settings/snake';
import { GameScene } from './GameScene';

export function createGame(parent: string, scene: GameScene): Phaser.Game {
  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent,
    width: window.innerWidth,
    height: window.innerHeight,
    render: { antialias: true, antialiasGL: true, roundPixels: false },
    backgroundColor: '#071b1c',
    scene: [scene],
    fps: { target: SNAKE_SETTINGS.renderFps, limit: SNAKE_SETTINGS.renderFps, forceSetTimeOut: false },
    scale: {
      mode: Phaser.Scale.RESIZE,
    },
  };

  return new Phaser.Game(config);
}
