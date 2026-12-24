/** @central Gives every entry of a page its living picture. It puts a small canvas before the name of each entry, keeps only the ones that can be seen turning, and readies each of the others once, so a turning page never shows an empty place and what is off the screen costs nothing. An entry marked `data-added` starts its turn after all the others, so putting one in the middle of a menu leaves the others where they were. Any page with a table of pictures can use it; a page that writes its entries anew calls `renew`, and a page with ever more of them is bound thriftily: what is far from the screen rests and keeps neither mesh nor pixels, and the others are drawn in turns, every second frame. */
import { drawLines, type LineModel } from './line-models.ts';

export type Drawable = LineModel | (() => LineModel);
export type PictureGroups = Readonly<Record<string, Readonly<Record<string, Drawable>>>>;

export const LIVE_PICTURES = { finest: 2, stillAt: 3.2, switchRate: 7, offPace: 0.12, paceRate: 1.5, fastest: 120, readiedEachFrame: 3, apart: 5.3, near: '0px 100%', turns: 2 } as const;

export interface LivePictures {
  readonly paint: (frameSeconds: number, hour: number) => void;
  readonly renew: () => void;
}

interface Living {
  readonly canvas: HTMLCanvasElement;
  entry: HTMLElement;
  readonly drawable: Drawable;
  model: LineModel | undefined;
  size: readonly [width: number, height: number];
  isNear: boolean;
  on: number;
  seconds: number;
}

type EntryData = Readonly<Record<string, string | undefined>>;

export function pictureOf(entry: EntryData, groups: PictureGroups): Drawable | undefined {
  const { place, hour } = entry;
  if (place !== undefined) return (hour === 'midnight' ? groups.night?.[place] : undefined) ?? groups.place?.[place];
  const group = Object.keys(groups).find((name) => entry[name] !== undefined);
  return group === undefined ? undefined : groups[group]![entry[group]!];
}

export const entriesOf = (root: ParentNode, groups: PictureGroups): readonly HTMLElement[] => [...root.querySelectorAll<HTMLElement>(Object.keys(groups).map((group) => `[data-${group}]`).join())];

const isAdded = ({ dataset }: HTMLElement): number => Number(dataset.added !== undefined);
const keyOf = ({ dataset }: HTMLElement): string => JSON.stringify({ ...dataset });
const isOn = (entry: HTMLElement): boolean => (entry.getAttribute('aria-pressed') ?? entry.getAttribute('aria-expanded') ?? 'true') === 'true';

