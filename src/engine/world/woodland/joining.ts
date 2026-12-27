/** @central What may be joined to what, for bridges, stairs and ropes between things that stand. Every port says what it is and how many joints it can carry. JOINS lists which pairs may meet. The shortest joints are laid first, and one is kept only if every rule agrees: its length and slope suit it, it passes clear of everything that stands, from a trunk of any height to a ball in the air, and it does not come near another joint in the air. */
import { add, dot, length, scale, sub, type Vec3 } from '../../math/vec3.ts';

export const JOINS = { house: ['house', 'landing'], landing: ['house', 'landing'], lantern: [] } as const;

export type PortKind = keyof typeof JOINS;

export interface Port {
  readonly kind: PortKind;
  readonly at: Vec3;
  readonly host: number;
  readonly carries: number;
}

export interface Joint {
  readonly from: number;
  readonly to: number;
}

export interface Standing {
  readonly at: Vec3;
  readonly radius: number;
  readonly host: number;
  readonly isBall?: boolean;
}

export interface JoinRules {
  readonly lengths: readonly [number, number];
  readonly steepest: number;
  readonly clears: number;
  readonly apart: number;
}

const mayMeet = (one: PortKind, other: PortKind): boolean => (JOINS[one] as readonly PortKind[]).includes(other);

export function gapBetween(a: Vec3, b: Vec3, c: Vec3, d: Vec3): number {
  const [u, v, w] = [sub(b, a), sub(d, c), sub(a, c)];
  const [uu, uv, vv, uw, vw] = [dot(u, u), dot(u, v), dot(v, v), dot(u, w), dot(v, w)];
  const flat = uu * vv - uv * uv;
  const within = (value: number): number => Math.max(0, Math.min(1, value));
  const first = flat < 1e-9 ? 0 : within((uv * vw - vv * uw) / flat);
  const second = within((uv * first + vw) / Math.max(vv, 1e-9));
  const again = within((uv * second - uw) / Math.max(uu, 1e-9));
  return length(sub(add(a, scale(u, again)), add(c, scale(v, second))));
}

export function joined(ports: readonly Port[], standing: readonly Standing[], { lengths: [shortest, longest], steepest, clears, apart }: JoinRules): readonly Joint[] {
  const metres = ({ from, to }: Joint): number => length(sub(ports[from]!.at, ports[to]!.at));
  const pairs = ports.flatMap((_, from) => ports.slice(from + 1).map((__, index): Joint => ({ from, to: from + 1 + index }))).sort((one, other) => metres(one) - metres(other));
  const carried = ports.map(() => 0);
  return pairs.reduce<Joint[]>((laid, joint) => {
    const [one, other] = [ports[joint.from]!, ports[joint.to]!];
    const [rise, run] = [Math.abs(one.at[1] - other.at[1]), Math.hypot(one.at[0] - other.at[0], one.at[2] - other.at[2])];
    const suits = mayMeet(one.kind, other.kind) && one.host !== other.host && carried[joint.from]! < one.carries && carried[joint.to]! < other.carries
      && metres(joint) >= shortest && metres(joint) <= longest && rise <= run * steepest;
    if (!suits) return laid;
    const flat = ([x, y, z]: Vec3, isBall: boolean): Vec3 => [x, isBall ? y : 0, z];
    const passes = standing.every(({ at, radius, host, isBall = false }) => host === one.host || host === other.host || gapBetween(flat(one.at, isBall), flat(other.at, isBall), flat(at, isBall), flat(at, isBall)) > radius + clears);
    const isAlone = laid.every((each) => [each.from, each.to].some((end) => end === joint.from || end === joint.to) || gapBetween(one.at, other.at, ports[each.from]!.at, ports[each.to]!.at) > apart);
    if (!passes || !isAlone) return laid;
    carried[joint.from]! += 1;
    carried[joint.to]! += 1;
    return [...laid, joint];
  }, []);
}
