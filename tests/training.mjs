import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';

// Exercise real scene rules/storage with a renderer stub, not a browser or FPS test.
const dataUrl = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
const phaser = dataUrl(`
function graphic() {
  const target = {frame:{height:166},vertices:new Float32Array(4096)};
  const proxy = new Proxy(target,{get(t,k){
    if(k in t)return t[k];
    return (...args)=>{t[k+'Args']=args;return proxy;};
  }});return proxy;
}
export default {
 Scene: class { constructor() {
   this.add = {image:graphic,graphics:graphic,rope:graphic};
   this.textures = {get:()=>({has:()=>true})};
   this.scale = {width:1440,height:900,displaySize:{width:1440},on(){},off(){}};
   this.input = {keyboard:{on(){},off(){}}};
   this.events = {once(){}};
   this.scene = {restart(){}};
 }}, Math:{Between:()=>0}, TintModes:{FILL:1,MULTIPLY:0}, Scenes:{Events:{SHUTDOWN:'shutdown'}}
};`);
const modules = new Map();
function moduleUrl(path) {
  if (modules.has(path)) return modules.get(path);
  let code = stripTypeScriptTypes(readFileSync(path, 'utf8'), { mode: 'transform' });
  code = code.replace(/import\s+['"][^'"]+\.css['"];?/g, '');
  code = code.replace(/from\s+(['"])([^'"]+)\1/g, (_, quote, specifier) => {
    const url = specifier === 'phaser' ? phaser : specifier.endsWith('.png')
      ? dataUrl('export default "sprite.png";')
      : moduleUrl(resolve(dirname(path), `${specifier}.ts`));
    return `from '${url}'`;
  });
  const url = dataUrl(code);
  modules.set(path,url);
  return url;
}
const storage = new Map();
globalThis.localStorage = {
  getItem:key=>storage.get(key)??null,
  setItem:(key,value)=>storage.set(key,value),
  removeItem:key=>storage.delete(key),
};
const {GameScene} = await import(moduleUrl(resolve('src/game/GameScene.ts')));
const {saveRun,loadRun} = await import(moduleUrl(resolve('src/game/savedRun.ts')));
function game() {
  const results = [];
  const scene = new GameScene({isGameActive:()=>true,onChargeChange(){},onReadyChange(){},onResult:r=>results.push(r)});
  scene.create();
  return {scene,results};
}
function almostCharged(scene) {
  scene.stage=2;
  scene.status='playing';
  scene.runAvailable=true;
  scene.applesCollected=9;
  scene.charge=9;
  scene.snake=Array.from({length:12},(_,i)=>({x:19-i,y:8}));
  scene.previousSnake=structuredClone(scene.snake);
  scene.direction={x:1,y:0};
  scene.apple={x:20,y:8};
}

test('intro blocks movement, apples unlock stage 2 with length, beetle unlocks stage 3',()=>{
  storage.clear();
  const {scene,results}=game();
  assert.equal(scene.status,'intro');
  const initial=structuredClone(scene.snake);
  scene.update(0,1000);
  assert.deepEqual(scene.snake,initial);
  assert.equal(scene.mob.sprite.setVisibleArgs[0],false);
  scene.dismissTutorial();assert.equal(scene.status,'playing');
  scene.runAvailable=true;
  scene.applesCollected=4;
  scene.snake=Array.from({length:7},(_,i)=>({x:15-i,y:8}));
  scene.apple={x:16,y:8};scene.step();
  assert.equal(scene.checkpoint,2);assert.equal(results.length,0);
  scene.create();
  assert.equal(scene.stage,2);assert.equal(scene.status,'intro');
  assert.equal(scene.snake.length,8);assert.deepEqual(scene.snake[0],initial[0]);
  assert.equal(scene.charge,5);assert.equal(loadRun().stage,2);
  const restored=game();restored.scene.resumeRun();
  assert.equal(restored.scene.status,'intro');
  restored.scene.dismissTutorial();
  almostCharged(restored.scene);restored.scene.step();
  assert.equal(restored.scene.charge,10);assert.equal(restored.scene.snake.length,13);
  restored.scene.snake=Array.from({length:13},(_,i)=>({x:20-i,y:8}));
  restored.scene.step();
  assert.equal(restored.scene.status,'celebrating');assert.equal(restored.scene.charge,0);
  assert.equal(restored.results.length,0);
  restored.scene.pauseRun();const time=restored.scene.victoryTime;
  restored.scene.update(0,5000);assert.equal(restored.scene.victoryTime,time);
  restored.scene.resumeRun();
  for(let i=0;i<13;i++)restored.scene.update(0,170);
  assert.equal(restored.scene.checkpoint,3);assert.equal(restored.results.length,0);
  restored.scene.create();
  assert.equal(restored.scene.status,'intro');assert.equal(restored.scene.snake.length,13);
  assert.equal(restored.scene.charge,0);assert.equal(restored.scene.mob.sprite.setVisibleArgs[0],false);
});

test('stage 2 death silently retries stage 2 with five apples; explicit new game resets checkpoint',()=>{
  storage.clear();storage.set('mega-snake-training-checkpoint-v1','2');
  const {scene,results}=game();scene.dismissTutorial();
  scene.snake=Array.from({length:13},(_,i)=>({x:27-i,y:8}));scene.step();
  assert.equal(scene.status,'dying');assert.equal(scene.charge,0);
  for(let i=0;i<9;i++)scene.update(0,170);
  assert.equal(results.length,0);assert.equal(scene.checkpoint,2);
  const reload=game();assert.equal(reload.scene.stage,2);assert.equal(reload.scene.canContinue(),true);
  scene.restartRun();scene.create();
  assert.equal(scene.stage,2);assert.equal(scene.charge,5);assert.equal(scene.snake.length,8);
  assert.equal(scene.status,'ready');
  scene.onKeyDown({code:'KeyX',preventDefault(){}});assert.equal(scene.status,'playing');
  scene.restartRun(true);scene.create();
  assert.equal(scene.stage,1);assert.equal(scene.snake.length,3);assert.equal(scene.charge,0);
});

test('trap replaces bait only when facing it at two cells; player has two steps to evade',()=>{
  storage.clear();storage.set('mega-snake-training-checkpoint-v1','3');
  const {scene,results}=game();scene.dismissTutorial();
  scene.armTrap();assert.equal(scene.trapState,null);
  scene.step();assert.equal(scene.trapState,null);
  scene.step();assert.equal(scene.trapState.age,0);assert.equal(scene.apple,null);
  const snapshot=loadRun();assert.equal(snapshot.stage,3);assert.equal(snapshot.trap.age,0);
  const restored=game();restored.scene.resumeRun();
  assert.deepEqual(restored.scene.trapState,snapshot.trap);
  restored.scene.pauseRun();restored.scene.update(0,5000);assert.equal(restored.scene.trapState.age,0);
  restored.scene.resumeRun();restored.scene.step();assert.equal(restored.scene.status,'playing');
  restored.scene.step();assert.equal(restored.scene.status,'dying');
  for(let i=0;i<6;i++)restored.scene.update(0,280);
  assert.equal(restored.results.length,0);assert.equal(results.length,0);
  restored.scene.restartRun();restored.scene.create();
  assert.equal(restored.scene.stage,3);assert.equal(restored.scene.dodges,0);
});

test('three real side evasions unlock the time slow lesson without a reward',()=>{
  storage.clear();storage.set('mega-snake-training-checkpoint-v1','3');
  const {scene,results}=game();scene.dismissTutorial();
  for(let kind=0;kind<3;kind++) {
    scene.snake=Array.from({length:13},(_,i)=>({x:14-i,y:8}));
    scene.previousSnake=structuredClone(scene.snake);scene.direction={x:1,y:0};
    scene.apple={x:16,y:8};scene.trapState=null;scene.armTrap();
    assert.equal(scene.trapState.kind,kind);
    scene.direction={x:0,y:-1};
    for(let i=0;i<6+kind;i++)scene.step();
    assert.equal(scene.dodges,kind+1);
    if(kind<2)assert.equal(results.length,0);
  }
  assert.equal(results.length,0);
  assert.equal(scene.checkpoint,4);assert.equal(loadRun(),null);
  scene.create();assert.equal(scene.stage,4);assert.equal(scene.status,'intro');
  assert.equal(scene.snake.length,13);assert.equal(scene.slow.cooldown,0);

});

test('no trap when facing away or both side exits are blocked',()=>{
  storage.clear();storage.set('mega-snake-training-checkpoint-v1','3');
  const {scene}=game();scene.dismissTutorial();scene.apple={x:11,y:8};
  scene.direction={x:0,y:1};scene.armTrap();assert.equal(scene.trapState,null);
  scene.direction={x:1,y:0};scene.snake.push({x:9,y:7},{x:9,y:9},{x:8,y:9});
  scene.armTrap();assert.equal(scene.trapState,null);
});

test('self collision animates before defeat, pauses, ignores turns and resets on retry',()=>{
  storage.clear();
  const {scene,results}=game();
  scene.status='playing';
  scene.snake=[{x:9,y:8},{x:9,y:9},{x:10,y:9},{x:10,y:8},{x:11,y:8}];
  scene.direction={x:1,y:0};
  scene.step();
  assert.equal(scene.status,'dying');
  assert.equal(loadRun(),null);
  const snake=structuredClone(scene.snake);
  scene.onKeyDown({code:'ArrowUp',preventDefault(){}});
  assert.equal(scene.turnQueue.length,0);
  for(let i=0;i<4;i++) scene.update(0,170);
  assert.equal(results.length,0);
  const alpha=scene.headSprite.setAlphaArgs[0];
  assert.ok(alpha>0 && alpha<1);
  assert.equal(scene.tailSprite.setAlphaArgs[0],alpha);
  scene.pauseRun();
  const elapsed=scene.deathTime;
  scene.update(0,5000);
  assert.equal(scene.deathTime,elapsed);
  scene.resumeRun();
  for(let i=0;i<5;i++) scene.update(0,170);
  assert.deepEqual(scene.snake,snake);
  assert.equal(results.length,0);
  assert.equal(scene.headSprite.setAlphaArgs[0],0);
  scene.restartRun();scene.create();
  assert.equal(scene.status,'ready');
  assert.equal(scene.deathReason,'');
  assert.equal(scene.headSprite.setAlphaArgs[0],1);
  assert.equal(scene.tailSprite.setAlphaArgs[0],1);
});

test('legacy saves migrate and invalid trap snapshots are rejected',()=>{
  storage.clear();
  const old={snake:[{x:21,y:8},{x:20,y:8},{x:19,y:8}],direction:{x:1,y:0},apple:{x:10,y:7},score:0,started:true};
  saveRun(old);const {scene}=game();assert.equal(scene.stage,1);assert.equal(loadRun().stage,1);
  for(const bad of [{...old,mob:old.apple},{...old,mob:old.snake[0]},{...old,mob:{x:99,y:8}}, {...old,apple:null}]) {
    saveRun(bad);assert.equal(loadRun(),null);
  }
  saveRun(null);storage.set('mega-snake-training-checkpoint-v1','3');
  const third=game().scene;third.dismissTutorial();third.step();third.step();
  const trap=loadRun();assert.ok(trap.trap);
  for(const change of [{age:99},{kind:4},{cell:{x:99,y:0}},{approach:{x:0,y:0}}]) {
    saveRun({...trap,trap:{...trap.trap,...change}});assert.equal(loadRun(),null);
  }
});

test('victory opens result with 3 staggered stars; map requires click; reward is not duplicated',async()=>{
  storage.clear();
  class Element {
    children=[];handlers={};style={setProperty(name,value){this[name]=value;}};dataset={};clientWidth=1000;scrollLeft=0;
    classes=new Set();
    classList={toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)};
    addEventListener(name,handler){this.handlers[name]=handler;}
    setAttribute(){}
    replaceChildren(){this.children=[];}
    append(...nodes){this.children.push(...nodes);}
    focus(){document.activeElement=this;}
    blur(){}
    click(){this.handlers.click?.();}
    scrollTo(options){this.scrollLeft=options.left;}
  }
  const elements=new Map([...readFileSync('index.html','utf8').matchAll(/id="([^"]+)"/g)]
    .map(match=>[match[1],new Element()]));
  globalThis.HTMLElement=Element;
  globalThis.document={getElementById:id=>elements.get(id),createElement:()=>new Element(),activeElement:null};
  const keyHandlers=[];
  globalThis.window={addEventListener(name,fn,capture){if(name==='keydown')keyHandlers.push({fn,capture});},matchMedia:()=>({matches:false})};
  const {createMenu}=await import(moduleUrl(resolve('src/ui/menu.ts')));
  const {loadProfile}=await import(moduleUrl(resolve('src/game/profile.ts')));
  const {scene}=game();
  const menu=createMenu(scene);
  const secondLevel=elements.get('map-viewport').children[0].children[1];
  assert.equal(secondLevel.disabled,true);
  for (const [kind, title] of [['snake','Облики змейки'],['apple','Облики яблока'],['beetle','Облики жука'],['trap','Облики ловушек']]) {
    elements.get(`open-${kind}-skins`).click();
    assert.equal(elements.get('inventory-overview').hidden,true);
    assert.equal(elements.get('collection-title').textContent,title);
    assert.ok(elements.get('skin-grid').children.length > 0);
    assert.equal(elements.get('inventory-back').hidden,false);
    assert.equal(elements.has('snake-category'),false);
    elements.get('inventory-back').click();
    assert.equal(elements.get('inventory-overview').hidden,false);
    assert.equal(document.activeElement,elements.get(`open-${kind}-skins`));
  }
  elements.get('result-restart').click();
  menu.setTutorial(1);
  assert.equal(elements.get('tutorial-overlay').hidden,false);
  const capture=keyHandlers.find(handler=>handler.capture).fn;
  let stopped=false;
  capture({code:'KeyP',repeat:true,preventDefault(){},stopImmediatePropagation(){stopped=true;}});
  assert.equal(scene.status,'intro');
  capture({code:'KeyP',repeat:false,preventDefault(){},stopImmediatePropagation(){stopped=true;}});
  assert.equal(stopped,true);assert.equal(scene.status,'intro');
  elements.get('tutorial-start').click();assert.equal(scene.status,'playing');
  menu.setTraining(1,0);assert.equal(elements.get('charge-panel').hidden,true);
  menu.setTraining(2,0);assert.equal(elements.get('charge-panel').hidden,false);
  menu.setTutorial(null);assert.equal(elements.get('tutorial-overlay').hidden,true);
  const cells=elements.get('charge-segments').children;
  assert.equal(cells.length,10);
  menu.setCharge(7);
  assert.equal(elements.get('charge-meter').style['--charge-cutoff'],'30%');
  assert.equal(cells.filter(cell=>cell.classes.has('is-filled')).length,7);
  menu.setCharge(10);
  assert.equal(elements.get('charge-meter').style['--charge-cutoff'],'0%');
  assert.equal(cells.filter(cell=>cell.classes.has('is-filled')).length,10);
  assert.equal(elements.get('charge-meter').classes.has('is-charged'),true);
  menu.setCharge(0);
  assert.equal(elements.get('charge-meter').style['--charge-cutoff'],'100%');
  assert.equal(cells.filter(cell=>cell.classes.has('is-filled')).length,0);
  assert.equal(elements.get('charge-meter').classes.has('is-charged'),false);
  const won={won:true,reason:'Жук побеждён',apples:10};
  menu.showResult(won);
  assert.equal(elements.get('result-menu').hidden,false);
  assert.equal(elements.get('map-menu').hidden,true);
  assert.equal(elements.get('result-title').textContent,'Раунд пройден!');
  const stars=elements.get('result-stars');
  assert.equal(stars.hidden,false);
  assert.deepEqual(stars.children.map(s=>s.style.animationDelay),['250ms','700ms','1150ms']);
  menu.showResult(won);
  assert.equal(loadProfile().apples,10);
  assert.equal(loadProfile().stars,3);
  elements.get('result-main').click();
  assert.equal(elements.get('map-menu').hidden,false);
  assert.equal(secondLevel.disabled,false);
  assert.equal(elements.get('result-menu').hidden,true);
  elements.get('result-restart').click();
  menu.showResult({won:false,reason:'Стена',apples:2});
  assert.equal(stars.hidden,true);
  assert.equal(stars.children.length,0);
  assert.equal(loadProfile().apples,10);
  elements.get('result-restart').click();
  menu.showResult({won:true,reason:'Три жука',apples:37,level:2,reward:20});
  menu.showResult({won:true,reason:'Три жука',apples:37,level:2,reward:20});
  assert.equal(loadProfile().apples,30);
  assert.deepEqual(loadProfile().levelStars,[3,3]);
});

