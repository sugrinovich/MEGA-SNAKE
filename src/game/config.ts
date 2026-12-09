import Phaser from 'phaser';
import { SNAKE_SETTINGS } from '../settings/snake';
import { GameScene } from './GameScene';

export function createGame(parent: string, scene: GameScene): Phaser.Game {
  // Render Retina pixels directly; cap density to limit GPU load.
  const renderDensity = () => Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent,
    width: Math.round(window.innerWidth * renderDensity()),
    height: Math.round(window.innerHeight * renderDensity()),
    render: { antialias: true, antialiasGL: true, roundPixels: false },
    backgroundColor: '#071b1c',
    scene: [scene],
    fps: { target: SNAKE_SETTINGS.renderFps, limit: SNAKE_SETTINGS.renderFps, forceSetTimeOut: false },
    scale: {
      mode: Phaser.Scale.FIT,
    },
    callbacks: {
      postBoot(game) {
        const resize = () => {
          const density = renderDensity();
          game.scale.setGameSize(
            Math.round(window.innerWidth * density),
            Math.round(window.innerHeight * density),
          );
        };
        window.addEventListener('resize', resize);
        game.events.once(Phaser.Core.Events.DESTROY, () => window.removeEventListener('resize', resize));
        resize();
      },
    },
  };

  return new Phaser.Game(config);
}
