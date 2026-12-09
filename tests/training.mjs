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
  const scene = new GameScene({isGameActive:()=>true,onScoreChange(){},onReadyChange(){},onResult:r=>results.push(r)});
  scene.create();
  return {scene,results};
}
function almostCharged(scene) {
  scene.status='playing';
  scene.runAvailable=true;
  scene.applesCollected=9;
  scene.snake=Array.from({length:12},(_,i)=>({x:19-i,y:8}));
  scene.previousSnake=structuredClone(scene.snake);
  scene.direction={x:1,y:0};
  scene.apple={x:20,y:8};
}

test('10th apple charges instead of winning; charge and mob survive reload; hit wins once',()=>{
  storage.clear();
  const {scene,results}=game();
  almostCharged(scene);
  scene.step();
  assert.equal(scene.status,'playing');
  assert.equal(scene.isCharged(),true);
  assert.equal(scene.apple,null);
  assert.equal(results.length,0);
  assert.equal(loadRun().score,10);
  assert.deepEqual(loadRun().mob,{x:21,y:8});
  const restored=game();
  assert.equal(restored.scene.status,'paused');
  assert.equal(restored.scene.isCharged(),true);
  restored.scene.resumeRun();
  restored.scene.step();
  assert.equal(restored.scene.status,'celebrating');
  assert.equal(restored.results.length,0);
  const stoppedSnake = structuredClone(restored.scene.snake);
  for(let i=0;i<6;i++) restored.scene.update(0,170);
  assert.equal(restored.results.length,0);
  assert.deepEqual(restored.scene.snake,stoppedSnake);
  assert.equal(restored.scene.mob.sprite.setVisibleArgs[0],false);
  restored.scene.pauseRun();
  const deathTime=restored.scene.victoryTime;
  restored.scene.update(0,5000);
  assert.equal(restored.scene.victoryTime,deathTime);
  assert.equal(restored.results.length,0);
  restored.scene.resumeRun();
  for(let i=0;i<7;i++) restored.scene.update(0,170);
  assert.equal(restored.results.length,1);
  assert.equal(restored.results[0].won,true);
  assert.equal(loadRun(),null);
  restored.scene.update(0,170);
  assert.equal(restored.results.length,1);
  restored.scene.restartRun();restored.scene.create();
  assert.equal(restored.scene.victoryTime,0);
  assert.equal(restored.scene.mob.defeatedAt,null);
});

test('uncharged hit loses, retry clears charge, mob blocks apple placement',()=>{
  storage.clear();
  const {scene,results}=game();
  scene.status='playing';
  scene.snake=[{x:20,y:8},{x:19,y:8},{x:18,y:8}];
  scene.step();
  assert.equal(scene.status,'dying');
  assert.equal(results.length,0);
  for(let i=0;i<9;i++) scene.update(0,170);
  assert.equal(results[0].won,false);
  assert.match(results[0].reason,/10 яблок/);
  scene.restartRun();scene.create();
  assert.equal(scene.applesCollected,0);
  assert.equal(scene.isCharged(),false);
  assert.equal(scene.status,'ready');
  scene.spawnApple();
  assert.notDeepEqual(scene.apple,scene.mob.cell);
  // A blocked cell must never be returned even when it would be the first candidate.
  scene.mob.cell.x=9;scene.mob.cell.y=7;
  scene.spawnApple();
  assert.notDeepEqual(scene.apple,scene.mob.cell);
});

test('pause freezes snake, idle animation and sparks; walls remain lethal when charged',()=>{
  storage.clear();
  const {scene,results}=game();
  almostCharged(scene);scene.step();scene.drawPieces();
  scene.pauseRun();
  const before=JSON.stringify([scene.snake,scene.glowTime,scene.animationTime]);
  scene.update(0,170);
  assert.equal(JSON.stringify([scene.snake,scene.glowTime,scene.animationTime]),before);
  scene.resumeRun();
  scene.snake=Array.from({length:13},(_,i)=>({x:27-i,y:8}));
  scene.step();
  assert.equal(results.length,0);
  for(let i=0;i<9;i++) scene.update(0,170);
  assert.equal(results[0].won,false);
  assert.match(results[0].reason,/стеной/);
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
  assert.equal(results.length,1);
  assert.match(results[0].reason,/хвостом/);
  assert.equal(scene.headSprite.setAlphaArgs[0],0);
  scene.update(0,170);
  assert.equal(results.length,1);
  scene.restartRun();scene.create();
  assert.equal(scene.deathReason,'');
  assert.equal(scene.headSprite.setAlphaArgs[0],1);
  assert.equal(scene.tailSprite.setAlphaArgs[0],1);
});