test('time slow lasts five seconds and recharges thirty seconds after activation', async()=>{
  const {TimeSlow}=await import(moduleUrl(resolve('src/game/TimeSlow.ts')));
  const ability=new TimeSlow();
  assert.equal(ability.activate(),true);
  assert.equal(ability.activate(),false);
  assert.equal(ability.advance(4000),1600);
  assert.deepEqual(ability.snapshot(),{remaining:1000,cooldown:26000});
  assert.equal(ability.advance(2000),1400); // one second slowed, one normal
  assert.deepEqual(ability.snapshot(),{remaining:0,cooldown:24000});
  assert.equal(ability.activate(),false);
  ability.advance(24000);assert.equal(ability.activate(),true);
});

test('Space slows scene movement, ignores repeat, freezes on pause and survives reload',()=>{
  storage.clear();storage.set('mega-snake-training-checkpoint-v1','4');
  const {scene}=game();scene.runAvailable=true;
  scene.activateSlow();assert.equal(scene.slow.remaining,0); // intro cannot spend ability
  scene.dismissTutorial();
  scene.onKeyDown({code:'Space',repeat:true,preventDefault(){}});
  assert.equal(scene.slow.remaining,0);
  scene.onKeyDown({code:'Space',repeat:false,preventDefault(){}});
  assert.equal(scene.slow.remaining,5000);
  const head=structuredClone(scene.snake[0]);
  scene.update(0,100);
  assert.equal(scene.timeSinceStep,40);
  assert.deepEqual(scene.snake[0],head);
  assert.equal(scene.slow.remaining,4900);
  scene.pauseRun();scene.update(0,1000);
  assert.equal(scene.slow.remaining,4900);
  assert.equal(loadRun().slow.remaining,4900);
  const restored=game().scene;restored.resumeRun();
  assert.equal(restored.slow.remaining,4900);
  restored.activateSlow();assert.equal(restored.slow.remaining,4900);
  const save=loadRun();
  saveRun({...save,slow:{remaining:5001,cooldown:30000}});assert.equal(loadRun(),null);
  saveRun({...save,slow:{remaining:4000,cooldown:0}});assert.equal(loadRun(),null);
  restored.restartRun(true);assert.equal(restored.slow.cooldown,0);
});


