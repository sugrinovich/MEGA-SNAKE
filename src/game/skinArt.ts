import snakeHeadUrl from '../characters/snake-head.png';
import snakeSapphireUrl from '../characters/snake-sapphire.png';
import snakeAmberUrl from '../characters/snake-amber.png';
import snakeAmethystUrl from '../characters/snake-amethyst.png';
import appleUrl from './apple.png';
import appleGoldUrl from './apple-gold.png';
import appleAzureUrl from './apple-azure.png';
import appleRoseUrl from './apple-rose.png';
import beetleUrl from '../characters/jungle-beetle.png';
import beetleScarletUrl from '../characters/beetle-scarlet.png';
import beetleAzureUrl from '../characters/beetle-azure.png';
import beetleGoldUrl from '../characters/beetle-gold.png';
import spikesUrl from './trap-spikes.png';
import flowerUrl from './trap-flower.png';
import sporesUrl from './trap-spores.png';
import frostUrl from './trap-frost.png';
import sunflowerUrl from './trap-sunflower.png';
import moonsporeUrl from './trap-moonspore.png';

export const SKIN_ART: Record<string, string> = {
  emerald: snakeHeadUrl, forest: snakeHeadUrl,
  sapphire: snakeSapphireUrl, amber: snakeAmberUrl, amethyst: snakeAmethystUrl,
  ruby: appleUrl, sunset: appleUrl,
  'gold-apple': appleGoldUrl, 'azure-apple': appleAzureUrl, 'rose-apple': appleRoseUrl,
  'jungle-beetle': beetleUrl, 'scarlet-beetle': beetleScarletUrl,
  'azure-beetle': beetleAzureUrl, 'gold-beetle': beetleGoldUrl,
  'trap-spikes': spikesUrl, 'trap-flower': flowerUrl, 'trap-spores': sporesUrl,
  'trap-frost': frostUrl, 'trap-sunflower': sunflowerUrl, 'trap-moonspore': moonsporeUrl,
};
