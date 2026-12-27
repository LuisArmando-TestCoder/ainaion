/** @central Opens the study of the woods: grows one scene at a time, lets one look around and walk in it from a few chosen places, and takes still pictures for the shot script. While a scene grows, its still picture stands in. */
import { type Vec3 } from '../src/engine/math/vec3.ts';
import { createDrawing, type Drawing, type Eye, type Look, type Wood } from './woodland/drawing.ts';
import { growCity } from './woodland/city-scene.ts';
import { growCoast } from './woodland/coast-scene.ts';
import { growValley } from './woodland/valley-scene.ts';
import { hearFall } from './woodland/hearing.ts';
import { FALLS } from './woodland/valley-land.ts';
import { type Grounds, hearWishes, stepped, type Walker, walkerAt } from './woodland/walking.ts';
import { growWood } from './woodland/wood-scene.ts';

interface Grown {
  readonly wood: Wood;
  readonly views: Readonly<Record<string, Eye>>;
  readonly counted: Readonly<Record<string, number>>;
  readonly grounds: Grounds;
}

const SCENES = { wood: growWood, valley: growValley, city: growCity, coast: growCoast } as const satisfies Record<string, () => Grown>;
type SceneName = keyof typeof SCENES;

const PLACES: Readonly<Record<string, readonly [scene: SceneName, view: string, says: string]>> = {
  'forest-path': ['wood', 'path', 'Forest path'], 'flowers': ['wood', 'flowers', 'Flowers'], 'crowns': ['wood', 'crowns', 'Crowns above'],
  'golden-valley': ['valley', 'valley', 'Golden valley'], 'waterfall': ['valley', 'fall', 'Waterfall'], 'meadow': ['valley', 'meadow', 'Meadow'], 'cliff': ['valley', 'cliff', 'Cliff'], 'from-above': ['valley', 'air', 'From above'],
  'misty-night': ['coast', 'night', 'Misty night'], 'misty-beach': ['coast', 'beach', 'Night beach'], 'half-misted': ['coast', 'half', 'Half misted'], 'misty-dusk': ['coast', 'dusk', 'Misty dusk'], 'above-the-mist': ['coast', 'above', 'Above the mist'], 'clear-evening': ['coast', 'clear', 'Clear evening'], 'forest-edge': ['coast', 'frontier', 'Forest edge'], 'ocean': ['coast', 'sea', 'Ocean'], 'volcano': ['coast', 'lava', 'Volcano'], 'gorge': ['coast', 'gorge', 'Gorge'],
  'birdhouses': ['city', 'among', 'Birdhouses'], 'birdhouses-below': ['city', 'below', 'From below'],
};
const LOOKS = { perPixel: 0.0022, tilt: 1.2, widest: 1.2, narrowest: 0.25, wheel: 0.0008, mostPixels: 1500, breathes: 0.05 } as const;

const canvas = document.querySelector('canvas')!;
const still = document.querySelector('img')!;
const says = document.querySelector<HTMLElement>('#says')!;
const nav = document.querySelector('nav')!;
const ahead = document.querySelector<HTMLButtonElement>('#ahead')!;
const isFrozen = new URLSearchParams(location.search).has('frozen');

const fallHeard = hearFall(document.querySelector<HTMLButtonElement>('#hear')!, FALLS[0]!, [2, 4, -8]);

const known = new Map<SceneName, Grown>();
function grownScene(name: SceneName): Grown {
  const grown = known.get(name) ?? SCENES[name]();
  known.set(name, grown);
  return grown;
}

function showView(drawing: Drawing, { wood, views }: Grown, view: string, look: Partial<Look> = {}): Eye {
  const eye = views[view]!;
  drawing.show({ ...wood, look: { ...wood.look, ...eye.look, ...look } });
  return eye;
}

const headingOf = ({ from, to }: Eye, yaw: number): number => Math.atan2(to[2] - from[2], to[0] - from[0]) + yaw;

function turned({ from, to, up }: Eye, yaw: number, pitch: number): Vec3 {
  if (up) return to;
  const [x, y, z] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const flat = Math.hypot(x, z);
  const [heading, tilt] = [Math.atan2(z, x) + yaw, Math.max(-1.45, Math.min(1.45, Math.atan2(y, flat) + pitch))];
  return [from[0] + Math.cos(heading) * Math.cos(tilt), from[1] + Math.sin(tilt), from[2] + Math.sin(heading) * Math.cos(tilt)];
}

const nextPaint = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

