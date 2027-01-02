/** @central The pieces of an airship as hands meet them, from the same list the mesh is drawn from. Every form of `Piece` has its one body here: boxes, turned stone and rods are the formula they are laid from; arches, stairs and vaults wear the very faces that are drawn (`facedOf`). Petals, cloth, water and light give way. */
import { blockOf, bounded, drawnOf, facedOf, flattensAt, hulled, type LayeredBody, movedBy, remembered, poleOf, ringOf, type SeenSide, slabOf, together, turnedOf } from '../../mappings/collision/index.ts';
import type { Box } from '../../mappings/geometry/index.ts';
import { add, cross, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type AirshipFinish, type AngelPiece, type ArchPiece, type BlockPiece, type BoxPiece, type DomePiece, type FlightPiece, type HoopPiece, type Piece, type RunPiece, type SheetPiece, type TurnedPiece, type VaultPiece, type WedgePiece } from '../../world/airship/index.ts';
import { angelShape, domeTrims, meshOf, PIECE_MESH, skirtLow, turnedAs, type TurnedTrim } from './airship-pieces-mesh.ts';
import { acrossRod, facesIn } from './airship-shapes.ts';

export const AIRSHIP_FLESH = { rim: 0.22, stairs: { drops: 3, curb: 0.8, over: 1.3 }, ceiling: 0.3, pane: 0.04, feather: 0.01, monotone: Math.SQRT1_2 } as const;

export const AIRSHIP_YIELDS: ReadonlySet<AirshipFinish> = new Set<AirshipFinish>(['blossom', 'water', 'drape', 'shaft']);

const UP: SeenSide = { axis: 1, sign: 1 };
const DOWN: SeenSide = { axis: 1, sign: -1 };
const F = AIRSHIP_FLESH;

const wearing = (piece: Piece, box: Box, sides: readonly SeenSide[], { most = 0, only }: { readonly most?: number; readonly only?: AirshipFinish } = {}): LayeredBody => facedOf({
  box,
  sides,
  most,
  lay: (take) => {
    const { solid, veiled } = meshOf([piece]);
    for (const mesh of [...Object.values(solid), veiled]) facesIn(mesh, take, only);
  },
});

const boxBody = ({ at, half: [ahead, aside], tall }: BoxPiece): LayeredBody => blockOf({ low: add(at, [-ahead, 0, -aside]), high: add(at, [ahead, tall, aside]) });

const rodBody = (from: Vec3, to: Vec3, thick: number): LayeredBody => poleOf(from, to, thick, { sides: PIECE_MESH.rod, across: acrossRod(normalize(sub(to, from))) });

function turnedPiece(piece: TurnedPiece): LayeredBody {
  const { outline, sides } = turnedAs(piece);
  return movedBy(turnedOf(outline, sides), piece.at);
}

const turnedTrim = ({ at, profile, sides }: TurnedTrim): LayeredBody => movedBy(turnedOf(profile, sides), at);

const alongOr = (runs: 'ahead' | 'aside', along: number, up: number, across: number): Vec3 => (runs === 'ahead' ? [along, up, across] : [across, up, along]);

function archBody(piece: ArchPiece): LayeredBody {
  const { at, runs, wide, tall, thick } = piece;
  const axis = runs === 'ahead' ? 2 : 0;
  const half = alongOr(runs, wide, 0, thick);
  return wearing(piece, { low: sub(at, half), high: add(add(at, half), [0, tall, 0]) }, [{ axis, sign: 1 }, { axis, sign: -1 }], { most: F.rim });
}

function flightBody(piece: FlightPiece): LayeredBody {
  const { at, half, rise, steep } = piece;
  const aside = half + F.stairs.curb;
  return wearing(piece, { low: add(at, [0, -F.stairs.drops, -aside]), high: add(at, [rise / steep, rise + F.stairs.over, aside]) }, [UP, DOWN]);
}

function wedgeBody(piece: WedgePiece): LayeredBody {
  const { at, long, wide, falls, thick } = piece;
  const aside = Math.max(...wide);
  return wearing(piece, { low: add(at, [-long, -long * falls - thick, -aside]), high: add(at, [0, 0, aside]) }, [UP, DOWN]);
}

function vaultBody(piece: VaultPiece): LayeredBody {
  const { at, half: [ahead, aside], rise, finish } = piece;
  const isCushion = finish === 'linen';
  return wearing(piece, { low: add(at, [-ahead, 0, -aside]), high: add(at, [ahead, rise + (isCushion ? 0 : F.ceiling), aside]) }, [isCushion ? UP : DOWN]);
}

function runBody({ at, runs, half, outline }: RunPiece): LayeredBody {
  const body = drawnOf([...outline, ...outline.toReversed().map(([across, up]) => [-across, up] as const)], half);
  const turned = ([x, y, z]: Vec3): Vec3 => (runs === 'ahead' ? [z, y, x] : [x, y, z]);
  const { low, high } = body.hull!;
  return movedBy(hulled({ low: turned(low), high: turned(high) }, (spot, within) => body.outside(turned(spot), within)), at);
}

