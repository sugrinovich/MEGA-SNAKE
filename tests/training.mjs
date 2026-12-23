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
  if (path.endsWith('/src/ui/metrika.ts')) code = code.replaceAll('import.meta.env', "{VITE_YANDEX_METRIKA_ID:'115069550',PROD:true,DEV:false}");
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
const analyticsCalls = [];
globalThis.window = {ym: (...args) => analyticsCalls.push(args)};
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

test('analytics keeps one run id from start through result and changes it on restart',()=>{
  storage.clear(); analyticsCalls.length=0;
  const {scene}=game();
  scene.startClassic(); scene.create(); scene.startCheckpoint();
  scene.snake=[{x:27,y:8},{x:26,y:8},{x:25,y:8}];
  scene.direction={x:1,y:0}; scene.step();
  for(let i=0;i<8;i++)scene.update(0,210);
  const goals=analyticsCalls.filter(call=>call[1]==='reachGoal');
  assert.deepEqual(goals.map(call=>call[2]),['game_start','classic_started','game_over']);
  assert.ok(goals.every(call=>call[3].run_id===goals[0][3].run_id));
  assert.equal(goals[2][3].outcome,'defeat');
  scene.restartRun(); scene.create(); scene.startCheckpoint();
  const starts=analyticsCalls.filter(call=>call[2]==='game_start');
  assert.equal(starts.length,2);
  assert.notEqual(starts[0][3].run_id,starts[1][3].run_id);
});

test('only starting a different classic configuration counts as a settings change',()=>{
  analyticsCalls.length=0;
  const {scene}=game();
  scene.startClassic();scene.create();scene.startCheckpoint();
  scene.startClassic({...scene.getClassicOptions(),reverse:true});scene.create();
  const events=name=>analyticsCalls.filter(call=>call[2]===name);
  assert.equal(events('classic_settings_changed').length,0);
  scene.startCheckpoint();
  scene.restartRun();scene.create();scene.startCheckpoint();
  assert.equal(events('classic_started').length,3);
  assert.equal(events('classic_settings_changed').length,1);
  assert.equal(events('classic_settings_changed')[0][3].reverse,true);
});

test('a throwing analytics client cannot interrupt startup or navigation',async()=>{
  const {initMetrika,trackScreen,trackEvent}=await import(moduleUrl(resolve('src/ui/metrika.ts')));
  const originalWindow=globalThis.window;
  const warn=console.warn;
  const errors=[];
  try {
    globalThis.window={location:{origin:'https://example.org',pathname:'/'},ym(){throw new Error('blocked');}};
    console.warn=(_,error)=>errors.push(error.message);
    initMetrika();
    trackScreen('main');
    trackEvent('game_start');
    assert.deepEqual(errors,['blocked','blocked','blocked']);
  } finally {
    globalThis.window=originalWindow;
    console.warn=warn;
  }
});

test('first direction steers on restart and navigation keys do not launch a run',()=>{
  storage.clear();
  const {scene}=game();
  scene.startClassic();scene.create();
  for(const code of ['KeyP','Escape','Tab']){
    scene.onKeyDown({code,preventDefault(){}});
    assert.equal(scene.status,'ready');
  }
  const {x,y}=scene.snake[0];
  scene.onKeyDown({code:'ArrowUp',preventDefault(){}});
  scene.step();
  assert.deepEqual(scene.snake[0],{x,y:y-1});
});

test('classic mode grows past campaign limit without hazards or campaign rewards',()=>{
  storage.clear();
  const {scene,results}=game();
  const campaignSave=loadRun();
  scene.startClassic();scene.create();
  assert.equal(scene.getMode(),'classic');assert.equal(scene.status,'ready');
  assert.equal(scene.trapCells.length,0);assert.equal(scene.battle,null);
  assert.deepEqual(loadRun(),campaignSave);
  scene.startCheckpoint();
  assert.equal(scene.classicApples.length,10);
  assert.equal(new Set(scene.classicApples.map(c=>`${c.x},${c.y}`)).size,10);
  scene.drawPieces();
  assert.equal([scene.appleSprite,...scene.classicAppleSprites].filter(sprite=>sprite.setVisibleArgs[0]).length,10);
  scene.snake=Array.from({length:18},(_,index)=>({x:18-index,y:8}));
  scene.previousSnake=structuredClone(scene.snake);
  scene.direction={x:1,y:0};scene.classicApples=[{x:19,y:8}];scene.step();
  assert.equal(scene.snake.length,19);assert.equal(scene.applesCollected,1);
  assert.equal(scene.classicApples.length,10);
  assert.ok(scene.classicApples.every(apple=>!scene.snake.some(segment=>segment.x===apple.x&&segment.y===apple.y)));
  assert.deepEqual(loadRun(),campaignSave);
  scene.snake=[{x:27,y:8},{x:26,y:8},{x:25,y:8}];scene.direction={x:1,y:0};scene.step();
  for(let i=0;i<8;i++)scene.update(0,210);
  assert.equal(results.length,1);assert.equal(results[0].mode,'classic');assert.equal(results[0].reward,0);
  scene.restartRun();scene.create();assert.equal(scene.snake.length,3);assert.equal(scene.applesCollected,0);
});

test('classic options add moving beetles, traps and selected abilities',()=>{
  storage.clear();
  const {scene}=game();
  scene.startClassic({beetles:2,traps:3,charge:true,slow:true});scene.create();
  assert.equal(scene.battle.state.patrols.length,2);
  assert.equal(scene.trapCells.length,3);
  scene.startCheckpoint();scene.activateSlow();assert.equal(scene.slow.remaining,10000);
  assert.equal(scene.classicApples.length,10);
  assert.ok(scene.classicApples.every(apple=>!scene.trapCells.some(trap=>Math.abs(apple.x-trap.x)+Math.abs(apple.y-trap.y)<=1)));
  assert.ok(scene.classicApples.every(apple=>!scene.classicLayout.routes.some(route=>route.some(cell=>cell.x===apple.x&&cell.y===apple.y))));
  scene.snake=[{x:9,y:8},{x:8,y:8},{x:7,y:8}];scene.direction={x:1,y:0};
  scene.classicApples=[{x:10,y:8}];scene.charge=9;scene.step();
  assert.equal(scene.charge,10);
  const beetle=scene.classicLayout.routes[0][0];
  scene.snake=[{x:beetle.x-1,y:beetle.y},{x:beetle.x-2,y:beetle.y}];scene.direction={x:1,y:0};
  scene.step();
  assert.equal(scene.battle.state.patrols[0].dead,true);assert.equal(scene.charge,0);
  scene.restartRun();scene.create();
  assert.equal(scene.battle.state.patrols.length,2);assert.equal(scene.trapCells.length,3);
});

test('classic traps attack and unchecked abilities stay unavailable',()=>{
  storage.clear();
  const {scene}=game();
  scene.startClassic({beetles:0,traps:1,charge:false,slow:false});scene.create();
  scene.startCheckpoint();scene.activateSlow();assert.equal(scene.slow.remaining,0);
  const trap=scene.trapCells[0];
  const fromLeft=trap.x>=3;
  const headX=trap.x+(fromLeft?-2:2);
  scene.snake=[{x:headX,y:trap.y},{x:headX+(fromLeft?-1:1),y:trap.y}];
  scene.direction={x:fromLeft?1:-1,y:0};
  scene.trapTime=5000;scene.step();
  assert.equal(scene.status,'dying');
});