test('fourth lesson needs three passage points during slow time; close traps kill and retry restores ability',()=>{
  storage.clear();
  const early=game().scene;early.dismissTutorial();early.activateSlow();
  assert.equal(early.slow.remaining,0);
  storage.clear();storage.set('mega-snake-training-checkpoint-v1','4');
  const {scene,results}=game();scene.runAvailable=true;scene.dismissTutorial();
  assert.equal(scene.courseTraps.length,3);assert.equal(scene.apple,null);
  for(let i=0;i<6;i++)scene.step();assert.equal(scene.status,'dying');
  for(let i=0;i<9;i++)scene.update(0,170);
  scene.create();assert.equal(scene.status,'ready');assert.equal(scene.slow.cooldown,0);
  scene.startCheckpoint();
  for(let i=0;i<5;i++)scene.step(); // 14,8: first trap one cell ahead
  scene.direction={x:0,y:-1};scene.step(); // 14,7: second trap one cell ahead
  assert.equal(scene.slowPassed,0);assert.equal(results.length,0);
  scene.restartRun();scene.create();scene.dismissTutorial();
  for(let i=0;i<5;i++)scene.step();
  scene.activateSlow();
  scene.direction={x:0,y:-1};scene.step();
  assert.equal(scene.slowPassed,1);assert.equal(loadRun().slowPassed,1);
  const restored=game();restored.scene.resumeRun();assert.equal(restored.scene.slowPassed,1);
  restored.scene.direction={x:1,y:0};restored.scene.step();restored.scene.step(); // 16,7: third trap one cell ahead
  assert.equal(restored.scene.slowPassed,2);
  restored.scene.direction={x:0,y:1};restored.scene.step(); // 16,8: safely past first trap
  assert.equal(restored.results.length,0);assert.equal(restored.scene.slowPassed,3);
  restored.scene.update(0,100);assert.equal(restored.scene.finishSurvivalTime,100);
  restored.scene.pauseRun();restored.scene.update(0,1000);
  assert.equal(restored.scene.finishSurvivalTime,100);
  const final=game();final.scene.resumeRun();
  assert.equal(final.scene.finishSurvivalTime,100);
  // Keep moving safely away from the obstacle course while the real-time timer runs.
  for(let i=0;i<33;i++) {
    if(final.scene.snake[0].y >= 12) final.scene.onKeyDown({code:'ArrowRight',preventDefault(){}});
    final.scene.update(0,100);
  }
  assert.equal(final.results.length,0);
  final.scene.update(0,100);assert.equal(final.results.length,1);assert.equal(final.results[0].won,true);
  assert.equal(final.results[0].apples,10);assert.equal(final.scene.checkpoint,1);
  // A collision after checkpoint three must still fail, without awarding victory.
  restored.scene.resumeRun();restored.scene.direction={x:-1,y:0};restored.scene.step();
  assert.equal(restored.scene.status,'dying');
  for(let i=0;i<25;i++)restored.scene.update(0,170);
  assert.equal(restored.results.length,0);


});