function walkThrough(drawing: Drawing): void {
  let shown: { readonly eye: Eye; readonly grounds: Grounds; walker: Walker; yaw: number; pitch: number; wide: number } | undefined;
  let drawnAt = 0;
  const wishNow = hearWishes(ahead);
  let wanted = '';
  const go = async (): Promise<void> => {
    const name = location.hash.slice(1) in PLACES ? location.hash.slice(1) : 'waterfall';
    if (name === wanted) return;
    wanted = name;
    const [scene, view, title] = PLACES[name]!;
    nav.querySelectorAll('a').forEach((link) => link.toggleAttribute('aria-current', link.hash === `#${name}`));
    fallHeard.offer(name === 'waterfall');
    still.src = `${name}.jpg`;
    still.alt = title;
    still.hidden = false;
    says.textContent = known.has(scene) ? '' : 'A still picture, while the plants grow';
    shown = undefined;
    ahead.hidden = true;
    await nextPaint();
    const grown = grownScene(scene);
    if (wanted !== name) return;
    const eye = showView(drawing, grown, view);
    shown = { eye, grounds: grown.grounds, walker: walkerAt(eye.from, grown.grounds), yaw: 0, pitch: 0, wide: eye.wide };
    ahead.hidden = Boolean(eye.up);
    says.textContent = eye.up ? '' : 'Drag to look around, walk with W A S D or the arrows, Shift to hurry';
  };
  canvas.addEventListener('pointermove', ({ buttons, movementX, movementY }) => {
    if (!shown || !buttons) return;
    shown.yaw -= movementX * LOOKS.perPixel * shown.wide;
    shown.pitch = Math.max(-LOOKS.tilt, Math.min(LOOKS.tilt, shown.pitch + movementY * LOOKS.perPixel * shown.wide));
  });
  canvas.addEventListener('pointerdown', ({ pointerId }) => canvas.setPointerCapture(pointerId));
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    if (shown) shown.wide = Math.max(LOOKS.narrowest, Math.min(LOOKS.widest, shown.wide * Math.exp(event.deltaY * LOOKS.wheel)));
  }, { passive: false });
  addEventListener('hashchange', () => void go());
  const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw = (milliseconds: number): void => {
    requestAnimationFrame(draw);
    if (!shown) return;
    const seconds = isStill ? 12 : milliseconds / 1000;
    const { eye, grounds, yaw, pitch, wide } = shown;
    if (!eye.up) shown.walker = stepped(shown.walker, headingOf(eye, yaw), wishNow(), (milliseconds - drawnAt) / 1000, grounds);
    drawnAt = milliseconds;
    const { at } = shown.walker;
    const step: Vec3 = [at[0] - eye.from[0], at[1] - eye.from[1], at[2] - eye.from[2]];
    const scale = Math.min(devicePixelRatio, LOOKS.mostPixels / innerWidth);
    const [width, height] = [Math.round(innerWidth * scale), Math.round(innerHeight * scale)];
    const lift = LOOKS.breathes * Math.sin(seconds * 0.5);
    const moved: Eye = { ...eye, from: at, to: [eye.to[0] + step[0], eye.to[1] + step[1], eye.to[2] + step[2]] };
    drawing.draw({ ...moved, from: [at[0], at[1] + lift, at[2]], to: turned(moved, yaw, pitch), wide }, seconds, width, height);
    still.hidden = true;
  };
  requestAnimationFrame(draw);
  void go();
}

function takeStills(drawing: Drawing): void {
  let counted: Grown['counted'] = {};
  Object.assign(window, {
    woodland: {
      counted: () => counted,
      shoot: async (scene: SceneName, view: string, width: number, height: number, change: Partial<Eye> = {}, look: Partial<Look> = {}) => {
        const grown = grownScene(scene);
        ({ counted } = grown);
        const { rgba } = await drawing.picture({ ...showView(drawing, grown, view, look), ...change }, 12, width, height);
        const paper = Object.assign(document.createElement('canvas'), { width, height });
        paper.getContext('2d')!.putImageData(new ImageData(rgba, width, height), 0, 0);
        return paper.toDataURL('image/png');
      },
    },
  });
}

nav.replaceChildren(...Object.entries(PLACES).map(([name, [, , title]]) => Object.assign(document.createElement('a'), { href: `#${name}`, textContent: title })));

try {
  const drawing = await createDrawing(canvas);
  if (isFrozen) takeStills(drawing);
  else walkThrough(drawing);
  document.body.dataset.state = isFrozen ? 'frozen' : 'ready';
} catch (problem) {
  const showStill = (): void => {
    const name = location.hash.slice(1) in PLACES ? location.hash.slice(1) : 'waterfall';
    still.src = `${name}.jpg`;
    still.alt = PLACES[name]![2];
    fallHeard.offer(name === 'waterfall');
  };
  addEventListener('hashchange', showStill);
  showStill();
  says.textContent = `Still pictures only: this browser gave no WebGPU (${problem instanceof Error ? problem.message : 'unknown'})`;
  document.body.dataset.state = 'failed';
}