test('classic layouts vary and leave a connected one-cell passage between hazards',async()=>{
  const {generateClassicLayout}=await import(moduleUrl(resolve('src/game/classicLayout.ts')));
  const snake=[{x:9,y:8},{x:8,y:8},{x:7,y:8}];
  const layouts=[];
  for(let seed=1;seed<=100;seed++) {
    let state=seed;
    const random=()=>((state=(state*1664525+1013904223)>>>0)/4294967296);
    const layout=generateClassicLayout({beetles:4,traps:9,charge:true,slow:true},snake,random);
    assert.equal(layout.routes.length,4);assert.equal(layout.traps.length,9);
    const zones=[...layout.routes,...layout.traps.map(c=>[c,{x:c.x+1,y:c.y},{x:c.x-1,y:c.y},{x:c.x,y:c.y+1},{x:c.x,y:c.y-1}])];
    for(let i=0;i<zones.length;i++)for(let j=i+1;j<zones.length;j++)for(const a of zones[i])for(const b of zones[j])
      assert.ok(Math.abs(a.x-b.x)+Math.abs(a.y-b.y)>=2);
    const blocked=new Set(zones.flat().map(c=>`${c.x},${c.y}`));
    const visited=new Set(['9,8']),queue=[{x:9,y:8}];
    for(let i=0;i<queue.length;i++)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const x=queue[i].x+dx,y=queue[i].y+dy,key=`${x},${y}`;
      if(x>=0&&x<28&&y>=0&&y<16&&!blocked.has(key)&&!visited.has(key)){visited.add(key);queue.push({x,y});}
    }
    assert.equal(visited.size+blocked.size,28*16);
    layouts.push(JSON.stringify(layout));
  }
  assert.ok(new Set(layouts).size>1);
});

test('classic options persist and invalid stored values fall back to defaults',async()=>{
  storage.clear();
  const {loadClassicOptions,saveClassicOptions}=await import(moduleUrl(resolve('src/game/classicOptions.ts')));
  const options={beetles:3,traps:6,charge:true,slow:false,meteors:true,reverse:true};
  saveClassicOptions(options);assert.deepEqual(loadClassicOptions(),options);
  storage.set('mega-snake-classic-options-v1',JSON.stringify({...options,beetles:99,traps:-1,meteors:1,reverse:undefined}));
  assert.deepEqual(loadClassicOptions(),{beetles:0,traps:0,charge:true,slow:false,meteors:false,reverse:false});
});

test('classic trap stays off while the tail occupies its zone',async()=>{
  const {classicTrapPhases}=await import(moduleUrl(resolve('src/game/classicTrapPhases.ts')));
  const trap={x:5,y:5},direction={x:1,y:0};
  assert.equal(classicTrapPhases(5000,[trap],[{x:2,y:2},{x:4,y:5}],direction)[0],'safe');
  assert.equal(classicTrapPhases(5000,[trap],[{x:2,y:2},{x:2,y:3}],direction)[0],'active');
});

test('classic trap cannot remove the only safe next step at any snake length',async()=>{
  const {classicTrapPhases}=await import(moduleUrl(resolve('src/game/classicTrapPhases.ts')));
  const snake=[{x:5,y:5},{x:4,y:5},{x:5,y:4},{x:5,y:6},{x:4,y:6}];
  const trap={x:7,y:5},direction={x:1,y:0};
  assert.equal(classicTrapPhases(5000,[trap],snake,direction)[0],'safe');
  assert.equal(classicTrapPhases(5000,[trap],[snake[0],snake[1],snake[2],snake[4]],direction)[0],'active');
  storage.clear();
  const {scene}=game();scene.startClassic({beetles:0,traps:1,charge:false,slow:false});scene.create();
  scene.classicLayout.traps=[trap];scene.snake=snake;scene.direction=direction;scene.trapTime=5000;scene.classicPhaseDirty=true;
  assert.equal(scene.trapPhaseAt(0),'safe');
});

test('classic trap stays off when it would cut off a distant part of the field',async()=>{
  const {classicTrapPhases}=await import(moduleUrl(resolve('src/game/classicTrapPhases.ts')));
  const snake=[{x:2,y:5},
    ...[0,1,2,3,7,8,9,10,11,12,13,14,15].map(y=>({x:5,y})),
    {x:1,y:1}];
  const trap={x:5,y:5};
  assert.equal(classicTrapPhases(5000,[trap],snake,{x:1,y:0})[0],'safe');
  assert.equal(classicTrapPhases(5000,[trap],[{x:2,y:5},{x:1,y:5}],{x:1,y:0})[0],'active');
});

test('campaign attempt can resume after playing classic mode',()=>{
  storage.clear();
  const {scene}=game();
  scene.startLevel(2);scene.create();
  const saved=loadRun();assert.equal(saved.level,2);
  scene.startClassic();scene.create();assert.equal(scene.getMode(),'classic');
  assert.equal(scene.canContinue(),true);
  assert.equal(scene.resumeCampaign(2),true);scene.create();
  assert.equal(scene.getMode(),'campaign');assert.equal(scene.getLevel(),2);
  assert.equal(scene.status,'ready');assert.equal(scene.battle !== null,true);
});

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

test('legacy saves migrate and invalid trap clocks are rejected',()=>{
  storage.clear();
  const old={snake:[{x:21,y:8},{x:20,y:8},{x:19,y:8}],direction:{x:1,y:0},apple:{x:10,y:7},score:0,started:true};
  saveRun(old);const {scene}=game();assert.equal(scene.stage,1);assert.equal(loadRun().stage,1);
  for(const bad of [{...old,mob:old.apple},{...old,mob:old.snake[0]},{...old,mob:{x:99,y:8}}, {...old,apple:null}]) {
    saveRun(bad);assert.equal(loadRun(),null);
  }
  saveRun(null);storage.set('mega-snake-training-checkpoint-v1','3');
  const third=game().scene;third.dismissTutorial();third.step();third.step();
  const snapshot=loadRun();assert.equal(snapshot.apple,null);
  for(const trapTime of [-1,Infinity,'100']) {
    saveRun({...snapshot,trapTime});assert.equal(loadRun(),null);
  }
});

