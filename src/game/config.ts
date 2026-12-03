import Phaser from 'phaser';
import { GameScene } from './GameScene';

export function createGame(parent: string, scene: GameScene): Phaser.Game {
  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent,
    width: window.innerWidth,
    height: window.innerHeight,
    backgroundColor: '#071b1c',
    scene: [scene],
    scale: {
      mode: Phaser.Scale.RESIZE,
    },
  };

  return new Phaser.Game(config);
}