test('legacy saves migrate without placing mob on snake; invalid new states rejected',()=>{
  storage.clear();
  const old={snake:[{x:21,y:8},{x:20,y:8},{x:19,y:8}],direction:{x:1,y:0},apple:{x:10,y:7},score:0,started:true};
  saveRun(old);
  const {scene}=game();
  assert.ok(scene.snake.every(c=>c.x!==scene.mob.cell.x||c.y!==scene.mob.cell.y));
  assert.deepEqual(loadRun().mob,scene.mob.cell);
  for(const bad of [{...old,mob:old.apple},{...old,mob:old.snake[0]},{...old,mob:{x:99,y:8}}, {...old,apple:null}]) {
    saveRun(bad);assert.equal(loadRun(),null);
  }
  almostCharged(scene);scene.step();
  const charged=loadRun();
  saveRun({...charged,apple:{x:2,y:2}});assert.equal(loadRun(),null);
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
  globalThis.window={addEventListener(){},matchMedia:()=>({matches:false})};
  const {createMenu}=await import(moduleUrl(resolve('src/ui/menu.ts')));
  const {loadProfile}=await import(moduleUrl(resolve('src/game/profile.ts')));
  const {scene}=game();
  const menu=createMenu(scene);
  const cells=elements.get('charge-segments').children;
  assert.equal(cells.length,10);
  menu.setScore(7);
  assert.equal(elements.get('charge-meter').style['--charge-cutoff'],'30%');
  assert.equal(cells.filter(cell=>cell.classes.has('is-filled')).length,7);
  menu.setScore(10);
  assert.equal(elements.get('charge-meter').style['--charge-cutoff'],'0%');
  assert.equal(cells.filter(cell=>cell.classes.has('is-filled')).length,10);
  assert.equal(elements.get('charge-meter').classes.has('is-charged'),true);
  menu.setScore(0);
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
  assert.equal(elements.get('result-menu').hidden,true);
  elements.get('result-restart').click();
  menu.showResult({won:false,reason:'Стена',apples:2});
  assert.equal(stars.hidden,true);
  assert.equal(stars.children.length,0);
  assert.equal(loadProfile().apples,10);
});

test('menu snake renders, stops outside menu/hidden tab, respects reduced motion and cleans up',async()=>{
  const frames=new Map();let nextFrame=0,draws=0;
  globalThis.requestAnimationFrame=fn=>{frames.set(++nextFrame,fn);return nextFrame;};
  globalThis.cancelAnimationFrame=id=>frames.delete(id);
  globalThis.Image=class {decode(){return Promise.resolve();}};
  let disconnected=false;
  globalThis.ResizeObserver=class {observe(){}disconnect(){disconnected=true;}};
  const listeners=new Map();
  globalThis.document={hidden:false,addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)};
  const motion={matches:false,addEventListener(){},removeEventListener(){}};
  globalThis.window={devicePixelRatio:2,matchMedia:()=>motion};
  const ctx=new Proxy({}, {get:(_,key)=> (...args)=>{
    if(key==='drawImage')draws++;
    for(const arg of args)if(typeof arg==='number')assert.ok(Number.isFinite(arg));
  }});
  const canvas={style:{},getContext:()=>ctx};
  const box=(left,top,width,height)=>({getBoundingClientRect:()=>({left,top,width,height})});
  const root={...box(0,0,1440,900),clientWidth:1440,scrollHeight:900,scrollTop:0,
    querySelector:selector=>({'.menu-snake-canvas':canvas,'.brand-snake':box(390,240,150,150),
      '.brand-block':box(130,240,650,410),'.main-actions':box(850,210,420,480)})[selector]};
  const {createMenuSnake}=await import(moduleUrl(resolve('src/ui/menuSnake.ts')));
  const decoration=createMenuSnake(root);
  decoration.setActive(true);
  await new Promise(resolve=>setImmediate(resolve));
  const tick=time=>{const [id,fn]=frames.entries().next().value;frames.delete(id);fn(time);};
  tick(100);tick(116);
  assert.ok(draws>10);
  assert.equal(canvas.width,2880);
  assert.equal(frames.size,1);
  decoration.setActive(false);assert.equal(frames.size,0);
  decoration.setActive(true);document.hidden=true;listeners.get('visibilitychange')();
  assert.equal(frames.size,0);
  document.hidden=false;motion.matches=true;listeners.get('visibilitychange')();
  assert.equal(frames.size,0);
  decoration.destroy();assert.equal(disconnected,true);assert.equal(listeners.size,0);
});
