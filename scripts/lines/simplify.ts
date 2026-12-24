/** @central Makes a mesh low-poly by folding away, one after the other, the edges whose loss changes its shape least (quadric error). A corner is only ever folded onto a corner that exists already, so what is left keeps the bones it hangs on and can be moved like the whole mesh. */
import { edgesOf } from '../../src/app/pictures/line-form.ts';
import { dot, length, normalize, sub, type Vec3 } from '../../src/engine/math/vec3.ts';
import { type Face, faceNormal, type Form } from './form.ts';

type Quadric = Float64Array;

const BORDER_HOLDS = 6;
const LEAST_FACING = 0.15;

const planeOf = ([x, y, z]: Vec3, w: number, weight: number): Quadric => Float64Array.of(x * x, x * y, x * z, x * w, y * y, y * z, y * w, z * z, z * w, w * w).map((value) => value * weight);

function errorAt(q: Quadric, r: Quadric, [x, y, z]: Vec3): number {
  const k = (index: number): number => q[index]! + r[index]!;
  return k(0) * x * x + 2 * k(1) * x * y + 2 * k(2) * x * z + 2 * k(3) * x + k(4) * y * y + 2 * k(5) * y * z + 2 * k(6) * y + k(7) * z * z + 2 * k(8) * z + k(9);
}

interface Fold {
  readonly cost: number;
  readonly from: number;
  readonly onto: number;
  readonly age: number;
}

function createHeap(): { readonly push: (fold: Fold) => void; readonly pop: () => Fold | undefined } {
  const items: Fold[] = [];
  const swap = (a: number, b: number): void => void ([items[a], items[b]] = [items[b]!, items[a]!]);
  return {
    push: (fold) => {
      let at = items.push(fold) - 1;
      while (at > 0 && items[(at - 1) >> 1]!.cost > items[at]!.cost) {
        swap(at, (at - 1) >> 1);
        at = (at - 1) >> 1;
      }
    },
    pop: () => {
      const top = items[0];
      const last = items.pop();
      if (!top || !last || items.length === 0) return top;
      items[0] = last;
      for (let at = 0; ; ) {
        const least = [at * 2 + 1, at * 2 + 2].reduce((best, child) => (child < items.length && items[child]!.cost < items[best]!.cost ? child : best), at);
        if (least === at) return top;
        swap(at, least);
        at = least;
      }
    },
  };
}

export function simplified(form: Form, target: number): Form & { readonly kept: readonly number[] } {
  const points = form.frames[0]!;
  const faces: (Face | null)[] = [...form.faces];
  const around = points.map((): Set<number> => new Set());
  faces.forEach((face, index) => face!.forEach((corner) => around[corner]!.add(index)));
  const quadrics = points.map((): Quadric => new Float64Array(10));
  const ages = points.map(() => 0);
  const addTo = (corner: number, plane: Quadric): void => plane.forEach((value, index) => void (quadrics[corner]![index]! += value));
  faces.forEach((face) => {
    const normal = faceNormal(points, face!);
    const area = length(normal);
    if (area < 1e-14) return;
    const unit = normalize(normal);
    const plane = planeOf(unit, -dot(unit, points[face![0]]!), area);
    face!.forEach((corner) => addTo(corner, plane));
  });
  for (const { line: [a, b], sides } of edgesOf(form.faces).values()) {
    if (sides.length !== 1) continue;
    const along = sub(points[b]!, points[a]!);
    const beside = normalize(faceNormal(points, form.faces[sides[0]!]!));
    const wall = normalize([along[1] * beside[2] - along[2] * beside[1], along[2] * beside[0] - along[0] * beside[2], along[0] * beside[1] - along[1] * beside[0]]);
    const plane = planeOf(wall, -dot(wall, points[a]!), dot(along, along) * BORDER_HOLDS);
    [a, b].forEach((corner) => addTo(corner, plane));
  }
  const heap = createHeap();
  const consider = (a: number, b: number): void => {
    const [ontoB, ontoA] = [errorAt(quadrics[a]!, quadrics[b]!, points[b]!), errorAt(quadrics[a]!, quadrics[b]!, points[a]!)];
    const short = 1e-9 * length(sub(points[a]!, points[b]!));
    heap.push(ontoB <= ontoA ? { cost: ontoB + short, from: a, onto: b, age: ages[a]! + ages[b]! } : { cost: ontoA + short, from: b, onto: a, age: ages[a]! + ages[b]! });
  };
  for (const { line: [a, b] } of edgesOf(form.faces).values()) consider(a, b);
  let left = faces.length;
  const gone = new Set<number>();
  for (let fold = heap.pop(); fold && left > target; fold = heap.pop()) {
    const { from, onto, age } = fold;
    if (gone.has(from) || gone.has(onto) || ages[from]! + ages[onto]! !== age) continue;
    const staying = [...around[from]!].filter((index) => !faces[index]!.includes(onto));
    const turned = (index: number): Face => faces[index]!.map((corner) => (corner === from ? onto : corner)) as unknown as Face;
    const flips = staying.some((index) => {
      const [before, after] = [faceNormal(points, faces[index]!), faceNormal(points, turned(index))];
      return dot(before, after) < LEAST_FACING * length(before) * length(after) || length(after) < 1e-14;
    });
    if (flips) continue;
    for (const index of around[from]!) {
      if (staying.includes(index)) {
        faces[index] = turned(index);
        around[onto]!.add(index);
      } else {
        faces[index]!.forEach((corner) => corner !== from && around[corner]!.delete(index));
        faces[index] = null;
        left--;
      }
    }
    gone.add(from);
    addTo(onto, quadrics[from]!);
    const beside = new Set([...around[onto]!].flatMap((index) => faces[index]!));
    beside.delete(onto);
    ages[onto]!++;
    beside.forEach((corner) => consider(onto, corner));
  }
  const kept = [...new Set(faces.flatMap((face) => face ?? []))].sort((a, b) => a - b);
  const place = new Map(kept.map((corner, index) => [corner, index]));
  return { kept, frames: form.frames.map((frame) => kept.map((corner) => frame[corner]!)), faces: faces.filter((face) => face !== null).map((face) => face.map((corner) => place.get(corner)!) as unknown as Face), lines: [] };
}
