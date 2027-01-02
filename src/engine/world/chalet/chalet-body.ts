/** @central The chalet as hands meet it: every solid of every piece as the body its own numbers describe, so a hand lies on the arm of a chair and passes between its legs. Cloth and leaves give way to a hand and have no body; what lies loose is held by whoever takes it up (`laid-things.ts`), and what one drinks from is also felt where it stands (`looseBody`). Feet and the trunk of a person keep to the `bodies` of the pieces, for nobody walks between the legs of a chair. */
import { boxOf, carried, cutPostOf, drawnOf, type LayeredBody, postOf, raised, remembered, together, turnedOf } from '../../mappings/collision/index.ts';
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { isWooden, stickOf } from './chalet-finishes.ts';
import type { House } from './chalet-measures.ts';
import type { Block, Cushion, Pane, Panel, Piece, Rod, Slope, Solid, Turned } from './chalet-solids.ts';

export const CHALET_BODY = { glass: 0.004, inner: 0.98, roundFor: Math.SQRT1_2 / (Math.SQRT2 - 1) } as const;

interface Turning {
  readonly at: Vec3;
  readonly turn?: number | undefined;
  readonly leans?: number | undefined;
}

function standing(body: LayeredBody, { at, turn = 0, leans = 0 }: Turning): LayeredBody {
  const [cos, sin, up, over] = [Math.cos(turn), Math.sin(turn), Math.cos(leans), Math.sin(leans)];
  const [x, y, z] = body.middle;
  const [ahead, high] = [x * up - y * over, x * over + y * up];
  return carried(body, {
    middle: add(at, [ahead * cos - z * sin, high, ahead * sin + z * cos]),
    reach: body.reach,
    shrinks: 1,
    back: (spot) => {
      const [fromX, fromY, fromZ] = sub(spot, at);
      const level = fromX * cos + fromZ * sin;
      return [level * up + fromY * over, fromY * up - level * over, fromZ * cos - fromX * sin];
    },
  });
}

const roundsOf = (half: Vec3, round: number): number => Math.min(round, Math.min(...half) * CHALET_BODY.inner);

function edgeOf({ half, round = 0, finish }: Block): number {
  if (round === 0 || !isWooden(finish)) return round;
  const { stands, ofHalf } = stickOf(finish).arris;
  return Math.min(stands, ofHalf * Math.min(...half)) * CHALET_BODY.roundFor;
}

const blockBody = (block: Block): LayeredBody => boxOf([0, 0, 0], block.half, roundsOf(block.half, edgeOf(block)));

function cushionBody({ half, round, puffs }: Cushion): LayeredBody {
  const thin = Math.min(...half);
  const inner = half.map((each) => each - roundsOf(half, round));
  const swells = (at: Vec3): number => {
    const beyond = at.map((each, axis) => Math.max(0, Math.abs(each) - inner[axis]!));
    const size = Math.hypot(...beyond);
    if (size === 0) return 0;
    const shares = at.map((each, axis) => Math.max(0, 1 - (each / half[axis]!) ** 2));
    return puffs * thin * beyond.reduce((sum, each, axis) => sum + (each / size) * shares[(axis + 1) % 3]! * shares[(axis + 2) % 3]!, 0);
  };
  return raised(boxOf([0, 0, 0], half, roundsOf(half, round)), puffs * thin, swells);
}

function turnedBody({ outline, oval = 1, faces = 'up' }: Turned): LayeredBody {
  const body = turnedOf(outline);
  const high = body.middle[1];
  return carried(body, {
    middle: faces === 'up' ? [0, high, 0] : [high, 0, 0],
    reach: body.reach * Math.max(1, oval),
    shrinks: Math.min(1, oval),
    back: ([x, y, z]) => (faces === 'up' ? [x / oval, y, z] : [y / oval, x, z]),
  });
}

function rodBody({ path, thick, corners }: Rod): LayeredBody {
  const girth = corners ? (thick * (1 + Math.cos(Math.PI / corners))) / 2 : thick;
  const isStraight = path.length === 2;
  return together(path.slice(1).map((to, nth) => (isStraight ? cutPostOf : postOf)(path[nth]!, to, girth)));
}

const panelBody = ({ outline, thick }: Panel): LayeredBody => {
  const body = drawnOf(outline, thick / 2);
  const [across, up] = body.middle;
  return carried(body, { middle: [0, up, across], reach: body.reach, shrinks: 1, back: ([x, y, z]) => [z, y, x] });
};

function slopeBody({ x, down, over, side }: Slope, { slopeLong, topAt, plan: { roof } }: House): LayeredBody {
  const out: Vec3 = [0, 1 / slopeLong, (side * roof.steep) / slopeLong];
  const downward: Vec3 = [0, -roof.steep / slopeLong, side / slopeLong];
  const ridge: Vec3 = [0, topAt(0), 0];
  const spans = [x, down, over].map(([from, to]) => ({ middle: (from + to) / 2, half: Math.abs(to - from) / 2 }));
  const [along, falls, rises] = spans.map(({ middle }) => middle) as [number, number, number];
  const body = boxOf([along, falls, rises], spans.map(({ half }) => half) as unknown as Vec3);
  return carried(body, {
    middle: add(ridge, add([along, 0, 0], add(scale(downward, falls), scale(out, rises)))),
    reach: body.reach,
    shrinks: 1,
    back: (spot) => {
      const away = sub(spot, ridge);
      return [away[0], dot(away, downward), dot(away, out)];
    },
  });
}

function paneBody({ corners }: Pane): readonly LayeredBody[] {
  const [first, second, third] = corners;
  if (!first || !second || !third) return [];
  const across = normalize(sub(second, first));
  const facing = normalize(cross(across, sub(third, first)));
  const up = cross(facing, across);
  const body = drawnOf(corners.map((corner) => [dot(sub(corner, first), across), dot(sub(corner, first), up)] as const), CHALET_BODY.glass);
  const [aside, high] = body.middle;
  return [carried(body, {
    middle: add(first, add(scale(across, aside), scale(up, high))),
    reach: body.reach,
    shrinks: 1,
    back: (spot) => {
      const away = sub(spot, first);
      return [dot(away, across), dot(away, up), dot(away, facing)];
    },
  })];
}

export function solidBody(solid: Solid, house: House): LayeredBody | undefined {
  switch (solid.shape) {
    case 'block': return standing(blockBody(solid), solid);
    case 'cushion': return standing(cushionBody(solid), solid);
    case 'turned': return standing(turnedBody(solid), solid);
    case 'rod': return standing(rodBody(solid), solid);
    case 'panel': return standing(panelBody(solid), solid);
    case 'slope': return slopeBody(solid, house);
    case 'cloth':
    case 'leaf': return undefined;
  }
}

export const looseBody = (solids: readonly Solid[], house: House): LayeredBody => together(solids.flatMap((solid) => solidBody(solid, house) ?? []));

export const chaletBody = (pieces: readonly Pick<Piece, 'solids' | 'panes'>[], house: House): LayeredBody => remembered(together(pieces.flatMap(({ solids, panes }) => [
  ...solids.flatMap((solid) => solidBody(solid, house) ?? []),
  ...panes.flatMap(paneBody),
])));
