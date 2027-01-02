/** @central The wood and the ropes of the stairs and bridges as hands and feet meet them: every board and beam a box with its worn edges, every rope and coil a round, in the frame each piece is drawn in. A site is put together when somebody first comes near it. A bridge that swings carries its pieces along in short stretches, moved by the same swing the picture is moved by. */
import { boxOf, cutPostOf, hulled, hullOf, hullRound, type LayeredBody, remembered, together } from '../mappings/collision/index.ts';
import { WORN_STICK } from '../mappings/geometry/index.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { once } from '../math/made-once.ts';
import { undone } from '../math/quaternion.ts';
import { add, distanceBetween, sub, type Vec3 } from '../math/vec3.ts';
import { cornerOf, type Piece, type TimberMatter, type TimberSite, type Timberwork } from './timberwork.ts';

export const TIMBER_BODY = { stretches: 96, swings: 0.3, asksWithin: 4, sameWithin: 2 } as const;

export type SwayAt = (bridge: number, share: number, at: Vec3) => Vec3;
type Shape = Pick<Piece, 'at' | 'turn' | 'half' | 'matter'>;

const ROUND: ReadonlySet<TimberMatter> = new Set(['rope', 'coil']);

function plainOf({ half, matter }: Shape): LayeredBody {
  const [wide, , long] = half;
  if (ROUND.has(matter)) return cutPostOf([0, 0, -long], [0, 0, long], wide);
  const { stands, ofHalf } = WORN_STICK.arris;
  return boxOf([0, 0, 0], half, matter === 'lashing' ? 0 : Math.min(stands, ofHalf * Math.min(...half)));
}

const CORNERS = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z): Vec3 => [x, y, z])));

export function timberPiece(piece: Shape): LayeredBody {
  const back = undone(piece.turn);
  const plain = plainOf(piece);
  return hulled(hullRound(CORNERS.map(([x, y, z]) => cornerOf(piece, x, y, z))), (at, within) => plain.outside(rotateByQuaternion(back, sub(at, piece.at)), within));
}

function swung(pieces: readonly Piece[], swayAt: SwayAt): LayeredBody {
  const { at, sways, share } = pieces[pieces.length >> 1]!;
  const still = together(pieces.map(timberPiece));
  const { low, high } = hullOf(still);
  const { swings } = TIMBER_BODY;
  const room: Vec3 = [swings, swings, swings];
  return hulled({ low: sub(low, room), high: add(high, room) }, (spot, within) => still.outside(sub(spot, swayAt(sways, share, at)), within));
}

const stretchOf = ({ sways, share }: Piece): string => `${sways} ${Math.floor(share * TIMBER_BODY.stretches)}`;

function siteBody(pieces: readonly Piece[], swayAt: SwayAt): LayeredBody {
  const standing = pieces.filter(({ sways }) => sways < 0).map(timberPiece);
  const swinging = new Map<string, Piece[]>();
  for (const piece of pieces.filter(({ sways }) => sways >= 0)) {
    const stretch = stretchOf(piece);
    swinging.set(stretch, [...(swinging.get(stretch) ?? []), piece]);
  }
  return together([...(standing.length > 0 ? [remembered(together(standing))] : []), ...[...swinging.values()].map((stretch) => swung(stretch, swayAt))]);
}

export function timberBody({ pieces, sites }: Pick<Timberwork, 'pieces' | 'sites'>, swayAt: SwayAt): Pick<LayeredBody, 'outside'> {
  const reachOf = ({ reach }: TimberSite): number => reach + TIMBER_BODY.swings;
  const bodies = sites.map((site) => ({ site, body: once(() => siteBody(pieces.slice(site.first, site.end), swayAt)) }));
  const { asksWithin, sameWithin } = TIMBER_BODY;
  let about: Vec3 = [Infinity, 0, 0];
  let close: typeof bodies = [];
  const closeTo = (at: Vec3): typeof bodies => {
    if (distanceBetween(at, about) < sameWithin) return close;
    about = at;
    close = bodies.filter(({ site }) => distanceBetween(at, site.middle) - reachOf(site) < asksWithin + sameWithin);
    return close;
  };
  return {
    outside: (at, within) => {
      let least: number = asksWithin;
      for (const { site, body } of closeTo(at)) if (distanceBetween(at, site.middle) - reachOf(site) < Math.min(least, within)) least = Math.min(least, body().outside(at, Math.min(least, within)));
      return least;
    },
  };
}
