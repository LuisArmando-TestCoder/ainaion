/** @central The shadow of a hanging poncho on the ground and on whatever stands beside its wearer: round bars along its warp, from the ridge of the shoulders to each hem, taken from the very net that is drawn. `outs` are the bars of one piece, in metres from the seam, and `mostCasting` of the wearers in a picture cast one. */
import type { FrameView } from '../../engine/gpu/index.ts';
import { placedBy, type Vec3 } from '../../engine/math/index.ts';
import { type HungPoncho, PIECES, PONCHO, PONCHO_NET, PONCHO_STRIDE } from '../../engine/world/index.ts';

export const DRAPE_SHADE = { outs: [0.1, 0.35, 0.6], radius: 0.09, mostCasting: 4 } as const;

type CastingBody = FrameView['casting'][number];

const rowAt = (down: number): number => Math.round(down / PONCHO.cell);
const HEMS = [rowAt(PONCHO.fringe), PONCHO_NET.rows - rowAt(PONCHO.fringe)] as const;

export function drapeShade({ net, frame }: HungPoncho): CastingBody {
  const at = (panel: number, out: number, row: number): Vec3 => {
    const column = panel === 0 ? rowAt(out) : PONCHO_NET.columns - rowAt(out);
    const point = ((panel * PONCHO_STRIDE.rows + row + PONCHO_NET.rim) * PONCHO_STRIDE.columns + column + PONCHO_NET.rim) * 4;
    return placedBy({ ...frame, size: 1 }, [net[point]!, net[point + 1]!, net[point + 2]!]);
  };
  const { outs, radius } = DRAPE_SHADE;
  return [0, 1].flatMap((panel) => outs.flatMap((out) => HEMS.map((hem) => ({ from: at(panel, out, rowAt(PIECES.ridge)), to: at(panel, out, hem), fromRadius: radius * frame.size, toRadius: radius * frame.size }))));
}

export const drapesCasting = (dressed: FrameView['dressed']): readonly CastingBody[] => dressed.flatMap(({ hangs }) => (hangs?.poncho ? [drapeShade(hangs.poncho)] : [])).slice(0, DRAPE_SHADE.mostCasting);
