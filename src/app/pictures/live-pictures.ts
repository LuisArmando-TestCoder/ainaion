/** @central Gives every entry of a page its living picture. It puts a small canvas before the name of each entry, keeps only the ones that can be seen turning, and readies each of the others once, so a turning page never shows an empty place and what is off the screen costs nothing. An entry marked `data-added` starts its turn after all the others, so putting one in the middle of a menu leaves the others where they were. Any page with a table of pictures can use it; a page that writes its entries anew calls `renew`. */
import { drawLines, type LineModel } from './line-models.ts';

export type PictureGroups = Readonly<Record<string, Readonly<Record<string, LineModel>>>>;

export const LIVE_PICTURES = { finest: 2, stillAt: 3.2, switchRate: 7, offPace: 0.12, paceRate: 1.5, fastest: 120, readiedEachFrame: 3, apart: 5.3 } as const;

export interface LivePictures {
  readonly paint: (frameSeconds: number, hour: number) => void;
  readonly renew: () => void;
}

interface Living {
  readonly canvas: HTMLCanvasElement;
  readonly entry: HTMLElement;
  readonly model: LineModel;
  on: number;
  seconds: number;
}

type EntryData = Readonly<Record<string, string | undefined>>;

export function pictureOf(entry: EntryData, groups: PictureGroups): LineModel | undefined {
  const { place, hour } = entry;
  if (place !== undefined) return (hour === 'midnight' ? groups.night?.[place] : undefined) ?? groups.place?.[place];
  const group = Object.keys(groups).find((name) => entry[name] !== undefined);
  return group === undefined ? undefined : groups[group]![entry[group]!];
}

export const entriesOf = (root: ParentNode, groups: PictureGroups): readonly HTMLElement[] => [...root.querySelectorAll<HTMLElement>(Object.keys(groups).map((group) => `[data-${group}]`).join())];

const isAdded = ({ dataset }: HTMLElement): number => Number(dataset.added !== undefined);
const keyOf = ({ dataset }: HTMLElement): string => JSON.stringify({ ...dataset });
const isOn = (entry: HTMLElement): boolean => (entry.getAttribute('aria-pressed') ?? entry.getAttribute('aria-expanded') ?? 'true') === 'true';

export function bindPictures(root: ParentNode, groups: PictureGroups, isCalm: () => boolean, signal: AbortSignal): LivePictures {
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
  const sizes = new ResizeObserver((changes) => {
    for (const { target, contentRect } of changes) {
      const found = living.get(target);
      const [width, height] = [contentRect.width, contentRect.height].map((pixels) => Math.round(pixels * Math.min(devicePixelRatio, LIVE_PICTURES.finest))) as [number, number];
      if (!found || width <= 0 || height <= 0 || (found.canvas.width === width && found.canvas.height === height)) continue;
      Object.assign(found.canvas, { width, height });
      blank.add(found);
    }
  });
  const forget = (each: Living): void => {
    looks.unobserve(each.canvas);
    sizes.unobserve(each.canvas);
    [seen, blank].forEach((group) => group.delete(each));
    living.delete(each.canvas);
  };
  const adopt = (entry: HTMLElement, index: number, before: Living | undefined): void => {
    const model = pictureOf(entry.dataset, groups);
    if (!model) throw new Error(`The entry "${entry.textContent?.trim()}" has no picture.`);
    const canvas = entry.querySelector<HTMLCanvasElement>(':scope > canvas.picture') ?? document.createElement('canvas');
    canvas.className = 'picture';
    canvas.setAttribute('aria-hidden', 'true');
    if (canvas.parentElement !== entry) entry.prepend(canvas);
    living.set(canvas, { canvas, entry, model, on: before?.on ?? Number(isOn(entry)), seconds: before?.seconds ?? LIVE_PICTURES.stillAt + index * LIVE_PICTURES.apart });
    looks.observe(canvas);
    sizes.observe(canvas);
  };
  const renew = (): void => {
    const known = new Set([...living.values()].map(({ entry }) => entry));
    const gone = [...living.values()].filter(({ canvas, entry }) => !entry.isConnected || canvas.parentElement !== entry);
    const left = new Map(gone.map((each) => [keyOf(each.entry), each]));
    gone.forEach((each) => (forget(each), known.delete(each.entry)));
    [...entriesOf(root, groups)].sort((a, b) => isAdded(a) - isAdded(b)).forEach((entry, index) => {
      if (!known.has(entry)) adopt(entry, index, left.get(keyOf(entry)));
    });
  };
  renew();
  signal.addEventListener('abort', () => (looks.disconnect(), sizes.disconnect()), { once: true });

  let pace = 0.5;
  return {
    renew,
    paint: (frameSeconds, hour) => {
      const swiftness = Math.min(1, 1 / Math.max(frameSeconds, 1e-3) / LIVE_PICTURES.fastest);
      pace += (swiftness - pace) * (1 - Math.exp(-LIVE_PICTURES.paceRate * frameSeconds));
      const follow = 1 - Math.exp(-LIVE_PICTURES.switchRate * frameSeconds);
      const passed = isCalm() ? 0 : frameSeconds;
      const paintOne = (each: Living): void => {
        const { canvas, entry, model } = each;
        const pen = canvas.getContext('2d');
        each.on += (Number(isOn(entry)) - each.on) * follow;
        if (pen) drawLines(pen, canvas.height, model, { seconds: each.seconds, on: each.on, hour, pace }, canvas.width);
        blank.delete(each);
      };
      for (const each of seen) {
        if (!each.canvas.checkVisibility({ visibilityProperty: true })) continue;
        each.seconds += passed * (LIVE_PICTURES.offPace + (1 - LIVE_PICTURES.offPace) * each.on);
        paintOne(each);
      }
      [...blank].slice(0, LIVE_PICTURES.readiedEachFrame).forEach(paintOne);
    },
  };
}
