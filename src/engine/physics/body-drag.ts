/** @central What moving air does to a body, limb by limb. Each capsule of the body feels the air that crosses it and the air that slides along it, so the same body falls slowly when it is spread, fast when it is an arrow, glides when it is tilted and turns when one arm is out. `dragOn` adds the limbs up into one push and one twist about the weight, and keeps what each capsule feels so that the limbs can give way to it. */
import type { BodyPose } from '../body/anatomy.ts';
import { capsulesOf } from '../body/shapes.ts';
import { add, cross, dot, length, mix, scale, sub, type Vec3 } from '../math/vec3.ts';

export const BODY_DRAG = { across: 0.95, endOn: 0.3, along: 0.016 } as const;

export interface AirLoad {
  readonly at: Vec3;
  readonly force: Vec3;
}

export interface BodyDrag {
  readonly force: Vec3;
  readonly twist: Vec3;
  readonly loads: readonly AirLoad[];
}

export interface Moving {
  readonly through: Vec3;
  readonly spin: Vec3;
}

const NONE: Vec3 = [0, 0, 0];

export function dragOn(pose: BodyPose, centre: Vec3, { through, spin }: Moving, density: number): BodyDrag {
  const loads = capsulesOf(pose).map(({ from, to, radiusFrom, radiusTo }): AirLoad => {
    const at = mix(from, to, 0.5);
    const bone = sub(to, from);
    const long = Math.max(1e-6, length(bone));
    const axis = scale(bone, 1 / long);
    const radius = (radiusFrom + radiusTo) / 2;
    const moves = add(through, cross(spin, sub(at, centre)));
    const slides = dot(moves, axis);
    const crossing = sub(moves, scale(axis, slides));
    const { across, endOn, along } = BODY_DRAG;
    const broad = across * 2 * radius * long * length(crossing);
    const narrow = (endOn * Math.PI * radius ** 2 + along * 2 * Math.PI * radius * long) * Math.abs(slides);
    return { at, force: scale(add(scale(crossing, broad), scale(axis, slides * narrow)), -0.5 * density) };
  });
  const force = loads.reduce<Vec3>((sum, load) => add(sum, load.force), NONE);
  const twist = loads.reduce<Vec3>((sum, load) => add(sum, cross(sub(load.at, centre), load.force)), NONE);
  return { force, twist, loads };
}
