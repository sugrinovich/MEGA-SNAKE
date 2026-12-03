import './style.css';
import './ui/menu.css';
import { createGame } from './game/config';
import { GameScene } from './game/GameScene';
import { createMenu } from './ui/menu';

let menu: ReturnType<typeof createMenu> | undefined;
const scene = new GameScene(() => menu?.isPlaying() ?? false);
createGame('game', scene);
menu = createMenu(scene);