test('victory opens result with 3 staggered stars; map requires click; reward is not duplicated',async()=>{
  storage.clear();
  class Element {
    children=[];handlers={};style={setProperty(name,value){this[name]=value;}};dataset={};clientWidth=1000;scrollLeft=0;
    classes=new Set();
    classList={toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)};
    addEventListener(name,handler){this.handlers[name]=handler;}
    showModal(){}
    close(){}
    setPointerCapture(id){this.pointer=id;}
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
  globalThis.document=Object.assign(new Element(),{getElementById:id=>elements.get(id),createElement:()=>new Element(),activeElement:null,hidden:false});
  const keyHandlers=[];
  analyticsCalls.length=0;
  globalThis.window={ym:(...args)=>analyticsCalls.push(args),location:{origin:"https://example.org",pathname:"/"},addEventListener(name,fn,capture){if(name==='keydown')keyHandlers.push({fn,capture});},matchMedia:()=>({matches:false})};
  const {createMenu}=await import(moduleUrl(resolve('src/ui/menu.ts')));
  const {loadProfile}=await import(moduleUrl(resolve('src/game/profile.ts')));
  const {scene}=game();
  const menu=createMenu(scene);
  assert.equal(elements.get('quick-training').hidden,false);
  assert.match(elements.get('main-caption').textContent,/5 ЯБЛОК/);
  elements.get('quick-training').click();
  assert.equal(elements.get('main-caption').textContent,'АРКАДНАЯ ИГРА');
  assert.equal(elements.get('quick-training').hidden,true);
  scene.create();
  assert.equal(scene.stage,1);
  assert.equal(scene.status,'intro');
  menu.setTraining(1,0);
  assert.equal(elements.get('training-goal').textContent,'Яблоки 0 / 5');
  menu.setTraining(1,4);
  menu.setCharge(0);
  assert.equal(elements.get('training-goal').textContent,'Яблоки 4 / 5');
  menu.setTraining(2,0);
  assert.equal(elements.get('training-goal').textContent,'Победи жука');
  assert.equal(elements.get('inventory-apples').textContent,'0');
  elements.get('new-game').click();
  elements.get('classic-game').click();
  assert.equal(elements.get('classic-menu').hidden,false);
  elements.get('classic-beetles').value='2';
  elements.get('classic-beetles').handlers.input();
  assert.equal(elements.get('classic-beetles-value').textContent,'2');
  elements.get('classic-back').click();
  assert.equal(elements.get('lobby-menu').hidden,false);
  elements.get('play-game').click();
  elements.get('map-viewport').children[0].children[0].click();
  elements.get('pause-button').click();
  assert.equal(elements.get('pause-menu').hidden,false);
  elements.get('pause-exit').click();
  assert.equal(elements.get('lobby-menu').hidden,false);
  assert.equal(elements.get('main-menu').hidden,true);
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
  scene.create();
  menu.setTutorial(2);
  assert.match(elements.get('tutorial-step').textContent,/5 \/ 5/);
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
  const field=elements.get('game');
  const pointer={pointerId:3,button:0,isPrimary:true,clientX:50,clientY:50};
  field.handlers.pointerdown(pointer);
  assert.equal(field.pointer,3);
  field.handlers.pointermove({...pointer,clientY:45});
  field.handlers.pointercancel(pointer);
  field.handlers.pointerup({...pointer,clientY:10});
  assert.equal(scene.turnQueue.length,0);
  field.handlers.pointerdown(pointer);
  field.handlers.pointermove({...pointer,clientY:10});
  field.handlers.pointerup({...pointer,clientX:10});
  assert.deepEqual(scene.turnQueue,[{x:0,y:-1}]);
  field.handlers.pointerdown(pointer);
  field.handlers.pointerup({...pointer,clientX:10});
  assert.deepEqual(scene.turnQueue.at(-1),{x:-1,y:0});
  document.hidden=true;
  document.handlers.visibilitychange();
  document.hidden=false;
  document.handlers.visibilitychange();
  assert.equal(elements.get('pause-menu').hidden,false);
  elements.get('pause-resume').click();
  assert.equal(elements.get('pause-menu').hidden,true);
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
  assert.equal(loadProfile().apples,15);
  assert.equal(elements.get('inventory-apples').textContent,'15');
  assert.equal(loadProfile().stars,3);
  elements.get('result-main').click();
  assert.equal(elements.get('map-menu').hidden,false);
  assert.equal(secondLevel.disabled,false);
  assert.equal(elements.get('result-menu').hidden,true);
  elements.get('result-restart').click();
  menu.showResult({won:false,reason:'Стена',apples:2});
  assert.equal(stars.hidden,true);
  assert.equal(stars.children.length,0);
  assert.equal(loadProfile().apples,15);
  elements.get('result-restart').click();
  menu.showResult({won:true,reason:'Три жука',apples:37,level:2,reward:15});
  menu.showResult({won:true,reason:'Три жука',apples:37,level:2,reward:15});
  assert.equal(loadProfile().apples,30);
  assert.deepEqual(loadProfile().levelStars,[3,3,0,0,0]);
  elements.get('result-main').click();
  const thirdLevel=elements.get('map-viewport').children[0].children[2];
  assert.equal(thirdLevel.disabled,false);
  elements.get('result-restart').click();
  menu.showResult({won:true,reason:'Ловушки',apples:50,level:3,reward:15});
  menu.showResult({won:true,reason:'Ловушки',apples:50,level:3,reward:15});
  assert.equal(loadProfile().apples,45);assert.deepEqual(loadProfile().levelStars,[3,3,3,0,0]);
  assert.equal(elements.get('inventory-apples').textContent,'45');
  elements.get('result-main').click();
  const levels = elements.get('map-viewport').children[0].children;
  assert.equal(levels[3].disabled,false);
  assert.equal(levels[4].disabled,true);
  elements.get('result-restart').click();
  menu.showResult({won:true,reason:'Метеориты',apples:20,level:4,reward:15});
  assert.deepEqual(loadProfile().levelStars,[3,3,3,3,0]);
  elements.get('result-main').click();
  assert.equal(levels[4].disabled,false);
  assert.equal(loadProfile().apples,60);
  elements.get('result-restart').click();
  menu.showResult({won:true,reason:'Реверс',apples:20,level:5,reward:15});
  assert.deepEqual(loadProfile().levelStars,[3,3,3,3,3]);
  assert.equal(loadProfile().apples,75);
  elements.get('result-restart').click();
  menu.showResult({won:true,reason:'Реверс',apples:20,level:5});
  const completions=analyticsCalls.filter(call=>call[2]==='campaign_completed');
  assert.equal(completions.length,1);
  assert.equal(completions[0][3].level,5);
  elements.get('open-snake-skins').click();
  elements.get('skin-grid').children[1].click();
  elements.get('skin-action').click();
  elements.get('skin-action').click();
  const purchases=analyticsCalls.filter(call=>call[2]==='skin_purchased');
  assert.equal(purchases.length,1);
  assert.equal(purchases[0][3].skin_id,'forest');
  assert.equal(purchases[0][3].price_apples,10);
});

test('time slow lasts ten seconds and recharges thirty seconds after activation', async()=>{
  const {TimeSlow}=await import(moduleUrl(resolve('src/game/TimeSlow.ts')));
  const ability=new TimeSlow();
  assert.equal(ability.activate(),true);
  assert.equal(ability.activate(),false);
  assert.equal(ability.advance(9000),3600);
  assert.deepEqual(ability.snapshot(),{remaining:1000,cooldown:21000});
  assert.equal(ability.advance(2000),1400); // one second slowed, one normal
  assert.deepEqual(ability.snapshot(),{remaining:0,cooldown:19000});
  assert.equal(ability.activate(),false);
  ability.advance(19000);assert.equal(ability.activate(),true);
});