function skirtBody({ at: [x, y, z], radius, columns, thick }: DomePiece): LayeredBody {
  const { drops, opens, bends } = PIECE_MESH.skirt;
  const reach = radius + thick / 2;
  const legLong = (2 * Math.PI * radius) / columns;
  return hulled({ low: [x - reach, y - drops, z - reach], high: [x + reach, y, z + reach] }, (spot) => {
    const [ahead, over, aside] = sub(spot, [x, y, z]);
    const legs = (Math.atan2(aside, ahead) / (2 * Math.PI)) * columns;
    const fromLeg = Math.abs(legs - Math.round(legs));
    const edge = Math.asin(Math.min(1, Math.max(0, (over + drops) / opens)) ** (1 / bends)) / Math.PI;
    const below = skirtLow(legs) - over;
    const gap = Math.sign(below) * Math.min(Math.abs(below), Math.abs(fromLeg - edge) * legLong) * F.monotone;
    return Math.max(Math.abs(Math.hypot(ahead, aside) - radius) - thick / 2, over, gap);
  });
}

function goldRing(piece: DomePiece): LayeredBody {
  const { at, profile, sides } = domeTrims(piece).ring;
  return movedBy(ringOf(profile, sides), at);
}

function domeBodies(piece: DomePiece): readonly LayeredBody[] {
  const { at, radius, rise, thick } = piece;
  const reach = radius + thick / 2;
  return [wearing(piece, { low: add(at, [-reach, 0, -reach]), high: add(at, [reach, rise + thick / 2, reach]) }, [UP, DOWN], { only: piece.finish }), skirtBody(piece), goldRing(piece), turnedTrim(domeTrims(piece).finial)];
}

function paneOn(outer: readonly [Vec3, Vec3, Vec3, ...Vec3[]], thick: number): LayeredBody {
  const normal = normalize(cross(sub(outer[1], outer[0]), sub(outer[2], outer[0])));
  return slabOf({ outer, thick: scale(normal, normal[2] + normal[0] < 0 ? -thick : thick) });
}

function angelBodies(piece: AngelPiece): readonly LayeredBody[] {
  const { turned, arms, feathers } = angelShape(piece);
  return [
    ...turned.map(turnedTrim),
    ...arms.map(({ from, to, thick }) => rodBody(from, to, thick)),
    ...feathers.flatMap(({ corners: [one, other, third, last] }) => [[one, other, third], [one, third, last]] as const).map((outer) => paneOn(outer, -piece.faces * F.feather * piece.tall)),
  ];
}

function paneBody({ at, runs, wide, tall, leans }: SheetPiece): LayeredBody {
  const corner = (along: number, up: number): Vec3 => add(at, alongOr(runs, along * wide, up * tall, up * leans));
  return paneOn([corner(-1, 0), corner(1, 0), corner(1, 1), corner(-1, 1)], -F.pane);
}

function hoopBody({ at, radius, deep, thick, leans }: HoopPiece): LayeredBody {
  const [cos, sin] = [Math.cos(leans), Math.sin(leans)];
  return bounded(at, Math.hypot(radius + thick, deep), (spot) => {
    const [x, y, z] = sub(spot, at);
    const ahead = Math.abs(x * cos + y * sin) - deep;
    const over = y * cos - x * sin;
    const round = Math.abs(Math.hypot(over, z) / flattensAt(PIECE_MESH.hoop, Math.atan2(z, over)) - radius - thick / 2) - thick / 2;
    return Math.hypot(Math.max(0, ahead), Math.max(0, round)) + Math.min(0, Math.max(ahead, round));
  });
}

export const isFirm = ({ finish, isUnseen }: Piece): boolean => isUnseen !== true && !AIRSHIP_YIELDS.has(finish);

export function airshipPiecesFlesh(pieces: readonly Piece[]): LayeredBody {
  const blocks = new Map<string, LayeredBody>();
  const blockBody = ({ name, pieces: within }: BlockPiece): LayeredBody => {
    const body = blocks.get(name) ?? together(within.filter(isFelt).flatMap(bodiesOf));
    blocks.set(name, body);
    return body;
  };
  const isFelt = (piece: Piece): boolean => (piece.form === 'block' ? piece.pieces.some(isFelt) : isFirm(piece));
  const bodiesOf = (piece: Piece): readonly LayeredBody[] => {
    switch (piece.form) {
      case 'block': return [movedBy(blockBody(piece), piece.at)];
      case 'box': return [boxBody(piece)];
      case 'turned': return [turnedPiece(piece)];
      case 'run': return [runBody(piece)];
      case 'arch': return [archBody(piece)];
      case 'flight': return [flightBody(piece)];
      case 'wedge': return [wedgeBody(piece)];
      case 'vault': return [vaultBody(piece)];
      case 'dome': return domeBodies(piece);
      case 'angel': return angelBodies(piece);
      case 'sheet': return [paneBody(piece)];
      case 'strut': return [rodBody(piece.at, add(piece.at, piece.to), piece.thick)];
      case 'hoop': return [hoopBody(piece)];
      case 'blossoms': case 'garland': case 'shaft': return [];
    }
  };
  return remembered(together(pieces.filter(isFelt).flatMap(bodiesOf)));
}
