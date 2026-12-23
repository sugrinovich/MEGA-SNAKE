import './style.css';
import './ui/menu.css';
import { createGame } from './game/config';
import { GameScene } from './game/GameScene';
import { createMenu, type MenuController } from './ui/menu';
import { initMetrika } from './ui/metrika';

initMetrika();
let menu: MenuController | undefined;
const scene = new GameScene({
  isGameActive: () => menu?.isPlaying() ?? false,
  onChargeChange: (score) => menu?.setCharge(score),
  onLevelChange: (level, defeated, apples) => menu?.setLevel(level, defeated, apples),
  onSlowChange: (state) => menu?.setSlow(state),
  onReadyChange: (ready) => menu?.setReady(ready),
  onResult: (result) => menu?.showResult(result),
  onTutorialChange: (stage) => menu?.setTutorial(stage),
  onTrainingChange: (stage, progress) => menu?.setTraining(stage, progress),
  onClassicScore: (apples) => menu?.setClassicScore(apples),
});
createGame('game', scene);
menu = createMenu(scene);