export function bindPictures(root: ParentNode, groups: PictureGroups, isCalm: () => boolean, signal: AbortSignal, isThrifty = false): LivePictures {
  const seen = new Set<Living>();
  const blank = new Set<Living>();
  const living = new Map<Element, Living>();
  const looks = new IntersectionObserver((changes) => {
    for (const { target, isIntersecting } of changes) {
      const found = living.get(target);
      if (found && isIntersecting) seen.add(found);
      else if (found) seen.delete(found);
    }
  });
  const wake = (each: Living): void => {
    const [width, height] = each.size;
    if (width <= 0 || height <= 0 || (each.canvas.width === width && each.canvas.height === height)) return;
    Object.assign(each.canvas, { width, height });
    blank.add(each);
  };
  const rest = (each: Living): void => {
    blank.delete(each);
    Object.assign(each.canvas, { width: 0, height: 0 });
    each.model = undefined;
  };
  const surroundings: IntersectionObserverInit & { readonly scrollMargin: string } = { scrollMargin: LIVE_PICTURES.near };
  const nears = new IntersectionObserver((changes) => {
    for (const { target, isIntersecting } of changes) {
      const found = living.get(target);
      if (!found) continue;
      found.isNear = isIntersecting;
      (isIntersecting ? wake : rest)(found);
    }
  }, surroundings);
  const sizes = new ResizeObserver((changes) => {
    for (const { target, contentRect } of changes) {
      const found = living.get(target);
      if (!found) continue;
      found.size = [contentRect.width, contentRect.height].map((pixels) => Math.round(pixels * Math.min(devicePixelRatio, LIVE_PICTURES.finest))) as [number, number];
      if (found.isNear) wake(found);
    }
  });
  const forget = (each: Living): void => {
    [looks, sizes, nears].forEach((observer) => observer.unobserve(each.canvas));
    [seen, blank].forEach((group) => group.delete(each));
    living.delete(each.canvas);
  };
  const begin = (entry: HTMLElement, index: number, drawable: Drawable): void => {
    const canvas = entry.querySelector<HTMLCanvasElement>(':scope > canvas.picture') ?? document.createElement('canvas');
    canvas.className = 'picture';
    canvas.setAttribute('aria-hidden', 'true');
    if (canvas.parentElement !== entry) entry.prepend(canvas);
    living.set(canvas, { canvas, entry, drawable, model: undefined, size: [0, 0], isNear: !isThrifty, on: Number(isOn(entry)), seconds: LIVE_PICTURES.stillAt + index * LIVE_PICTURES.apart });
    looks.observe(canvas);
    sizes.observe(canvas);
    if (isThrifty) nears.observe(canvas);
  };
  const renew = (): void => {
    const gone = [...living.values()].filter(({ canvas, entry }) => !entry.isConnected || canvas.parentElement !== entry);
    const left = new Map(gone.map((each) => [keyOf(each.entry), each]));
    const kept = new Set([...living.values()].filter((each) => !gone.includes(each)).map(({ entry }) => entry));
    [...entriesOf(root, groups)].sort((a, b) => isAdded(a) - isAdded(b)).forEach((entry, index) => {
      if (kept.has(entry)) return;
      const drawable = pictureOf(entry.dataset, groups);
      if (!drawable) throw new Error(`The entry "${entry.textContent?.trim()}" has no picture.`);
      const before = left.get(keyOf(entry));
      if (!before) return begin(entry, index, drawable);
      left.delete(keyOf(entry));
      before.entry = entry;
      entry.prepend(before.canvas);
    });
    gone.filter(({ entry }) => !entry.isConnected).forEach(forget);
  };
  renew();
  signal.addEventListener('abort', () => [looks, sizes, nears].forEach((observer) => observer.disconnect()), { once: true });

  let pace = 0.5;
  let frame = 0;
  return {
    renew,
    paint: (frameSeconds, hour) => {
      const swiftness = Math.min(1, 1 / Math.max(frameSeconds, 1e-3) / LIVE_PICTURES.fastest);
      pace += (swiftness - pace) * (1 - Math.exp(-LIVE_PICTURES.paceRate * frameSeconds));
      const follow = 1 - Math.exp(-LIVE_PICTURES.switchRate * frameSeconds);
      const passed = isCalm() ? 0 : frameSeconds;
      let isMeshMade = false;
      let turn = isThrifty ? frame++ : 0;
      const modelOf = (each: Living): LineModel | undefined => {
        if (each.model || typeof each.drawable !== 'function') return (each.model ??= each.drawable as LineModel);
        if (isMeshMade) return undefined;
        isMeshMade = true;
        return (each.model = each.drawable());
      };
      const paintOne = (each: Living): void => {
        const model = modelOf(each);
        if (!model) return;
        const { canvas, entry } = each;
        const pen = canvas.getContext('2d');
        each.on += (Number(isOn(entry)) - each.on) * follow;
        if (pen) drawLines(pen, canvas.height, model, { seconds: each.seconds, on: each.on, hour, pace }, canvas.width);
        blank.delete(each);
      };
      for (const each of seen) {
        if (!each.canvas.checkVisibility({ visibilityProperty: true })) continue;
        each.seconds += passed * (LIVE_PICTURES.offPace + (1 - LIVE_PICTURES.offPace) * each.on);
        if (!isThrifty || turn++ % LIVE_PICTURES.turns === 0) paintOne(each);
      }
      [...blank].slice(0, LIVE_PICTURES.readiedEachFrame).forEach(paintOne);
    },
  };
}
