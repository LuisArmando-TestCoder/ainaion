/** @central The white giant cast in gold: its own skin as it rests, no bone turned, set down at any size. One stands in the garden beside the way to the temple and one on the altar of the great hall. The deeper a fold between feathers, the darker its old gold. They are still meshes like the rest of the temple, so nothing moves them. */
import { normalize, rotateAround, type Vec3 } from '../math/vec3.ts';
import type { GiantAsset } from '../life/giant/rig.ts';
import { SHRINE } from '../world/shrine.ts';
import { TEMPLE } from '../world/temple.ts';
import { onGround } from './temple-courts.ts';
import { inHall } from './temple-shell.ts';
import { movedTo, paintedAs, type Place, WORK_PAINT, WORK_VERTEX_FLOATS } from './work-shapes.ts';

export type GiantSkin = Pick<GiantAsset, 'levels' | 'vertices' | 'indices'>;

export const GIANT_STATUE = { near: 0, far: 1, sinks: 0.004, middle: [-0.02, 0.012], skinBytes: 24, folds: [0.3, 0.16, 0.08] } as const;

interface Cast {
  readonly place: Place;
  readonly turn: number;
  readonly tall: number;
  readonly detail: number;
}

function giantInGold({ levels, vertices, indices }: GiantSkin, { place, turn, tall, detail }: Cast): Float32Array<ArrayBuffer> {
  const { first, count } = levels[detail]!;
  const { sinks, middle, skinBytes, folds } = GIANT_STATUE;
  const stands = movedTo(place, 0, -sinks * tall, 0, turn);
  const skin = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength);
  const gold = paintedAs('gold', [0, 1, 0]);
  const known = new Map<number, readonly number[]>();
  const cornerOf = (index: number): readonly number[] => {
    const made = known.get(index);
    if (made) return made;
    const start = index * skinBytes;
    const [front, height, side] = [0, 2, 4].map((byte) => (skin.getInt16(start + byte, true) / 32767) * tall) as [number, number, number];
    const normal = normalize([8, 9, 10].map((byte) => skin.getInt8(start + byte)) as unknown as Vec3);
    const open = Math.max(0, skin.getInt8(start + 11) / 127);
    const paint = WORK_PAINT.gold.map((value, channel) => value * (folds[channel]! + (1 - folds[channel]!) * open));
    const corner = [...stands(front - middle[0] * tall, height, side - middle[1] * tall), ...rotateAround(normal, [0, 1, 0], -turn), ...paint, gold];
    known.set(index, corner);
    return corner;
  };
  const data = new Float32Array(count * WORK_VERTEX_FLOATS);
  for (let index = 0; index < count; index++) data.set(cornerOf(indices[first + index]!), index * WORK_VERTEX_FLOATS);
  return data;
}

export function gardenGiant(skin: GiantSkin, detail: number): Float32Array<ArrayBuffer> {
  const { at: [x, z], turn, tall, base } = TEMPLE.giant;
  return giantInGold(skin, { place: movedTo(onGround, x, TEMPLE.laid + base.tall, z), turn, tall, detail });
}

export function altarGiant(skin: GiantSkin): Float32Array<ArrayBuffer> {
  const [front, height, side] = SHRINE.seat;
  return giantInGold(skin, { place: movedTo(inHall, front, height + 0.02, side), turn: 0, tall: SHRINE.statue, detail: GIANT_STATUE.near });
}
