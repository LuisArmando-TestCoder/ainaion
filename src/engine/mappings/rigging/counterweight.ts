/** @central Free limbs as a counterweight, placed on purpose. `counterweighed` is told what the rest of the body weighs and where, the point the weight has to stay `over`, which way is `up` there, and which limbs are free. Each free limb `rises` along that up while there is nothing to balance, and leans away from the side the weight is on by just as much as it takes to bring the whole back over the point; limbs share that by how much each can shift. What not even all of them can shift is `left`, for a trunk or a step to take. `upUnder` is that up for a body whose support speeds up or tilts, as a board, a boat or a saddle does: the way its weight is felt. Ease the answer with a spring that is damped enough not to swing (springs.ts). Units are metres and any one unit of weight. */
import { add, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Weight, weightCentre } from './balance.ts';

export interface FreeLimb {
  readonly pivot: Vec3;
  readonly weighs: number;
  readonly reaches: number;
}

export interface Support {
  readonly over: Vec3;
  readonly up: Vec3;
}

export interface Counterweight {
  readonly toward: readonly Vec3[];
  readonly left: Vec3;
}

export const COUNTERWEIGHT = { mostAside: 0.75 } as const;

const acrossOf = (vector: Vec3, up: Vec3): Vec3 => sub(vector, scale(up, dot(vector, up)));

export const upUnder = (up: Vec3, speedsUp: Vec3, gravity: number): Vec3 => normalize(add(scale(up, gravity), speedsUp));

export function counterweighed(rest: readonly Weight[], limbs: readonly FreeLimb[], { over, up }: Support): Counterweight {
  const hung = limbs.map(({ pivot, weighs }): Weight => [pivot, weighs]);
  const all = [...rest, ...hung];
  const whole = all.reduce((sum, [, share]) => sum + share, 0);
  const pulls = scale(acrossOf(sub(weightCentre(all), over), up), whole);
  const canShift = limbs.reduce((sum, { weighs, reaches }) => sum + weighs * reaches, 0);
  const asked = canShift > 0 ? scale(pulls, -1 / canShift) : pulls;
  const far = length(asked);
  const aside = far > 0 ? scale(asked, (COUNTERWEIGHT.mostAside * Math.tanh(far / COUNTERWEIGHT.mostAside)) / far) : asked;
  const toward = add(aside, scale(up, Math.sqrt(1 - dot(aside, aside))));
  return { toward: limbs.map(() => toward), left: scale(add(pulls, scale(aside, canShift)), 1 / whole) };
}
