/** @central Solid things that stand in the land (solid-set.ts) as hands and feet meet them: the very lofts that are drawn, each kind made into triangles once, felt through the near mesh wherever one of the kind stands. What is drawn longer along one axis is felt longer too. A solid stands in a left-handed frame (`aside` is `up` across `ahead`), so its triangles are kept with that side turned over, or inside and outside would change places on the way into the world. */
import { madeOnce } from '../math/made-once.ts';
import { cross, dot, sub, type Vec3 } from '../math/vec3.ts';
import { ballOf, type BoxTree, createNearMesh, type StandingMesh, type Tally, treeOver } from '../mappings/collision/index.ts';
import type { GardenPart } from '../world/garden-part.ts';
import { localIn, worldOfFrame } from '../world/bridges/bridge-ground.ts';
import { LAID_LIST, type StandingSolid, type StandingSolids } from '../world/laid-list.ts';
import type { SolidKind, SolidSet } from '../world/solid-set.ts';
import type { StoneFlesh } from './felt-walls.ts';
import { loftSurface, stitchedRings } from './solid-mesh.ts';

const GIVES_WAY: ReadonlySet<GardenPart['matter']> = new Set(['leaf', 'broadleaf', 'twig']);
const TRIANGLE = 3;
const LEAST_FACE = 1e-14;
const turnedOver = ([x, y, z]: Vec3): Vec3 => [x, y, -z];

interface FeltLofts {
  readonly places: number[];
  readonly triangles: number[];
}

function feelLoft({ places, triangles }: FeltLofts, { shape }: GardenPart): void {
  const first = places.length / TRIANGLE;
  const points = loftSurface(shape).points.map(turnedOver);
  const corners = stitchedRings(shape, 0);
  const faces = Array.from({ length: corners.length / TRIANGLE }, (_, nth) => corners.slice(nth * TRIANGLE, (nth + 1) * TRIANGLE) as unknown as Vec3);
  const volume = faces.reduce((sum, [a, b, c]) => sum + dot(points[a]!, cross(points[b]!, points[c]!)), 0);
  points.forEach((point) => places.push(...point));
  for (const [a, b, c] of faces) {
    const face = cross(sub(points[b]!, points[a]!), sub(points[c]!, points[a]!));
    if (dot(face, face) < LEAST_FACE) continue;
    triangles.push(first + a, first + (volume > 0 ? b : c), first + (volume > 0 ? c : b));
  }
}

const feltKind = madeOnce(({ parts }: SolidKind): BoxTree => {
  const lofts: FeltLofts = { places: [], triangles: [] };
  parts.filter(({ matter }) => !GIVES_WAY.has(matter)).forEach((part) => feelLoft(lofts, part));
  return treeOver(Float32Array.from(lofts.places), Uint32Array.from(lofts.triangles));
});

const scaledBy = ({ stretches }: SolidKind, { long, size = 1 }: StandingSolid): Vec3 => [0, 1, 2].map((axis) => size * (1 + (long - 1) * (stretches?.along[axis] ?? 0))) as unknown as Vec3;

function standingMesh(kind: SolidKind, solid: StandingSolid): StandingMesh {
  const felt = feltKind(kind);
  const [x, y, z] = scaledBy(kind, solid);
  const { middle, reach } = ballOf(felt);
  const forth = (at: Vec3): Vec3 => worldOfFrame(solid, turnedOver([at[0] * x, at[1] * y, at[2] * z]));
  return {
    felt,
    reaches: { middle: forth(middle), reach: reach * Math.max(x, y, z) },
    shrinks: Math.min(x, y, z),
    forth,
    back: (at) => {
      const [ahead, over, aside] = localIn(solid, at);
      return turnedOver([ahead / x, over / y, aside / z]);
    },
  };
}

export function createSolidFlesh(set: SolidSet, near: StandingSolids['near'], tally?: Tally): StoneFlesh {
  const meshOf = madeOnce((solid: StandingSolid) => standingMesh(set[solid.kind]!, solid));
  return createNearMesh((middle, within) => near(middle).map(meshOf).filter(({ reaches }) => {
    const away = sub(middle, reaches.middle);
    return dot(away, away) < (reaches.reach + within) ** 2;
  }), tally, LAID_LIST.looksOn);
}
