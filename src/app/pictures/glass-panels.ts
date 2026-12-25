/** @central Which parts of the page lie in glass. The page says where, with every entry of a slide a tile and whatever carries data-glass a pill, a slab or a card, whose corners are equally round at any size, and the engine draws the glass itself, because only it holds the light behind the page. A page that writes its parts anew calls `renew`. */
import type { GlassPanel } from '../../engine/gpu/index.ts';

export const GLASS_PANELS = { corners: { tile: 0.16, slab: 0.12, pill: 0.5 }, cardCorner: 24, litRate: 9, underHand: 0.55, pressed: 1, switchedOn: 0.5, slack: 1.5 } as const;

type Kind = keyof typeof GLASS_PANELS.corners | 'card';

interface Pane {
  readonly element: HTMLElement;
  readonly kind: Kind;
  readonly track: Element | null;
  lit: number;
}

export interface GlassPanels {
  readonly renew: () => void;
  readonly shown: (frameSeconds: number) => readonly GlassPanel[];
}

const isKind = (name: string): name is Kind => name === 'card' || name in GLASS_PANELS.corners;
const cornerOf = (kind: Kind, { width, height }: DOMRect): number => (kind === 'card' ? Math.min(GLASS_PANELS.corners.pill, GLASS_PANELS.cardCorner / Math.min(width, height)) : GLASS_PANELS.corners[kind]);

function litOf(element: HTMLElement): number {
  const isPressable = element instanceof HTMLButtonElement;
  if (isPressable && element.matches(':active')) return GLASS_PANELS.pressed;
  return (element.getAttribute('aria-pressed') === 'true' ? GLASS_PANELS.switchedOn : 0) + (isPressable && element.matches(':hover, :focus-visible') ? GLASS_PANELS.underHand : 0);
}

export function bindGlass(root: ParentNode): GlassPanels {
  let panes: readonly Pane[] = [];
  const paneOf = (element: HTMLElement): Pane => {
    const kind = element.dataset.glass ?? 'tile';
    if (!isKind(kind)) throw new Error(`There is no glass called "${kind}".`);
    return { element, kind, track: element.closest('.slides'), lit: 0 };
  };
  const renew = (): void => {
    const known = new Map(panes.map((pane) => [pane.element, pane]));
    const itself = root instanceof HTMLElement && root.dataset.glass !== undefined ? [root] : [];
    panes = [...itself, ...root.querySelectorAll<HTMLElement>('.entries > *, [data-glass]')].map((element) => known.get(element) ?? paneOf(element));
  };
  renew();
  return {
    renew,
    shown: (frameSeconds) => {
      const follow = 1 - Math.exp(-GLASS_PANELS.litRate * frameSeconds);
      const frames = new Map<Element | null, DOMRect>();
      const frameOf = (track: Element | null): DOMRect => {
        const known = frames.get(track) ?? track?.getBoundingClientRect() ?? new DOMRect(0, 0, innerWidth, innerHeight);
        frames.set(track, known);
        return known;
      };
      return panes.flatMap((pane) => {
        const { element, kind, track } = pane;
        const [box, frame] = [element.getBoundingClientRect(), frameOf(track)];
        const inside = Math.min(box.right, frame.right) - Math.max(box.left, frame.left);
        if (inside <= 0 || box.height <= 0 || element.textContent === '' && !element.firstElementChild) return [];
        pane.lit += (litOf(element) - pane.lit) * follow;
        const share = Math.min(1, (inside + GLASS_PANELS.slack) / box.width);
        return [{ x: box.left / innerWidth, y: box.top / innerHeight, width: box.width / innerWidth, height: box.height / innerHeight, corner: cornerOf(kind, box), strength: share * share, lit: pane.lit }];
      });
    },
  };
}