test('existing inventory retains purchases and receives base beetle and trap skins',async()=>{
  storage.clear();
  storage.set('mega-snake-profile-v1',JSON.stringify({apples:15,owned:['emerald','ruby','forest'],snake:'forest',apple:'ruby',stars:3}));
  const {loadProfile}=await import(moduleUrl(resolve('src/game/profile.ts')));
  const profile=loadProfile();
  assert.equal(profile.snake,'forest');assert.equal(profile.apples,15);assert.equal(profile.stars,3);
  assert.equal(profile.beetle,'jungle-beetle');assert.deepEqual(profile.trap,['trap-spikes','trap-flower','trap-spores']);
  assert.ok(profile.owned.includes('jungle-beetle') && profile.owned.includes('trap-spikes'));
});

test('trap loadout keeps three distinct owned skins and persists their order',async()=>{
  storage.clear();
  const {loadProfile,saveProfile,equipTrap}=await import(moduleUrl(resolve('src/game/profile.ts')));
  const profile=loadProfile();
  assert.equal(equipTrap(profile,'trap-spores',0),true);
  assert.deepEqual(profile.trap,['trap-spores','trap-flower','trap-spikes']);
  assert.equal(equipTrap(profile,'ruby',1),false);
  assert.equal(equipTrap(profile,'trap-spikes',3),false);
  saveProfile(profile);assert.deepEqual(loadProfile().trap,profile.trap);
  saveProfile({...profile,trap:['trap-spikes','trap-spikes','trap-spores']});
  assert.deepEqual(loadProfile().trap,['trap-spikes','trap-flower','trap-spores']);
  storage.set('mega-snake-training-checkpoint-v1','4');
  const {scene}=game();scene.setTrapSkins(profile.trap);scene.drawPieces();
  assert.equal(scene.courseTraps[0].image.setTextureArgs[0],'trap-2');
  assert.equal(scene.courseTraps[2].image.setTextureArgs[0],'trap-0');
});

