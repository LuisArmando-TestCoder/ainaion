/** @central The shape a crystal grows in. Steno's law: faces of one mineral always meet at the same angles, however unevenly each face has grown. So a habit is only a set of planes with fixed directions, a six-sided prism under a six-faced point, and chance moves each plane in or out. The sides run along the axis and the point keeps its angle, so a habit serves every length: planes and corners that `ride` go up with the tip. All is told in girths, with the foot at the origin and the axis along y. */
import { cross, dot, length, normalize, sub, type Vec3 } from '../../math/vec3.ts';

export const CRYSTAL_HABIT = { sides: 6, habits: 12, sideReach: [0.7, 0.95], point: { leans: 51.8, lesser: [0.02, 0.24], greater: [0, 0.08] }, shortest: 2.2, seed: 7703 } as const;

export interface CrystalFace {
  readonly normal: Vec3;
  readonly away: number;
  readonly rides: boolean;
}

export interface HabitCorner {
  readonly at: Vec3;
  readonly rides: boolean;
  readonly face: number;
}

export interface Habit {
  readonly faces: readonly CrystalFace[];
  readonly corners: readonly HabitCorner[];
}

export const FACES_PER_HABIT = 2 * CRYSTAL_HABIT.sides + 1;
export const ROOT_FACE = FACES_PER_HABIT - 1;

const TOUCHES = 1e-6;
const between = ([from, to]: readonly [number, number], share: number): number => from + (to - from) * share;

export const awayAt = ({ normal, away, rides }: CrystalFace, long: number): number => away + (rides ? normal[1] * long : 0);

function facesFrom(dice: () => number): readonly CrystalFace[] {
  const { sides, sideReach, point } = CRYSTAL_HABIT;
  const lean = (point.leans * Math.PI) / 180;
  const turnOf = (side: number): number => (side / sides) * 2 * Math.PI;
  const prism = Array.from({ length: sides }, (_, side): CrystalFace => ({ normal: [Math.cos(turnOf(side)), 0, Math.sin(turnOf(side))], away: between(sideReach, dice()), rides: false }));
  const tip = Array.from({ length: sides }, (_, side): CrystalFace => ({
    normal: [Math.sin(lean) * Math.cos(turnOf(side)), Math.cos(lean), Math.sin(lean) * Math.sin(turnOf(side))],
    away: between(side % 2 ? point.lesser : point.greater, dice()),
    rides: true,
  }));
  return [...prism, ...tip, { normal: [0, -1, 0], away: 0, rides: false }];
}

function meeting(faces: readonly CrystalFace[], long: number): Vec3 | undefined {
  const [a, b, c] = faces.map(({ normal }) => normal) as [Vec3, Vec3, Vec3];
  const [p, q, r] = faces.map((face) => awayAt(face, long)) as [number, number, number];
  const [bc, ca, ab] = [cross(b, c), cross(c, a), cross(a, b)];
  const volume = dot(a, bc);
  if (Math.abs(volume) < TOUCHES) return undefined;
  return [0, 1, 2].map((axis) => (p * bc[axis]! + q * ca[axis]! + r * ab[axis]!) / volume) as unknown as Vec3;
}

function rimOf(faces: readonly CrystalFace[], own: number, long: number): readonly Vec3[] {
  const rim: Vec3[] = [];
  for (let one = 0; one < faces.length; one++) for (let two = one + 1; two < faces.length; two++) {
    if (one === own || two === own) continue;
    const at = meeting([faces[own]!, faces[one]!, faces[two]!], long);
    const isOnBody = at && faces.every((face) => dot(face.normal, at) < awayAt(face, long) + TOUCHES);
    if (isOnBody && rim.every((known) => length(sub(known, at)) > 1e-4)) rim.push(at);
  }
  return rim;
}

function cornersOf(faces: readonly CrystalFace[]): readonly HabitCorner[] {
  const long = CRYSTAL_HABIT.shortest;
  return faces.flatMap(({ normal }, face) => {
    const rim = rimOf(faces, face, long);
    if (rim.length < 3) return [];
    const middle = rim.reduce<Vec3>((sum, at) => [sum[0] + at[0] / rim.length, sum[1] + at[1] / rim.length, sum[2] + at[2] / rim.length], [0, 0, 0]);
    const right = normalize(sub(rim[0]!, middle));
    const over = cross(normal, right);
    const turnAt = (at: Vec3): number => Math.atan2(dot(sub(at, middle), over), dot(sub(at, middle), right));
    const around = [...rim].sort((one, two) => turnAt(one) - turnAt(two)).map((at): HabitCorner => {
      const rides = at[1] > TOUCHES;
      return { at: rides ? [at[0], at[1] - long, at[2]] : at, rides, face };
    });
    return around.slice(2).flatMap((corner, index) => [around[0]!, around[index + 1]!, corner]);
  });
}

export function habitFrom(dice: () => number): Habit {
  const faces = facesFrom(dice);
  return { faces, corners: cornersOf(faces) };
}
