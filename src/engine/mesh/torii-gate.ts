/** @central A torii as plain triangles, light enough to stand in a long row: the shape and the colours are those of the garden gate (world/torii.ts), at any size. `toriiGate` is what is seen from afar, `toriiRope` the twisted straw rope with folded paper that only close eyes can tell. The gate stands across `front`. */
import type { Vec3 } from '../math/vec3.ts';
import { TORII, TORII_PAINT } from '../world/torii.ts';
import { block, type Paint, type Place, quad, smoothTurned, stick, WORK_PAINT, type Works } from './work-shapes.ts';

const T = TORII;
const STEPS = 10;
const sweep = (z: number): number => T.sweepMetres * (Math.abs(z) / T.roofHalf) ** T.sweepPower;
const insideAt = (height: number): number => T.footApart - T.leanInPerMetre * height;
const sized = (place: Place, size: number): Place => (front, height, side) => place(front * size, height * size, side * size);

function sweptBeam(works: Works, place: Place, half: number, wide: number, tall: number, heightAt: (z: number) => number, paint: Paint): void {
  const corner = (index: number, front: number, up: number): Vec3 => {
    const z = ((index / STEPS) * 2 - 1) * half;
    return place(front * wide, heightAt(z) + up * tall, z);
  };
  const round = [[1, -1], [1, 1], [-1, 1], [-1, -1]] as const;
  for (let index = 0; index < STEPS; index++) {
    round.forEach(([front, up], side) => {
      const [nextFront, nextUp] = round[(side + 1) % 4]!;
      quad(works, [corner(index, front, up), corner(index + 1, front, up), corner(index + 1, nextFront, nextUp), corner(index, nextFront, nextUp)], paint, 'lacquer', [front + nextFront, up + nextUp, 0]);
    });
  }
  for (const [index, way] of [[0, -1], [STEPS, 1]] as const) quad(works, [corner(index, 1, -1), corner(index, 1, 1), corner(index, -1, 1), corner(index, -1, -1)], paint, 'lacquer', [0, 0, way]);
}

export function toriiGate(works: Works, at: Place, size: number): void {
  const place = sized(at, size);
  const { black, gold } = TORII_PAINT;
  const { vermilion, granite: stone } = WORK_PAINT;
  for (const sign of [1, -1]) {
    const leaning: Place = (front, height, side) => place(front, height, sign * insideAt(height) + side);
    smoothTurned(works, leaning, [0, 0], [[-0.7, 0.3], [0.05, 0.29], [0.12, 0.2]], 12, stone, 'stone');
    smoothTurned(works, leaning, [0, 0], [[0.08, T.pillarRadius * 1.24], [0.4, T.pillarRadius * 1.16], [0.42, T.pillarRadius]], 12, black, 'lacquer');
    smoothTurned(works, leaning, [0, 0], [[0.4, T.pillarRadius], [2, T.pillarRadius * 0.92], [T.pillarHeight, T.pillarRadius * 0.84]], 12, vermilion, 'lacquer');
  }
  sweptBeam(works, place, insideAt(T.tieHeight) + 0.42, 0.06, 0.1, () => T.tieHeight, vermilion);
  sweptBeam(works, place, T.lintelHalf, 0.12, 0.085, (z) => T.lintelHeight + sweep(z), vermilion);
  sweptBeam(works, place, T.lintelHalf + 0.16, 0.16, 0.085, (z) => T.lintelHeight + 0.17 + sweep(z), vermilion);
  sweptBeam(works, place, T.roofHalf, 0.25, 0.045, (z) => T.lintelHeight + 0.295 + sweep(z), black);
  block(works, place, { at: [0, T.tieHeight + 0.09, 0], half: [0.075, 0.16], tall: 0.42 }, gold, 'gold');
  block(works, place, { at: [0, T.tieHeight + 0.125, 0], half: [0.082, 0.125], tall: 0.35 }, black, 'lacquer');
}

export function strawRope(works: Works, place: Place, half: number, height: number, sag: number, thick: number, streamers = 4): void {
  const steps = 14;
  const at = (share: number, turn = 0): Vec3 => place(Math.cos(turn) * thick * 0.45, height - sag * (1 - share * share) + Math.sin(turn) * thick * 0.45, share * half);
  for (let strand = 0; strand < 2; strand++) {
    for (let step = 0; step < steps; step++) {
      const [from, to] = [step, step + 1].map((index) => (index / steps) * 2 - 1) as [number, number];
      stick(works, at(from, step * 1.1 + strand * Math.PI), at(to, (step + 1) * 1.1 + strand * Math.PI), thick * (0.45 + 0.45 * (1 - from * from)), TORII_PAINT.straw, 'silk', 5);
    }
  }
  for (let index = 0; index < streamers; index++) {
    const share = ((index + 0.5) / streamers - 0.5) * 1.72;
    const [, top] = [0, height - sag * (1 - share * share) - thick * 0.5];
    const wide = thick * 0.62;
    for (let fold = 0; fold < 4; fold++) {
      const [low, high] = [top - (fold + 1) * thick * 1.05, top - fold * thick * 1.05];
      const aside = share * half + (fold % 2 === 0 ? 0 : wide * 0.8);
      const point = (h: number, z: number): Vec3 => place(0.012 * (fold % 2), h, z);
      quad(works, [point(low, aside - wide), point(low, aside + wide * 0.8), point(high, aside + wide), point(high, aside - wide * 0.8)], TORII_PAINT.paper, 'silk', [1, 0, 0]);
      quad(works, [point(low, aside - wide), point(low, aside + wide * 0.8), point(high, aside + wide), point(high, aside - wide * 0.8)], TORII_PAINT.paper, 'silk', [-1, 0, 0]);
    }
  }
}

export const toriiRope = (works: Works, at: Place, size: number): void => strawRope(works, sized(at, size), insideAt(T.ropeHeight) - T.pillarRadius * 0.7, T.ropeHeight, T.ropeSag, 0.075, T.streamers);