function battleGame() {
  storage.clear();
  const run=game();run.scene.startLevel(2);run.scene.create();run.scene.startCheckpoint();
  return run;
}

test('level two keeps all mechanics together, recharges after each kill, and rewards twenty',()=>{
  const {scene,results}=battleGame();
  assert.equal(scene.getLevel(),2);assert.equal(scene.battle.liveCells().length,3);
  assert.equal(scene.slow.cooldown,0);
  scene.applesCollected=9;scene.charge=9;
  scene.snake=Array.from({length:12},(_,i)=>({x:18-i,y:8}));
  scene.previousSnake=structuredClone(scene.snake);scene.apple={x:19,y:8};
  scene.step();assert.equal(scene.charge,10);assert.equal(scene.applesCollected,10);
  assert.equal(scene.stage,1);assert.equal(scene.status,'playing'); // no tutorial stage change
  scene.hitBattleMob(0);assert.equal(scene.charge,0);assert.equal(scene.battle.defeated,1);
  const saved=loadRun();assert.equal(saved.level,2);assert.equal(saved.battle.patrols[0].dead,true);
  const restored=game().scene;restored.resumeRun();
  assert.equal(restored.getLevel(),2);assert.equal(restored.battle.defeated,1);assert.equal(restored.charge,0);
  scene.charge=10;scene.hitBattleMob(1);assert.equal(scene.charge,0);assert.equal(results.length,0);
  scene.charge=10;scene.hitBattleMob(2);assert.equal(scene.status,'celebrating');
  assert.equal(loadRun(),null);
  scene.pauseRun();scene.update(0,1000);assert.equal(scene.victoryTime,0);scene.resumeRun();
  for(let i=0;i<11;i++)scene.update(0,170);
  assert.equal(results.length,1);assert.equal(results[0].level,2);assert.equal(results[0].reward,20);
  scene.update(0,170);assert.equal(results.length,1);
});

