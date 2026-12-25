/** @central What shows of the open world from inside the great hall: nothing toward the well of light, only the openings elsewhere, and everything from outside. Rays are sent from many places through the walls that are really drawn; one that gets out must do so within the part of the picture that is kept, or a hole would open in the world. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, cross, dot, lookAt, multiply, normalize, perspectiveReversedInfinite, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import type { GiantSkin } from '../src/engine/mesh/giant-statue.ts';
import { hallWork } from '../src/engine/mesh/temple-hall.ts';
import { templeShell } from '../src/engine/mesh/temple-shell.ts';
import { matterOf, WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { hallOutlook } from '../src/engine/world/hall-outlook.ts';
import { type ScreenRegion, WHOLE_SCREEN } from '../src/engine/world/portal.ts';
import { fromShrine, isOpening, SHRINE, SHRINE_WINDOWS, shrineOn } from '../src/engine/world/shrine.ts';

const shrine = shrineOn({ foot: [0, 470, 0], ahead: [1, 0, 0] });
const EYES: readonly Vec3[] = [[0, 1.6, 0], [-5, 1.6, 3], [7, 1.6, -8], [8, 6.6, 3], [-3, 6.6, 11], [9.2, 1.7, 0], [0, 12, 0]];
const LOOKS = 1200;
const ROOM_CHORES = 5;
const { hall, well } = SHRINE;

const lens = (eye: Vec3, target: Vec3): Float32Array => multiply(perspectiveReversedInfinite(1, 1.34, 0.1), lookAt(fromShrine(shrine, eye), fromShrine(shrine, target), shrine.up));
const outlook = (eye: Vec3, target: Vec3): ScreenRegion | null => hallOutlook(shrine, fromShrine(shrine, eye), lens(eye, target));

test('looking up at the ceiling shows nothing of the world outside', () => {
  assert.equal(outlook([5, 1.7, 3], [0, 12, 0]), null);
  assert.equal(outlook([0, 1.7, 0], [0.1, 12, 0]), null);
});

test('the door shows the world, but only in a part of the picture', () => {
  const seen = outlook([-6, 1.8, 0], [9, 2, 0]);
  assert.ok(seen && seen !== WHOLE_SCREEN);
  assert.ok(seen.bottom - seen.top < 0.6);
});

test('from outside, and on the balcony, the whole picture is open', () => {
  for (const eye of [[30, 2, 0], [12, 6.5, 0], [0, 25, 0], [0, 2, 20]] as const) assert.equal(outlook(eye, [0, 3, 0]), WHOLE_SCREEN);
});

interface Face {
  readonly corner: Vec3;
  readonly edges: readonly [Vec3, Vec3];
  readonly isWall: boolean;
}

function facesAround(): readonly Face[] {
  const work = hallWork({} as GiantSkin);
  work.chores.slice(0, ROOM_CHORES).forEach((chore) => chore());
  return [templeShell(), work.finished()].flatMap((data) => {
    const vec = (start: number): Vec3 => [data[start]!, data[start + 1]!, data[start + 2]!];
    return Array.from({ length: data.length / (3 * WORK_VERTEX_FLOATS) }, (_, index): Face => {
      const [a, b, c] = [0, 1, 2].map((corner) => (index * 3 + corner) * WORK_VERTEX_FLOATS) as [number, number, number];
      const matter = matterOf(data[a + WORK_VERTEX_FLOATS - 1]!);
      return { corner: vec(a), edges: [sub(vec(b), vec(a)), sub(vec(c), vec(a))], isWall: Math.abs(data[a + 4]!) < 0.01 && (matter === 'mural' || matter === 'plaster') };
    });
  });
}

function metresTo({ corner, edges: [first, second] }: Face, eye: Vec3, look: Vec3): number {
  const beside = cross(look, second);
  const size = dot(first, beside);
  if (Math.abs(size) < 1e-12) return Infinity;
  const from = sub(eye, corner);
  const along = dot(from, beside) / size;
  if (along < 0 || along > 1) return Infinity;
  const over = cross(from, first);
  const across = dot(look, over) / size;
  if (across < 0 || along + across > 1) return Infinity;
  const metres = dot(second, over) / size;
  return metres > 0 ? metres : Infinity;
}

function isCut([ahead, height, side]: Vec3): boolean {
  const room = height < hall.tall ? hall : well;
  const isFront = Math.abs(ahead) - room.front > Math.abs(side) - room.side;
  const { front, back, aside, highFront, highBack, highAside } = SHRINE_WINDOWS;
  const isHigh = height > SHRINE.gallery.level;
  const row = height >= hall.tall ? SHRINE_WINDOWS.well : isFront ? (ahead > 0 ? (isHigh ? highFront : front) : isHigh ? highBack : back) : isHigh ? highAside : aside;
  const along = isFront ? side : ahead;
  return row.some((pane) => isOpening(pane) && Math.abs(along - pane.along) < pane.half && height > pane.low - 0.001 && height < pane.low + pane.tall);
}

const looks: readonly Vec3[] = Array.from({ length: LOOKS }, (_, index) => {
  const up = 1 - (2 * (index + 0.5)) / LOOKS;
  const turn = index * Math.PI * (3 - Math.sqrt(5));
  const flat = Math.sqrt(1 - up * up);
  return normalize([flat * Math.cos(turn), up, flat * Math.sin(turn)]);
});

test('whatever shows of the world through the walls of the hall is in the part that is kept', () => {
  const faces = facesAround();
  let out = 0;
  const lost: string[] = [];
  for (const eye of EYES) {
    for (const look of looks) {
      const isStopped = faces.some((face) => {
        const metres = metresTo(face, eye, look);
        return metres !== Infinity && !(face.isWall && isCut(add(eye, scale(look, metres))));
      });
      if (isStopped) continue;
      out += 1;
      const seen = outlook(eye, add(eye, look));
      if (!seen || seen.left > 0.5 || seen.right < 0.5 || seen.top > 0.5 || seen.bottom < 0.5) lost.push(`${eye.join(' ')} toward ${look.map((value) => value.toFixed(2)).join(' ')}`);
    }
  }
  assert.ok(out > 50, `${out} rays got out`);
  assert.deepEqual(lost, []);
});
