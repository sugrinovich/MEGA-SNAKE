import headUrl from '../characters/snake-head.png';
import bodyUrl from '../characters/snake-body.png';
import appleUrl from '../game/apple.png';
import { MENU_SNAKE } from '../settings/menuSnake';

type Point = { x: number; y: number };

/** Decorative only: no game input, saved state or rewards. */
export function createMenuSnake(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>('.menu-snake-canvas')!;
  const slot = root.querySelector<HTMLElement>('.brand-snake')!;
  const brand = root.querySelector<HTMLElement>('.brand-block')!;
  const actions = root.querySelector<HTMLElement>('.main-actions')!;
  const context = canvas.getContext('2d');
  if (!context) return { setActive(_active: boolean) {}, destroy() {} };
  const ctx = context;
  const images = [headUrl, bodyUrl, appleUrl].map(url => { const image = new Image(); image.src = url; return image; });
  const [head, body, apple] = images;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let active = false, disposed = false, loaded = false, frame = 0, elapsed = 0, previousTime = 0;
  let width = 0, height = 0, thickness = MENU_SNAKE.bodyWidth as number;
  let path: Point[] = [], distances: number[] = [], initialHead = 0, total = 0;
  let target: Point = { x: 0, y: 0 };

  function measure(): void {
    if (!active || disposed) return;
    // The old absolute canvas must not keep scrollHeight large after a resize.
    canvas.style.height = '0px';
    canvas.style.width = '0px';
    const bounds = root.getBoundingClientRect();
    const local = (element: HTMLElement) => {
      const r = element.getBoundingClientRect();
      return { x: r.left - bounds.left, y: r.top - bounds.top + root.scrollTop, width: r.width, height: r.height };
    };
    const b = local(brand), s = local(slot), a = local(actions);
    width = root.clientWidth; height = root.scrollHeight;
    const density = Math.min(window.devicePixelRatio || 1, MENU_SNAKE.maxPixelRatio);
    canvas.width = Math.round(width * density); canvas.height = Math.round(height * density);
    canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
    ctx.setTransform(density, 0, 0, density, 0, 0);
    const narrow = width <= 800;
    thickness = Math.min(MENU_SNAKE.bodyWidth, b.width * 0.1);
    const left = Math.max(thickness, b.x - (narrow ? 0 : 20));
    const bottom = Math.min(height - thickness * 2, b.y + b.height + 55);
    const startHead = { x: s.x + s.width * 0.5, y: s.y + s.height * 0.5 };
    target = { x: b.x + b.width - thickness * 1.5, y: startHead.y };
    const anchors: Point[] = [
      { x: narrow ? b.x + b.width * 0.9 : a.x + a.width * 0.8, y: bottom },
      { x: b.x + b.width * 0.65, y: bottom + thickness * 0.25 },
      { x: left + thickness * 1.8, y: bottom - thickness * 0.4 },
      { x: left, y: b.y + b.height * 0.72 },
      { x: left + thickness * 0.5, y: startHead.y + thickness * 1.5 },
      { x: b.x + b.width * 0.27, y: startHead.y },
      startHead, target,
    ];
    path = []; distances = []; total = 0;
    // Smooth one continuous centreline, then sample by travelled distance.
    for (let segment = 0; segment < anchors.length - 1; segment++) {
      const p0 = anchors[Math.max(0, segment - 1)], p1 = anchors[segment];
      const p2 = anchors[segment + 1], p3 = anchors[Math.min(anchors.length - 1, segment + 2)];
      if (segment === anchors.length - 2) initialHead = total;
      for (let i = 0; i < 40; i++) {
        const t = i / 40;
        const coordinate = (key: 'x' | 'y') => .5 * (2 * p1[key] + (-p0[key] + p2[key]) * t
          + (2*p0[key]-5*p1[key]+4*p2[key]-p3[key])*t*t + (-p0[key]+3*p1[key]-3*p2[key]+p3[key])*t*t*t);
        const point = {x: coordinate('x'), y: coordinate('y')};
        const last = path.at(-1);
        if (last) total += Math.hypot(point.x-last.x,point.y-last.y);
        path.push(point); distances.push(total);
      }
    }
    total += Math.hypot(target.x-path.at(-1)!.x,target.y-path.at(-1)!.y);
    path.push(target); distances.push(total);
  }

  function at(distance: number): Point {
    let low = 0, high = distances.length - 1;
    while (low < high) { const mid = (low + high) >>> 1; if (distances[mid] < distance) low = mid + 1; else high = mid; }
    const i = Math.max(1, low), a = path[i-1], b = path[i];
    const mix = Math.max(0, Math.min(1, (distance-distances[i-1])/(distances[i]-distances[i-1] || 1)));
    return { x: a.x+(b.x-a.x)*mix, y: a.y+(b.y-a.y)*mix };
  }

  function draw(): void {
    if (!loaded || path.length < 2) return;
    ctx.clearRect(0, 0, width, height);
    const phase = (elapsed % MENU_SNAKE.cycleMs) / MENU_SNAKE.cycleMs;
    const approach = Math.min(1, phase / MENU_SNAKE.approachFraction);
    const advance = (total - initialHead) * approach;
    const front = initialHead + advance;
    const opacity = phase > MENU_SNAKE.fadeStart ? (1-phase)/(1-MENU_SNAKE.fadeStart) : Math.min(1, phase / .04);
    ctx.globalAlpha = reducedMotion.matches ? 1 : opacity;
    const points: Point[] = [];
    const count = Math.ceil(initialHead / MENU_SNAKE.sampleSpacing);
    for (let i = 0; i <= count; i++) {
      const d = advance + initialHead * i/count, p = at(d), before = at(Math.max(0,d-2)), after = at(Math.min(total,d+2));
      const length = Math.hypot(after.x-before.x,after.y-before.y) || 1;
      const wave = Math.sin(d / 48 - elapsed / 260) * thickness * .18 * Math.sin(Math.PI*i/count);
      points.push({x:p.x-(after.y-before.y)/length*wave,y:p.y+(after.x-before.x)/length*wave});
    }
    // Narrow overlapping strips bend the original texture without separate body caps.
    for (let i = 0; i < points.length-1; i++) {
      const a = points[i], b = points[i+1];
      const taper = Math.min(1, i * MENU_SNAKE.sampleSpacing / (thickness * 2));
      const w = Math.max(1, thickness * Math.sin(taper*Math.PI/2));
      const sourceWidth = MENU_SNAKE.sampleSpacing / thickness * 166;
      const sourceX = 32 + ((i * sourceWidth) % (256 - sourceWidth));
      ctx.save(); ctx.translate(a.x,a.y); ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x));
      ctx.drawImage(body, sourceX, 0, sourceWidth, 166, -1, -w/2, Math.hypot(b.x-a.x,b.y-a.y)+2, w);
      ctx.restore();
    }
    const appleScale = Math.max(0, 1 - Math.max(0, phase - MENU_SNAKE.approachFraction) / .06);
    const appleSize = thickness * 1.6 * appleScale;
    ctx.drawImage(apple,target.x-appleSize/2,target.y-appleSize/2,appleSize,appleSize);
    const face = at(front), neck = at(Math.max(0,front-8));
    ctx.save(); ctx.translate(face.x,face.y); ctx.rotate(Math.atan2(face.y-neck.y,face.x-neck.x));
    ctx.drawImage(head,-thickness*.85,-thickness*.85,thickness*1.7,thickness*1.7); ctx.restore();
    ctx.globalAlpha = 1;
  }

  function tick(time: number): void {
    frame = 0;
    if (!active || document.hidden || disposed) return;
    if (previousTime) elapsed += Math.min(50, time-previousTime);
    previousTime = time; draw();
    if (!reducedMotion.matches) frame = requestAnimationFrame(tick);
  }
  function refresh(): void {
    cancelAnimationFrame(frame); frame = 0; previousTime = 0;
    if (!active || document.hidden || disposed) return;
    measure();
    if (reducedMotion.matches) { elapsed = MENU_SNAKE.cycleMs * .25; draw(); }
    else frame = requestAnimationFrame(tick);
  }
  const observer = new ResizeObserver(refresh);
  observer.observe(root); observer.observe(brand);
  document.addEventListener('visibilitychange', refresh);
  reducedMotion.addEventListener('change', refresh);
  void Promise.all(images.map(image => image.decode())).then(() => { loaded = true; refresh(); }).catch(() => {
    // Keep the title and menu usable even if artwork fails to load.
  });
  return {
    setActive(value: boolean) { if (active !== value) { active = value; refresh(); } },
    destroy() { disposed = true; cancelAnimationFrame(frame); observer.disconnect(); document.removeEventListener('visibilitychange', refresh); reducedMotion.removeEventListener('change', refresh); },
  };
}