test('level two patrols move along routes, stop at occupied cells and respect slow time/pause',()=>{
  const {scene}=battleGame();
  scene.apple={x:26,y:14};
  scene.battle.update(650,()=>false,()=>false);
  assert.deepEqual(scene.battle.liveCells()[0],{x:6,y:3});
  scene.battle.update(650,cell=>cell.x===7&&cell.y===3,()=>false);
  assert.deepEqual(scene.battle.liveCells()[0],{x:6,y:3});
  scene.activateSlow();const elapsed=scene.battle.state.patrols[0].elapsed;
  scene.update(0,100);assert.equal(scene.battle.state.patrols[0].elapsed,elapsed+40);
  scene.pauseRun();const frozen=structuredClone(scene.battle.state);scene.update(0,1000);
  assert.deepEqual(scene.battle.state,frozen);
});

test('moving beetle hits an uncharged head; defeat ends entire level instead of checkpoint retry',()=>{
  const {scene,results}=battleGame();
  scene.snake=[{x:6,y:3},{x:6,y:2},{x:6,y:1}];scene.direction={x:0,y:1};
  scene.previousSnake=structuredClone(scene.snake);scene.apple={x:26,y:14};
  scene.battle.state.patrols[0].elapsed=640;
  scene.update(0,20);assert.equal(scene.status,'dying');
  for(let i=0;i<9;i++)scene.update(0,170);
  assert.equal(scene.status,'lost');assert.equal(results[0].won,false);assert.equal(results[0].reward,0);
  scene.restartRun();scene.create();assert.equal(scene.status,'ready');
  assert.equal(scene.battle.defeated,0);assert.equal(scene.snake.length,3);assert.equal(scene.charge,0);
});

