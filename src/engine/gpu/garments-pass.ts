/** @central Draws what people wear over their bodies, the being and everybody else alike. Each garment brings one drawer under its own name; here it is told who wears it in this picture, and is asked to draw those of them that the lens can see, by their place in that list, where the bodies are drawn: the being's own garments wherever the being itself is drawn, the others' beside the other people. A garment without a drawer is simply not seen. The body of the being stays whole black under it: a garment is a thing of its own and marks its pixels as any other thing. No garment ends farther than `reach` metres from the pelvis of its wearer. */
import { GARMENTS, type Garment } from '../body/garments.ts';
import { inPicture, type ViewingLens } from '../world/in-view.ts';
import type { DressedCopy, FrameView } from './view.ts';

export const GARMENTS_DRAWN = { reach: 1.6 } as const;

export type Whose = 'own' | 'others';

export interface GarmentDrawer {
  readonly upload: (worn: readonly DressedCopy[], view: FrameView) => void;
  readonly draw: (pass: GPURenderPassEncoder, seenInPicture: readonly number[]) => void;
}

export type GarmentDrawers = Readonly<Partial<Record<Garment, GarmentDrawer>>>;

export interface GarmentsPass {
  readonly upload: (view: FrameView) => void;
  readonly draw: (pass: GPURenderPassEncoder, whose: Whose, lens: ViewingLens) => void;
}

const whoseIs = ({ isOwn }: DressedCopy): Whose => (isOwn ? 'own' : 'others');

export function createGarmentsPass(drawers: GarmentDrawers): GarmentsPass {
  const known = GARMENTS.flatMap((garment) => (drawers[garment] ? [{ garment, drawer: drawers[garment], wornBy: [] as readonly DressedCopy[] }] : []));
  return {
    upload: (view) => {
      for (const each of known) {
        each.wornBy = view.dressed.filter(({ outfit }) => outfit.has(each.garment));
        if (each.wornBy.length > 0) each.drawer.upload(each.wornBy, view);
      }
    },
    draw: (pass, whose, lens) => {
      const isSeen = inPicture(lens);
      for (const { drawer, wornBy } of known) {
        const seen = wornBy.flatMap((each, place) => (whoseIs(each) === whose && isSeen(each.pose.pelvis, GARMENTS_DRAWN.reach) ? [place] : []));
        if (seen.length > 0) drawer.draw(pass, seen);
      }
    },
  };
}
