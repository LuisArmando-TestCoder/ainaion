/** @central The stones of one cell of a wall as a mesh to be touched, out of the same pieces that are laid for the closest picture (laid-cells.ts). Each stone is a skin of its own. It sits on its bed and has no underside in the picture, so it is filled down to a little below the bed, where the plain wall begins. This is work for a thread, like the laying itself. */
import type { Vec3 } from '../math/vec3.ts';
import { add, scale } from '../math/vec3.ts';
import { type FeltMesh, feltMesh, type SkinSpan } from '../mappings/collision/index.ts';
import { type LaidCorner, layStones, STONE_BONDS, STONE_SHAPES } from '../mappings/geometry/index.ts';
import { CARVINGS, type PlacedCarving, turnedWith } from './carvings.ts';
import { type Cell, type IndexedWall, laidFaces } from './laid-cells.ts';

export const LAID_FELT = { into: 0.02, grid: 2048 } as const;

const CORNER = 3;

const onGrid = (place: Vec3): Vec3 => place.map((metres) => Math.round(metres * LAID_FELT.grid) / LAID_FELT.grid) as unknown as Vec3;

interface Skins {
  readonly at: readonly Vec3[];
  readonly facing: readonly Vec3[];
  readonly hearts?: readonly Vec3[];
  readonly spans: readonly SkinSpan[];
}

const feltOf = ({ at, facing, hearts, spans }: Skins): FeltMesh => feltMesh({
  metres: Float32Array.from(at.flat()),
  floats: CORNER,
  triangles: Uint32Array.from(at, (_, corner) => corner),
  facing: (corner) => facing[corner]!,
  ...(hearts && { heartOf: (corner) => hearts[corner]!, heartsApart: 0 }),
}, spans);

function carvedFelt(placed: PlacedCarving): FeltMesh {
  const corners = CARVINGS[placed.figure]().corners('fine');
  return feltOf({ at: corners.map(({ at }) => add(placed.at, turnedWith(placed, at))), facing: corners.map(({ normal }) => turnedWith(placed, normal)), spans: [{ from: 0, to: corners.length }] });
}

export function laidFelt(wall: IndexedWall, cell: Cell): FeltMesh {
  const { kind, carving } = cell;
  if (kind === 'carved') return carvedFelt(carving!);
  const shape = STONE_SHAPES[kind];
  const at: Vec3[] = [];
  const facing: Vec3[] = [];
  const hearts: Vec3[] = [];
  const spans: { readonly from: number; to: number }[] = [];
  const keep = ({ at: place, out, over }: LaidCorner): void => {
    at.push(place);
    facing.push(out);
    hearts.push(onGrid(add(place, scale(out, -over - LAID_FELT.into))));
  };
  for (const { face, isMine } of laidFaces(wall, cell)) {
    let stone: number | undefined;
    layStones(face, STONE_BONDS[kind], shape, isMine, 'boss' in shape ? 'rough' : 'cut', (piece) => {
      if (piece[0]!.own !== stone) spans.push({ from: at.length, to: at.length });
      stone = piece[0]!.own;
      for (let nth = 2; nth < piece.length; nth++) [piece[0]!, piece[nth - 1]!, piece[nth]!].forEach(keep);
      spans.at(-1)!.to = at.length;
    });
  }
  return feltOf({ at, facing, hearts, spans });
}