test('charged snake can intercept a moving beetle and cannot kill the next without recharge',()=>{
  const {scene}=battleGame();
  scene.snake=[{x:6,y:3},{x:6,y:2},{x:6,y:1}];scene.direction={x:0,y:1};
  scene.previousSnake=structuredClone(scene.snake);scene.apple={x:26,y:14};scene.charge=10;
  scene.battle.state.patrols[0].elapsed=640;scene.update(0,20);
  assert.equal(scene.status,'playing');assert.equal(scene.battle.defeated,1);assert.equal(scene.charge,0);
  scene.hitBattleMob(1);assert.equal(scene.status,'dying');assert.equal(scene.battle.defeated,1);
});

test('level two traps wait for interval and safe approach; battle save validation rejects damage',()=>{
  const {scene}=battleGame();scene.apple={x:11,y:8};
  scene.step();assert.equal(scene.trapState,null); // cooldown has not elapsed
  scene.battle.state.trapCooldown=0;scene.apple={x:13,y:8};scene.step();
  assert.ok(scene.trapState);assert.equal(scene.battle.state.trapCooldown,16000);
  const saved=loadRun();assert.equal(saved.level,2);assert.equal(saved.trap.kind,0);
  for(const battle of [{...saved.battle,patrols:[]},{...saved.battle,trapCooldown:-1},
    {...saved.battle,patrols:saved.battle.patrols.map(p=>({...p,index:999}))}]) {
    saveRun({...saved,battle});assert.equal(loadRun(),null);
  }
  saveRun(saved);const restored=game().scene;restored.resumeRun();
  assert.deepEqual(restored.trapState,saved.trap);
  restored.step();assert.equal(restored.status,'playing');
  restored.step();assert.equal(restored.status,'dying');
});


