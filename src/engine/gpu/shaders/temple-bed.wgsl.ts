/** @central How the shaders know the meadow of the temple. `packBeds` lays out the list of temple-meadow.ts for the graphics card: the axes of the temple, the axes of its hall, then every shape in twelve numbers. `TEMPLE_BED_WGSL` is the twin of `bedUnder`: for one direction and storey it answers how far from the middle of the planet the meadow lies there, 0 where nothing grows, and how lush it is. */
import { summitRadius } from '../../world/mount.ts';
import { floorShapesOf, isGallery, TEMPLE_MEADOW } from '../../world/temple-meadow.ts';
import type { Temple } from '../../world/temple.ts';
import { f } from './wgsl-values.ts';

const KINDS = { bed: 1, round: 2, hall: 4, gallery: 8 } as const;
const AXES = ['up', 'ahead', 'aside', 'hallUp', 'hallFront', 'hallSide'] as const;
const axes = (temple: Temple): Readonly<Record<(typeof AXES)[number], Temple['up']>> => ({ up: temple.up, ahead: temple.ahead, aside: temple.aside, hallUp: temple.shrine.up, hallFront: temple.shrine.front, hallSide: temple.shrine.side });

export function packBeds(temple: Temple): Float32Array<ArrayBuffer> {
  const shapes = floorShapesOf(temple);
  const frame = axes(temple);
  return new Float32Array([
    ...AXES.flatMap((axis) => [...frame[axis], axis === 'up' ? shapes.length : axis === 'hallUp' ? Math.hypot(...temple.shrine.floor) : 0]),
    ...shapes.flatMap((shape) => {
      const { floor, isBed, isRound, middle, half, turn, top, shortFor } = shape;
      const kind = (isBed ? KINDS.bed : 0) + (isRound ? KINDS.round : 0) + (floor === 'courts' ? 0 : KINDS.hall) + (isGallery(shape) ? KINDS.gallery : 0);
      return [...middle, ...half, Math.cos(turn), Math.sin(turn), top, shortFor, kind, 0, 0, 0];
    }),
  ]);
}

export const TEMPLE_BED_WGSL = `
struct FloorShape {
  place: vec4f,
  look: vec4f,
  kind: vec4f,
}

struct Beds {
  ${AXES.map((axis) => `${axis}: vec4f,`).join('\n  ')}
  shapes: array<FloorShape>,
}

@group(2) @binding(0) var<storage, read> beds: Beds;
const MOST_SHAPES = ${TEMPLE_MEADOW.mostShapes}u;

fn metresWithin(shape: FloorShape, isRound: bool, at: vec2f) -> f32 {
  let away = at - shape.place.xy;
  if (isRound) {
    return shape.place.z - length(away);
  }
  let turned = vec2f(away.x * shape.look.x + away.y * shape.look.y, away.y * shape.look.x - away.x * shape.look.y);
  let left = shape.place.zw - abs(turned);
  return min(left.x, left.y);
}

fn bedAt(direction: vec3f, storey: u32, keeps: f32) -> vec2f {
  let upright = dot(direction, beds.hallUp.xyz);
  if (upright <= 0.0) {
    return vec2f(0.0);
  }
  let base = beds.hallUp.w;
  let slope = vec2f(dot(direction, beds.ahead.xyz), dot(direction, beds.aside.xyz));
  let flat = max(length(slope), 1e-9);
  let inCourts = slope * (atan2(flat, dot(direction, beds.up.xyz)) * ${f(summitRadius)} / flat);
  let inHall = vec2f(dot(direction, beds.hallFront.xyz), dot(direction, beds.hallSide.xyz)) * (base / upright);
  var highest = 0.0;
  var grows = false;
  var lush = 1.0;
  for (var index = 0u; index < min(u32(beds.up.w), MOST_SHAPES); index++) {
    let shape = beds.shapes[index];
    let kind = u32(shape.kind.x);
    if (((kind & ${KINDS.gallery}u) != 0u) != (storey == 1u)) {
      continue;
    }
    let isHall = (kind & ${KINDS.hall}u) != 0u;
    let isBed = (kind & ${KINDS.bed}u) != 0u;
    let within = metresWithin(shape, (kind & ${KINDS.round}u) != 0u, select(inCourts, inHall, isHall)) + select(keeps, 0.0, isBed);
    if (shape.look.w > 0.0) {
      lush = min(lush, mix(${f(TEMPLE_MEADOW.shortest)}, 1.0, smoothstep(0.0, shape.look.w, -within)));
    }
    let radius = select(${f(summitRadius)} + shape.look.z, (base + shape.look.z) / upright, isHall);
    if (within > 0.0 && radius > highest) {
      highest = radius;
      grows = isBed;
    }
  }
  return select(vec2f(0.0), vec2f(highest, lush), grows);
}
`;
