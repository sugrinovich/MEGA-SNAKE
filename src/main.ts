import './style.css';
import './ui/menu.css';
import { createGame } from './game/config';
import { GameScene } from './game/GameScene';
import { createMenu, type MenuController } from './ui/menu';
import { createMenuSnake } from './ui/menuSnake';

let menu: MenuController | undefined;
const scene = new GameScene({
  isGameActive: () => menu?.isPlaying() ?? false,
  onScoreChange: (score) => menu?.setScore(score),
  onReadyChange: (ready) => menu?.setReady(ready),
  onResult: (result) => menu?.showResult(result),
});
createGame('game', scene);
const menuSnake = createMenuSnake(document.getElementById('main-menu')!);
menu = createMenu(scene, menuSnake.setActive);
if (import.meta.hot) import.meta.hot.dispose(() => menuSnake.destroy());