test('Space slows scene movement, ignores repeat, freezes on pause and survives reload',()=>{
  storage.clear();storage.set('mega-snake-training-checkpoint-v1','4');
  const {scene}=game();scene.runAvailable=true;
  scene.activateSlow();assert.equal(scene.slow.remaining,0); // intro cannot spend ability
  scene.dismissTutorial();
  scene.onKeyDown({code:'Space',repeat:true,preventDefault(){}});
  assert.equal(scene.slow.remaining,0);
  scene.onKeyDown({code:'Space',repeat:false,preventDefault(){}});
  assert.equal(scene.slow.remaining,8000);
  const head=structuredClone(scene.snake[0]);
  scene.update(0,100);
  assert.equal(scene.timeSinceStep,40);
  assert.deepEqual(scene.snake[0],head);
  assert.equal(scene.slow.remaining,7900);
  scene.pauseRun();scene.update(0,1000);
  assert.equal(scene.slow.remaining,7900);
  assert.equal(loadRun().slow.remaining,7900);
  const restored=game().scene;restored.resumeRun();
  assert.equal(restored.slow.remaining,7900);
  restored.activateSlow();assert.equal(restored.slow.remaining,7900);
  const save=loadRun();
  saveRun({...save,slow:{remaining:10001,cooldown:30000}});assert.equal(loadRun(),null);
  saveRun({...save,slow:{remaining:4000,cooldown:0}});assert.equal(loadRun(),null);
  restored.restartRun(true);assert.equal(restored.slow.cooldown,0);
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

test('newly equipped art reaches the snake, apples, beetles and trap slots',()=>{
  storage.clear();
  const {scene}=game();
  scene.startClassic({beetles:1,traps:3});scene.create();
  scene.setSkins('sapphire','gold-apple','scarlet-beetle');
  scene.setTrapSkins(['trap-frost','trap-sunflower','trap-moonspore']);
  scene.drawPieces();
  assert.equal(scene.headSprite.setTextureArgs[0],'skin-sapphire');
  assert.equal(scene.appleSprite.setTextureArgs[0],'skin-gold-apple');
  assert.ok(scene.classicAppleSprites.every(sprite=>sprite.setTextureArgs[0]==='skin-gold-apple'));
  assert.equal(scene.battle.mobs[0].sprite.setTextureArgs[0],'skin-scarlet-beetle');
  assert.deepEqual(scene.courseTraps.map(trap=>trap.image.setTextureArgs[0]),
    ['skin-trap-frost','skin-trap-sunflower','skin-trap-moonspore']);
});

function battleGame() {
  storage.clear();
  const run=game();run.scene.startLevel(2);run.scene.create();run.scene.startCheckpoint();
  return run;
}

test('level two keeps all mechanics together, recharges after each kill, and rewards fifteen',()=>{
  const {scene,results}=battleGame();
  assert.equal(scene.getLevel(),2);assert.equal(scene.battle.liveCells().length,2);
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
  scene.battle.update(1600,()=>false,()=>false);
  scene.charge=10;scene.hitBattleMob(2);scene.charge=10;scene.hitBattleMob(3);
  assert.equal(scene.status,'celebrating'); // Four kills finish the level without extra apple collection.
  assert.equal(loadRun(),null);
  scene.pauseRun();scene.update(0,1000);assert.equal(scene.victoryTime,0);scene.resumeRun();
  for(let i=0;i<11;i++)scene.update(0,170);
  assert.equal(results.length,1);assert.equal(results[0].level,2);assert.equal(results[0].reward,15);
  scene.update(0,170);assert.equal(results.length,1);
});

test('level two patrols move along routes, stop at occupied cells and respect slow time/pause',()=>{
  const {scene}=battleGame();
  scene.apple={x:25,y:14};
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
  scene.previousSnake=structuredClone(scene.snake);scene.apple={x:25,y:14};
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
  scene.previousSnake=structuredClone(scene.snake);scene.apple={x:25,y:14};scene.charge=10;
  scene.battle.state.patrols[0].elapsed=640;scene.update(0,20);
  assert.equal(scene.status,'playing');assert.equal(scene.battle.defeated,1);assert.equal(scene.charge,0);
  scene.hitBattleMob(1);assert.equal(scene.status,'dying');assert.equal(scene.battle.defeated,1);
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
  assert.equal(new Set(shapes).size,4); // shapes differ, not just their positions
  BATTLE.routes.flat().forEach(c=>assert.ok(c.x>=0&&c.x<BATTLE.columns&&c.y>=0&&c.y<16));
  for(let step=0;step<Math.max(...BATTLE.routes.map(route=>route.length));step++) {
    const before=scene.battle.liveCells().map(cell=>({...cell}));
    scene.battle.update(650,()=>false,()=>false);scene.battle.draw(0,scene.layout);
    scene.battle.liveCells().forEach((cell,i)=>{
      const angle=Math.atan2(cell.y-before[i].y,cell.x-before[i].x)-Math.PI/2;
      assert.equal(scene.battle.mobs[i].sprite.setRotationArgs[0],angle);
    });
  }
});




const {trapPhase,inTrapRange}=await import(moduleUrl(resolve('src/game/trapCycle.ts')));
function gauntletGame() { storage.clear();const run=game();run.scene.startLevel(3);run.scene.create();run.scene.startCheckpoint();return run; }
const {TRAPS}=await import(moduleUrl(resolve('src/settings/traps.ts')));

test('stationary traps have safe, warning, attack phases and no simultaneous battle attacks',()=>{
  assert.equal(trapPhase(3999,0),'safe');assert.equal(trapPhase(4000,0),'warning');
  assert.equal(trapPhase(5000,0),'active');assert.equal(trapPhase(6500,0),'safe');
  for(let t=0;t<30000;t+=50) assert.ok(!(trapPhase(t,0)==='active' && trapPhase(t,1)==='active'));
  for(const cell of [{x:4,y:4},{x:5,y:4},{x:3,y:4},{x:4,y:3},{x:4,y:5}]) assert.ok(inTrapRange(cell,{x:4,y:4}));
  assert.equal(inTrapRange({x:5,y:5},{x:4,y:4}),false);
  assert.equal(inTrapRange({x:6,y:4},{x:4,y:4}),false);
});

test('training passage replaces bait and advances after three ordered safe crossings',()=>{
  storage.clear();storage.set('mega-snake-training-checkpoint-v1','3');
  const {scene,results}=game();scene.dismissTutorial();
  assert.equal(scene.courseTraps.length,3);assert.equal(scene.apple,null);
  for(let i=0;i<16;i++)scene.step();
  assert.equal(scene.dodges,3);assert.equal(scene.checkpoint,3);assert.equal(results.length,0);
  scene.direction={x:0,y:1};
  for(let i=0;i<34;i++) {
    if(scene.snake[0].y>=12)scene.direction={x:-1,y:0};
    scene.update(0,100);
  }
  assert.equal(scene.checkpoint,3);
  scene.pauseRun();scene.update(0,1000);assert.equal(scene.finishSurvivalTime,3400);
  const saved=loadRun();assert.equal(saved.dodges,3);assert.equal(saved.finishSurvivalTime,3400);
  scene.resumeRun();scene.update(0,100);assert.equal(scene.checkpoint,4);
  scene.create();assert.equal(scene.stage,4);assert.equal(scene.snake.length,13);
});

test('trap attack checks current head on phase transition as well as destination',()=>{
  for(const current of [false,true]) {
    const {scene}=gauntletGame();scene.trapTime= current ? 4999 : 5000;
    const x=current?5:4;
    scene.snake=[{x,y:4},{x:x-1,y:4},{x:x-2,y:4}];scene.previousSnake=structuredClone(scene.snake);
    scene.direction={x:1,y:0};scene.apple={x:1,y:1};
    if(current)scene.update(0,1);else scene.step();
    assert.equal(scene.status,'dying');assert.equal(scene.charge,0);
  }
});

test('warning zones allow crossing and diagonal cells remain safe during attack',()=>{
  for(const [time,y] of [[4500,4],[5500,5]]) {
    const {scene}=gauntletGame();scene.trapTime=time;
    scene.snake=[{x:4,y},{x:3,y},{x:2,y}];scene.previousSnake=structuredClone(scene.snake);
    scene.apple={x:1,y:1};scene.step();assert.equal(scene.status,'playing');
  }
});

test('trap clock freezes on pause and intro, slows with Space and survives reload',()=>{
  const {scene}=gauntletGame();scene.apple={x:1,y:1};scene.trapTime=2000;
  scene.activateSlow();scene.update(0,100);assert.equal(scene.trapTime,2040);
  scene.pauseRun();scene.update(0,100);assert.equal(scene.trapTime,2040);
  assert.equal(loadRun().trapTime,2040);
  const restored=game().scene;restored.resumeRun();assert.equal(restored.trapTime,2040);
  restored.update(0,100);assert.equal(restored.trapTime,2080);
  storage.clear();storage.set('mega-snake-training-checkpoint-v1','3');
  const intro=game().scene;intro.update(0,100);assert.equal(intro.trapTime,0);
});

test('battle apples stay apples and spawn outside all trap zones; routes avoid zones',async()=>{
  const {scene}=gauntletGame();const cells=structuredClone(scene.trapCells);
  for(let i=0;i<30;i++) {
    scene.spawnApple();assert.ok(scene.apple);assert.ok(!cells.some(t=>inTrapRange(scene.apple,t)));
  }
  scene.apple={x:10,y:8};scene.step();assert.equal(scene.applesCollected,1);
  assert.deepEqual(scene.trapCells,cells);
});

test('fourth lesson requires slow time and preserves the final survival delay',()=>{
  storage.clear();storage.set('mega-snake-training-checkpoint-v1','4');
  const {scene,results}=game();scene.runAvailable=true;scene.dismissTutorial();
  assert.deepEqual(scene.snake[0],{x:7,y:8});
  // Use the two extra steps before approaching the first checkpoint.
  for(const code of ['ArrowRight','ArrowRight','ArrowDown','ArrowRight']) {
    scene.onKeyDown({code,repeat:false,preventDefault(){}});
    for(let i=0;i<21;i++)scene.update(0,10);
  }
  assert.deepEqual(scene.snake[0],{x:10,y:9});
  scene.onKeyDown({code:'Space',repeat:false,preventDefault(){}});
  for(const [x,y] of [[11,9],[13,9],[13,8],[14,8],[14,7],[15,7],[16,7],[16,8],[17,8],[17,9],[19,9]]) {
    const head=scene.snake[0];
    const code=x>head.x?'ArrowRight':x<head.x?'ArrowLeft':y>head.y?'ArrowDown':'ArrowUp';
    scene.onKeyDown({code,repeat:false,preventDefault(){}});
    let frames=0;
    while(scene.snake[0].x!==x || scene.snake[0].y!==y) {
      scene.update(0,10);assert.equal(scene.status,'playing');assert.ok(++frames<300);
    }
  }
  assert.equal(scene.slowPassed,5);assert.ok(scene.slow.remaining>0);
  assert.equal(results.length,0);assert.ok(scene.slow.remaining>0);
  const elapsed=scene.finishSurvivalTime;
  scene.pauseRun();scene.update(0,1000);assert.equal(scene.finishSurvivalTime,elapsed);
  const restored=game();restored.scene.resumeRun();
  assert.equal(restored.scene.slowPassed,5);assert.equal(restored.scene.finishSurvivalTime,elapsed);
  restored.scene.direction={x:0,y:1};
  while(restored.scene.finishSurvivalTime < 3400) {
    if(restored.scene.snake[0].y>=12)restored.scene.direction={x:-1,y:0};
    restored.scene.update(0,100);
    assert.equal(restored.scene.status,'playing');
  }
  assert.equal(restored.results.length,0);restored.scene.update(0,100);
  assert.equal(restored.results[0]?.won,true);
});


test('old hazard saves restart their checkpoint; old battle bait retains level and charge',()=>{
  storage.clear();storage.set('mega-snake-training-checkpoint-v1','4');
  const fourth=game().scene;fourth.dismissTutorial();fourth.persistRun();
  const old=loadRun();delete old.trapTime;old.slowPassed=2;saveRun(old);
  const restored=game().scene;restored.resumeRun();
  assert.equal(restored.stage,4);assert.equal(restored.status,'intro');assert.equal(restored.slowPassed,0);
  const {scene}=battleGame();scene.charge=3;scene.persistRun();
  const battle=loadRun();delete battle.trapTime;battle.apple=null;battle.trap={cell:{x:12,y:4}};saveRun(battle);
  const migrated=game().scene;migrated.resumeRun();
  assert.equal(migrated.level,2);assert.equal(migrated.charge,3);
  assert.ok(migrated.apple);assert.ok(!migrated.trapCells.some(t=>inTrapRange(migrated.apple,t)));
});

test('trap death resets tutorial checkpoint and cycle without repeating the lesson',()=>{
  storage.clear();storage.set('mega-snake-training-checkpoint-v1','3');
  const {scene,results}=game();scene.dismissTutorial();scene.trapTime=5000;
  scene.snake=Array.from({length:13},(_,i)=>({x:13-i,y:8}));scene.direction={x:1,y:0};
  scene.step();assert.equal(scene.status,'dying');
  for(let i=0;i<14;i++)scene.update(0,100);
  scene.create();assert.equal(scene.stage,3);assert.equal(scene.status,'ready');assert.equal(scene.trapTime,0);
  assert.equal(scene.dodges,0);assert.equal(results.length,0);
});


test('lesson checkpoints are outside every attack zone; slow traps retain their positions',async()=>{
  const {TRAINING_SETTINGS}=await import(moduleUrl(resolve('src/settings/training.ts')));
  assert.deepEqual(TRAINING_SETTINGS.slowTraps,[{x:12,y:7},{x:15,y:9},{x:18,y:7}]);
  for(const [points,traps] of [[TRAPS.trainingPassage,TRAPS.trainingCells],[TRAINING_SETTINGS.slowPassage,TRAINING_SETTINGS.slowTraps]]) {
    for(const point of points) assert.ok(traps.every(trap=>!inTrapRange(point,trap)));
  }
  assert.deepEqual(TRAINING_SETTINGS.slowPassage,[{x:11,y:9},{x:13,y:8},{x:15,y:7},{x:17,y:8},{x:19,y:9}]);
});


test('active five-second slow saves migrate without losing the attempt',()=>{
  const {scene}=battleGame();scene.persistRun();
  const saved=loadRun();saveRun({...saved,slow:{remaining:4000,cooldown:29000}});
  const migrated=loadRun();assert.equal(migrated.level,2);
  assert.deepEqual(migrated.slow,{remaining:9000,cooldown:29000});
});


test('fourth-stage traps are always active; third stage starts safe and warns before attacking',()=>{
  for(const stage of [3,4]) {
    storage.clear();storage.set('mega-snake-training-checkpoint-v1',String(stage));
    const {scene}=game();
    for(const [time,phase] of [[0,'safe'],[4000,'warning'],[5000,'active'],[6500,'safe']]) {
      scene.trapTime=time;
      assert.equal(scene.trapPhaseAt(0),stage===4?'active':phase);
      assert.equal(scene.trapDanger(scene.trapCells[0]),stage===4 || phase==='active');
    }
    scene.dismissTutorial();scene.activateSlow();scene.trapTime=0;
    if(stage===4) assert.equal(scene.trapDanger(scene.trapCells[0]),true);
  }
});


test('second wave emerges only after two kills, waits for free holes, freezes and resumes from save',async()=>{
  const {BATTLE}=await import(moduleUrl(resolve('src/settings/battle.ts')));
  const {scene}=battleGame();scene.apple={x:1,y:1};
  assert.equal(scene.battle.at(BATTLE.routes[2][0]),-1);
  scene.charge=10;scene.hitBattleMob(0);
  scene.battle.update(100,()=>false,()=>false);
  assert.equal(scene.battle.state.patrols[2].emergence,-1);
  scene.charge=10;scene.hitBattleMob(1);
  scene.battle.update(100,()=>false,()=>false,()=>true);
  assert.equal(scene.battle.state.patrols[2].emergence,-1);
  scene.battle.update(400,()=>false,()=>false);
  assert.equal(scene.battle.state.patrols[2].emergence,400);
  assert.equal(scene.battle.at(BATTLE.routes[2][0]),-1);
  scene.battle.draw(0,scene.layout);
  assert.ok(scene.battle.mobs[2].sprite.setAlphaArgs[0]>0 && scene.battle.mobs[2].sprite.setAlphaArgs[0]<1);
  assert.ok(scene.battle.holes.fillEllipseArgs);
  scene.pauseRun();scene.update(0,100);assert.equal(scene.battle.state.patrols[2].emergence,400);
  const restored=game().scene;restored.resumeRun();assert.equal(restored.battle.state.patrols[2].emergence,400);
  restored.battle.update(1200,()=>false,()=>false,()=>true);
  assert.equal(restored.battle.state.patrols[2].emergence,400);
  restored.battle.update(1200,()=>false,()=>false);
  assert.equal(restored.battle.isActive(2),true);assert.equal(restored.battle.isActive(3),true);
  const previous=restored.battle.liveCells().map(c=>({...c}));
  restored.battle.update(650,()=>false,()=>false);restored.battle.draw(0,restored.layout);
  restored.battle.liveCells().forEach((cell,i)=>{
    assert.notDeepEqual(cell,previous[i]);
    assert.equal(restored.battle.mobs[i+2].sprite.setRotationArgs[0],Math.atan2(cell.y-previous[i].y,cell.x-previous[i].x)-Math.PI/2);
  });
});

test('apple count alone never wins the combat level; the fourth kill does',()=>{
  const {scene}=battleGame();scene.applesCollected=40;scene.checkBattleVictory();assert.equal(scene.status,'playing');
  scene.charge=10;scene.hitBattleMob(0);scene.charge=10;scene.hitBattleMob(1);
  scene.battle.update(1600,()=>false,()=>false);
  scene.charge=10;scene.hitBattleMob(2);assert.equal(scene.status,'playing');
  scene.charge=10;scene.hitBattleMob(3);assert.equal(scene.status,'celebrating');assert.equal(loadRun(),null);
});

test('narrow battle arena bounds agree with layout and old three-beetle attempts restart level two',()=>{
  const {scene}=battleGame();assert.equal(scene.columns,26);
  assert.equal(scene.isInsideBoard({x:25,y:8}),true);assert.equal(scene.isInsideBoard({x:26,y:8}),false);
  const saved=loadRun();saved.battle.patrols=saved.battle.patrols.slice(0,3);saveRun(saved);
  const migrated=loadRun();assert.equal(migrated.level,2);assert.equal(migrated.started,false);
  assert.equal(migrated.battle.patrols.length,4);assert.equal(migrated.battle.patrols[2].emergence,-1);
  const restored=game().scene;restored.resumeRun();assert.equal(restored.getLevel(),2);
  restored.startCheckpoint();restored.snake=[{x:25,y:8},{x:24,y:8},{x:23,y:8}];restored.direction={x:1,y:0};
  restored.step();assert.equal(restored.status,'dying');
});


test('battle width shrinks on both wide and narrow viewports, without changing cell scale',()=>{
  for(const width of [900,1440,2400]) {
    storage.clear();const training=game().scene;training.scale.width=width;training.updateLayout();
    const battle=battleGame().scene;battle.scale.width=width;battle.updateLayout();
    assert.equal(battle.layout.cellSize,training.layout.cellSize);
    assert.ok(battle.columns*battle.layout.cellSize < training.columns*training.layout.cellSize);
  }
});

test('saved wave state rejects prematurely active enemies and invalid emergence times',()=>{
  const {scene}=battleGame();scene.persistRun();const snapshot=loadRun();
  for(const emergence of [-2,1601,NaN,1600]) {
    const bad=structuredClone(snapshot);bad.battle.patrols[2].emergence=emergence;
    saveRun(bad);assert.equal(loadRun(),null);
  }
});


test('level two has no traps; level three has twelve traps and saved progress',async()=>{
  const battle=battleGame().scene;assert.equal(battle.courseTraps.length,0);assert.deepEqual(battle.trapCells,[]);
  battle.trapTime=5000;assert.equal(battle.trapDanger({x:12,y:4}),false);
  const {scene}=gauntletGame();assert.equal(scene.battle,null);assert.equal(scene.courseTraps.length,12);
  assert.equal(scene.mob.sprite.setVisibleArgs[0],false);
  const cells=scene.trapCells;
  assert.deepEqual(cells.slice(9),[{x:3,y:11},{x:15,y:7},{x:23,y:14}]);
  scene.trapTime=5000;assert.equal(cells.filter((_,index)=>scene.trapPhaseAt(index)==='active').length,6);
  scene.trapTime=8250;assert.equal(cells.filter((_,index)=>scene.trapPhaseAt(index)==='active').length,6);
  scene.apple={x:10,y:8};scene.step();assert.equal(scene.applesCollected,1);assert.equal(scene.charge,0);
  scene.activateSlow();scene.update(0,100);scene.pauseRun();
  const saved=loadRun();assert.equal(saved.level,3);assert.equal(saved.score,1);
  const restored=game().scene;restored.resumeRun();assert.equal(restored.getLevel(),3);assert.equal(restored.applesCollected,1);
  assert.equal(restored.slow.remaining,9900);assert.equal(restored.courseTraps.length,12);
});

test('third level wins only on twenty-five apples and awards fifteen once after its result delay',()=>{
  const {scene,results}=gauntletGame();
  const route=[];for(let x=0;x<25;x++)route.push({x,y:0});for(let x=24;x>=0;x--)route.push({x,y:1});
  route.push({x:0,y:2},{x:1,y:2});
  scene.snake=route.reverse().slice(0,18);scene.previousSnake=structuredClone(scene.snake);
  scene.direction={x:1,y:0};scene.applesCollected=24;scene.apple={x:2,y:2};
  scene.persistRun();assert.equal(loadRun().score,24);assert.equal(scene.status,'playing');
  scene.step();assert.equal(scene.status,'celebrating');assert.equal(results.length,0);assert.equal(loadRun(),null);
  for(let i=0;i<18;i++)scene.update(0,100);
  assert.equal(results.length,1);assert.equal(results[0].level,3);assert.equal(results[0].reward,15);
  scene.update(0,100);assert.equal(results.length,1);
});

test('third-level death ends the attempt and restart resets apples and trap cycle',()=>{
  const {scene,results}=gauntletGame();scene.trapTime=5000;
  scene.snake=[{x:4,y:4},{x:3,y:4},{x:2,y:4}];scene.direction={x:1,y:0};
  scene.step();assert.equal(scene.status,'dying');
  for(let i=0;i<14;i++)scene.update(0,100);
  assert.equal(scene.status,'lost');assert.equal(results[0].reward,0);
  scene.restartRun();scene.create();assert.equal(scene.status,'ready');assert.equal(scene.getLevel(),3);
  assert.equal(scene.applesCollected,0);assert.equal(scene.trapTime,0);
});

test('third-level layout leaves a connected safe area outside all attack zones',()=>{
  const {scene}=gauntletGame();const safe=[];
  for(let y=0;y<16;y++)for(let x=0;x<26;x++)if(!scene.trapCells.some(c=>inTrapRange({x,y},c)))safe.push({x,y});
  const allowed=new Set(safe.map(c=>`${c.x},${c.y}`));const visited=new Set(['0,0']);const queue=[{x:0,y:0}];
  for(let i=0;i<queue.length;i++)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    const next={x:queue[i].x+dx,y:queue[i].y+dy},key=`${next.x},${next.y}`;
    if(allowed.has(key)&&!visited.has(key)){visited.add(key);queue.push(next);}
  }
  assert.equal(visited.size,allowed.size);
});


test('a full forty-apple battle run caps growth at eighteen and preserves score/charge through reload',()=>{
  const {scene}=battleGame();const loop=[];
  for(let x=0;x<26;x++)loop.push({x,y:0});for(let y=1;y<16;y++)loop.push({x:25,y});
  for(let x=24;x>=0;x--)loop.push({x,y:15});for(let y=14;y>0;y--)loop.push({x:0,y});
  let index=10;scene.snake=[loop[10],loop[9],loop[8]].map(c=>({...c}));scene.previousSnake=structuredClone(scene.snake);
  for(let n=1;n<=40;n++) {
    const head=loop[index];index=(index+1)%loop.length;const next=loop[index];
    scene.direction={x:next.x-head.x,y:next.y-head.y};scene.apple={...next};scene.step();
    assert.equal(scene.status,'playing');assert.equal(scene.applesCollected,n);assert.equal(scene.snake.length,Math.min(18,n+3));
  }
  assert.equal(scene.charge,10);scene.pauseRun();assert.equal(loadRun().score,40);
  const restored=game().scene;restored.resumeRun();assert.equal(restored.snake.length,18);assert.equal(restored.applesCollected,40);
});

test('risky apples require a safe edge, time to reach and escape, and an unoccupied exit',()=>{
  const {scene}=gauntletGame();scene.trapTime=0;
  const edge={x:6,y:3};assert.equal(scene.safeRiskApple(edge,2,new Set()),true);
  assert.equal(scene.safeRiskApple({x:6,y:4},2,new Set()),false);
  assert.equal(scene.safeRiskApple(edge,30,new Set()),false);
  assert.equal(scene.safeRiskApple(edge,2,new Set(['6,2','5,3','7,3'])),false);
  scene.trapTime=4000;assert.equal(scene.safeRiskApple(edge,1,new Set()),false);
  scene.trapTime=5000;assert.equal(scene.safeRiskApple(edge,1,new Set()),false);
  scene.trapTime=0;scene.applesCollected=3;
  scene.snake=[{x:4,y:3},{x:3,y:3},{x:2,y:3},{x:1,y:3},{x:0,y:3},{x:0,y:2}];scene.direction={x:1,y:0};
  scene.spawnApple();assert.ok(scene.trapCells.some(t=>inTrapRange(scene.apple,t)));
  const apple={...scene.apple};scene.persistRun();const restored=game().scene;
  assert.deepEqual(restored.apple,apple); // Reload must not remove a deliberately placed risk apple.
});

test('legacy long snakes retain head and score while their excess tail is trimmed',()=>{
  const {scene}=battleGame();scene.persistRun();const saved=loadRun();
  saved.score=17;saved.snake=Array.from({length:20},(_,i)=>({x:23-i,y:8}));saved.direction={x:1,y:0};saved.apple={x:24,y:8};
  saveRun(saved);const migrated=loadRun();assert.equal(migrated.snake.length,18);assert.equal(migrated.score,17);assert.deepEqual(migrated.snake[0],{x:23,y:8});
});


test('a legacy battle with four defeated beetles now proceeds straight to victory',()=>{
  const {scene}=battleGame();scene.persistRun();const saved=loadRun();
  saved.battle.patrols.forEach(p=>{p.dead=true;p.emergence=1600;});saveRun(saved);
  const restored=game();assert.equal(restored.scene.canContinue(),true);restored.scene.resumeRun();restored.scene.update(0,10);assert.equal(restored.scene.status,'celebrating');
  for(let i=0;i<18;i++)restored.scene.update(0,100);
  assert.equal(restored.results[0].won,true);assert.equal(restored.results[0].reward,15);
});


test('all levels and tutorial stages share the same base movement interval',()=>{
  for(const stage of [1,2,3,4]) {
    storage.clear();storage.set('mega-snake-training-checkpoint-v1',String(stage));
    assert.equal(game().scene.stepMs,210);
  }
  assert.equal(battleGame().scene.stepMs,210);assert.equal(gauntletGame().scene.stepMs,210);
});

test('apples exclude every patrol cell but may spawn inside patrol loops; old route apples relocate',async()=>{
  const {BATTLE}=await import(moduleUrl(resolve('src/settings/battle.ts')));
  const {scene}=battleGame();const routeCells=new Set(BATTLE.routes.flat().map(c=>`${c.x},${c.y}`));
  // Block every non-route cell except an interior cell: the search must cross a route to reach it.
  const interior={x:7,y:4};assert.equal(routeCells.has('7,4'),false);
  const original=scene.snake;
  scene.snake=[{x:4,y:4}];
  for(let y=0;y<16;y++)for(let x=0;x<26;x++) {
    const key=`${x},${y}`;
    if(!routeCells.has(key) && key!=='7,4' && key!=='4,4')scene.snake.push({x,y});
  }
  scene.spawnApple();assert.deepEqual(scene.apple,interior);
  scene.snake=original;scene.apple={x:7,y:3};scene.persistRun();
  const restored=game().scene;assert.ok(restored.apple);assert.equal(routeCells.has(`${restored.apple.x},${restored.apple.y}`),false);
  for(let i=0;i<100;i++) {
    restored.spawnApple();assert.equal(routeCells.has(`${restored.apple.x},${restored.apple.y}`),false);
  }
});

function meteorGame() {
  storage.clear();
  const run = game();
  run.scene.startLevel(4);
  run.scene.create();
  run.scene.startCheckpoint();
  return run;
}

test('meteor waves select 18 distinct free cells and skip a full column', async () => {
  const {startShower} = await import(moduleUrl(resolve('src/game/meteors.ts')));
  const snake = Array.from({length:16}, (_,y)=>({x:0,y}));
  snake.push({x:1,y:15},{x:2,y:15});
  for (let i=0;i<50;i++) {
    const {targets} = startShower(snake);
    assert.equal(targets.length,18);
    assert.equal(new Set(targets.map(t=>t.x)).size,18);
    assert.ok(targets.every(t=>!snake.some(c=>t.x===c.x && t.y===c.y)));
  }
});

test('meteor targets freeze on pause and survive reload', () => {
  const {scene} = meteorGame();
  scene.update(0,10);
  scene.update(0,100);
  scene.pauseRun();
  scene.update(0,100);
  assert.equal(scene.shower.elapsed,100);
  const restored = game().scene;
  assert.deepEqual(restored.shower,scene.shower);
  restored.resumeRun();
  restored.update(0,100);
  assert.equal(restored.shower.elapsed,200);
});

test('an impact hits the head, body or tail but never a neighbouring cell', () => {
  for (const segment of [0,1,2]) {
    const {scene} = meteorGame();
    scene.shower = {elapsed:1490, targets:[scene.snake[segment]]};
    scene.update(0,5);
    assert.equal(scene.status,'playing');
    scene.update(0,5);
    assert.equal(scene.status,'dying');
    assert.match(scene.deathReason,/метеорита/);
  }
  const {scene} = meteorGame();
  const {x,y} = scene.snake[0];
  scene.shower = {elapsed:1490, targets:[{x:x+1,y}]};
  scene.update(0,10);
  assert.equal(scene.status,'playing');
  scene.step();
  assert.equal(scene.status,'dying');
});

test('fourth level saves past ten apples and wins at twenty', () => {
  const {scene, results} = meteorGame();
  scene.snake = Array.from({length:18}, (_,i)=>({x:19-i,y:8}));
  scene.previousSnake = structuredClone(scene.snake);
  scene.applesCollected = 19;
  scene.apple = {x:20,y:8};
  scene.persistRun();
  assert.equal(loadRun().score,19);
  scene.step();
  assert.equal(scene.status,'celebrating');
  for (let i=0;i<18;i++) scene.update(0,100);
  assert.equal(results[0].level,4);
  assert.equal(results[0].won,true);
  assert.equal(loadRun(),null);
});

test('meteor target changes to blast and crater, then both disappear', () => {
  const {scene} = meteorGame();
  scene.update(0,10);
  const {rock, mark} = scene.meteorSprites[0];
  assert.deepEqual(mark.setFrameArgs,[6]);
  assert.deepEqual(rock.setTextureArgs,['meteor']);
  scene.shower.elapsed = 1500;
  scene.drawPieces();
  assert.deepEqual(mark.setFrameArgs,[8]);
  assert.deepEqual(rock.setTextureArgs,['effects',7]);
  scene.shower.elapsed = 1920;
  scene.drawPieces();
  assert.deepEqual(rock.setVisibleArgs,[false]);
  assert.deepEqual(mark.setVisibleArgs,[false]);
});

test('trap arms use each equipped attack frame only while active', () => {
  const {scene} = gauntletGame();
  const trap = scene.courseTraps[0];
  const skins = ['trap-spikes','trap-flower','trap-spores','trap-frost','trap-sunflower','trap-moonspore'];
  assert.equal(trap.arms.length,4);
  skins.forEach((skin,frame) => {
    for (const phase of ['warning','active','safe']) {
      trap.draw({x:5,y:4},phase,0,300,scene.layout,skin);
      assert.deepEqual(trap.image.setVisibleArgs,[true]);
      for (const {sprite} of trap.arms) {
        assert.deepEqual(sprite.setVisibleArgs,[phase !== 'safe']);
        if (phase !== 'safe') assert.deepEqual(sprite.setFrameArgs,[phase === 'warning' ? 6 : frame]);
      }
    }
  });
});

function reverseGame() {
  storage.clear();
  const run = game();
  run.scene.startLevel(5);
  run.scene.create();
  run.scene.startCheckpoint();
  return run;
}

test('reverse follows the bent tail and drops turns intended for the old head', () => {
  const {scene} = reverseGame();
  assert.ok(scene.reverseSteps >= 30 && scene.reverseSteps <= 50);
  scene.snake = [{x:5,y:5},{x:4,y:5},{x:4,y:6}];
  scene.apple = {x:4,y:7};
  scene.turnQueue = [{x:0,y:-1}];
  scene.reverseSteps = 1;
  scene.step();
  assert.deepEqual(scene.snake,[{x:4,y:6},{x:4,y:5},{x:5,y:5}]);
  assert.deepEqual(scene.previousSnake,scene.snake);
  assert.deepEqual(scene.direction,{x:0,y:1});
  assert.deepEqual(scene.turnQueue,[]);
  assert.ok(scene.reverseSteps >= 30 && scene.reverseSteps <= 50);
  assert.equal(loadRun().reverseSteps,scene.reverseSteps);
  scene.step();
  assert.equal(scene.applesCollected,1);
  assert.deepEqual(scene.snake[0],{x:4,y:7});
});

test('level five resumes the countdown and reverses without resetting the shower', () => {
  const {scene} = reverseGame();
  scene.update(0,10);
  scene.reverseSteps = 1;
  scene.pauseRun();
  const restored = game().scene;
  assert.equal(restored.level,5);
  assert.equal(restored.reverseSteps,1);
  assert.equal(restored.shower.targets.length,18);
  restored.resumeRun();
  restored.update(0,210);
  assert.deepEqual(restored.direction,{x:-1,y:0});
  assert.deepEqual(restored.shower.targets,scene.shower.targets);
  restored.shower = {elapsed:1490,targets:[restored.snake.at(-1)]};
  restored.update(0,10);
  assert.equal(restored.status,'dying');
});

test('level five wins on apple twenty and awards campaign reward', () => {
  const {scene, results} = reverseGame();
  scene.snake = Array.from({length:18}, (_,i)=>({x:19-i,y:8}));
  scene.previousSnake = structuredClone(scene.snake);
  scene.applesCollected = 19;
  scene.apple = {x:20,y:8};
  scene.step();
  for (let i=0;i<18;i++) scene.update(0,100);
  assert.equal(results[0].level,5);
  assert.equal(results[0].won,true);
  assert.equal(results[0].reward,15);
  assert.equal(loadRun(),null);
});

test('meteor waves never target apples, even when only one row is free', async () => {
  const {startShower} = await import(moduleUrl(resolve('src/game/meteors.ts')));
  const apples = Array.from({length:28*15}, (_,i)=>({x:i%28,y:Math.floor(i/28)}));
  const wave = startShower([], apples);
  assert.equal(wave.targets.length,18);
  assert.ok(wave.targets.every(cell=>cell.y===15));
});

test('apple placement skips warnings and craters in both modes and reuses cooled tiles', () => {
  for (const classic of [false,true]) {
    const {scene} = meteorGame();
    if (classic) {
      scene.startClassic({meteors:true});
      scene.create();
      scene.startCheckpoint();
    }
    const target = scene.apples[0];
    for (const elapsed of [0,1500,1920]) {
      scene.shower = {elapsed,targets:[target]};
      scene.apple = null;
      scene.classicApples = [];
      scene.spawnApple();
      assert.equal(scene.hasApple(target),elapsed===1920);
      assert.equal(scene.apples.length,classic ? 10 : 1);
    }
  }
});

test('classic meteor and reverse switches are independent and reset between games', () => {
  const {scene} = meteorGame();
  for (const meteors of [true,false]) for (const reverse of [true,false]) {
    scene.startClassic({meteors,reverse});
    scene.create();
    scene.startCheckpoint();
    scene.update(0,10);
    assert.equal(!!scene.shower,meteors);
    assert.equal(scene.reverseSteps > 0,reverse);
    assert.equal(scene.meteorSprites.length,meteors ? 18 : 0);
    assert.equal(scene.apples.length,10);
    assert.ok(!scene.shower?.targets.some(t=>scene.hasApple(t)));
    if (reverse) scene.reverseSteps = 1;
    scene.step();
    assert.equal(scene.direction.x,reverse ? -1 : 1);
  }
});

test('a previous save with a meteor above an apple restarts only the wave', () => {
  const {scene} = meteorGame();
  scene.update(0,10);
  scene.shower.targets[0] = scene.apple;
  scene.persistRun();
  const restored = game().scene;
  assert.deepEqual(restored.apple,scene.apple);
  restored.resumeRun();
  restored.update(0,10);
  assert.equal(restored.shower.elapsed,0);
  assert.ok(!restored.shower.targets.some(t=>restored.hasApple(t)));
});

test('classic slow affects meteor timing and restart keeps all switches', () => {
  storage.clear();
  const {scene} = game();
  const options = {beetles:2,traps:3,charge:true,slow:true,meteors:true,reverse:true};
  scene.startClassic(options);
  scene.create();
  scene.startCheckpoint();
  scene.activateSlow();
  scene.update(0,10);
  scene.update(0,100);
  assert.ok(scene.shower.elapsed > 0 && scene.shower.elapsed < 100);
  assert.ok(scene.apples.every(apple=>!scene.reservedForMeteor(apple)));
  scene.restartRun();
  scene.create();
  assert.deepEqual(scene.getClassicOptions(),options);
  assert.equal(scene.shower,undefined);
  assert.ok(scene.reverseSteps >= 30);
});

test('first lesson reports apples on pickup and reload and completes at five',()=>{
  storage.clear();
  const progress=[];
  const {scene}=game();
  scene.callbacks.onTrainingChange=(stage,count)=>progress.push([stage,count]);
  scene.create();
  scene.runAvailable=true;
  scene.dismissTutorial();
  for(let x=10;x<=11;x++) {
    scene.apple={x,y:8};
    scene.step();
  }
  scene.pauseRun();
  const restored=game().scene;
  restored.callbacks.onTrainingChange=scene.callbacks.onTrainingChange;
  restored.resumeRun();
  for(let x=12;x<=14;x++) {
    restored.apple={x,y:8};
    restored.step();
  }
  assert.deepEqual(progress,[[1,0],[1,1],[1,2],[1,2],[1,3],[1,4],[1,5]]);
  assert.equal(restored.checkpoint,2);
});