test('each beetle follows its own closed route and faces every movement direction',async()=>{
  const {BATTLE}=await import(moduleUrl(resolve('src/settings/battle.ts')));
  const {scene}=battleGame();
  const occupied=new Set();
  BATTLE.routes.forEach(route=>route.forEach((cell,index)=>{
    const key=`${cell.x},${cell.y}`;assert.equal(occupied.has(key),false);occupied.add(key);
    const next=route[(index+1)%route.length];assert.equal(Math.abs(next.x-cell.x)+Math.abs(next.y-cell.y),1);
  }));
  const shapes=BATTLE.routes.map(route=>{
    const minX=Math.min(...route.map(c=>c.x)),minY=Math.min(...route.map(c=>c.y));
    return route.map(c=>`${c.x-minX},${c.y-minY}`).sort().join(';');
  });
  assert.equal(new Set(shapes).size,3); // shapes differ, not just their positions
  BATTLE.routes.flat().forEach(c=>assert.ok(c.x>=0&&c.x<28&&c.y>=0&&c.y<16));
  for(let step=0;step<Math.max(...BATTLE.routes.map(route=>route.length));step++) {
    const before=scene.battle.liveCells().map(cell=>({...cell}));
    scene.battle.update(650,()=>false,()=>false);scene.battle.draw(0,scene.layout);
    scene.battle.liveCells().forEach((cell,i)=>{
      const angle=Math.atan2(cell.y-before[i].y,cell.x-before[i].x)-Math.PI/2;
      assert.equal(scene.battle.mobs[i].sprite.setRotationArgs[0],angle);
    });
  }
});


test('trap is visible on activation and stays revealed after turning one cell away',()=>{
  const {scene}=battleGame();
  scene.battle.state.trapCooldown=0;scene.apple={x:12,y:8};
  scene.step(); // head 10,8: trap two cells away
  assert.ok(scene.trapState);assert.equal(scene.apple,null);
  scene.timeSinceStep=0;scene.drawPieces(0);
  assert.equal(scene.trap.image.setAlphaArgs[0],1);
  assert.ok(scene.trap.bait.setAlphaArgs[0]<=.25);
  scene.step(); // head 11,8: one cell away
  scene.onKeyDown({code:'ArrowDown',preventDefault(){}});scene.step();
  assert.equal(scene.status,'playing');assert.equal(scene.apple,null);
  assert.ok(scene.trapState.turned);
  scene.drawPieces();
  assert.equal(scene.trap.bait.setVisibleArgs[0],false);
  assert.equal(scene.trap.image.setVisibleArgs[0],true);
});


test('traps wait sixteen seconds and reveal on cardinal pass-by but not diagonals',()=>{
  const {scene}=battleGame();
  scene.apple={x:10,y:7}; // after moving right, head passes directly below the apple
  assert.equal(scene.battle.state.trapCooldown,16000);
  for(let i=0;i<15;i++) scene.battle.update(1000,()=>true,()=>false);
  scene.step();assert.equal(scene.trapState,null); // interval still not finished
  scene.battle.update(1000,()=>true,()=>false);
  scene.apple={x:11,y:7};scene.armTrap();assert.equal(scene.trapState,null); // diagonal to head 10,8
  scene.step();assert.ok(scene.trapState);assert.equal(scene.trapState.turned,true);
  assert.deepEqual(scene.trapState.cell,{x:11,y:7});assert.equal(scene.apple,null);
  assert.equal(scene.battle.state.trapCooldown,16000);
  scene.step();assert.equal(scene.status,'playing');assert.ok(scene.trapState);
});
