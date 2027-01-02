/** @central What a joiner and a plasterer lay along a wall. A moulding is one profile drawn along a line: a skirting, a rail, a cornice, the nose of a stair. A bay is a rectangle that steps in and out towards its middle: a panel between its stiles, a coffer between its beams. A casing is a profile led round an opening. A post is an outline for the lathe, `curvedProfile` leads a smooth line through the few places of a rough one, `sidesFor` says how many sides a round thing needs to stray no further from round than one allows, and `thinned` takes out every place the line can do without. Each is told its measures and nothing of where it stands, and every corner says where it settles when its relief is lost from afar (corner-settles.wgsl.ts). */
import { add, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { SettlingCorner } from './raised.ts';

export type Profile = readonly (readonly [out: number, over: number])[];
type Four = readonly [SettlingCorner, SettlingCorner, SettlingCorner, SettlingCorner];

export interface Moulding {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly out: Vec3;
  readonly over: Vec3;
  readonly profile: Profile;
  readonly stays?: boolean;
}

const reliefOf = (profile: Profile): number => Math.max(...profile.map(([out]) => out));

const slopesOf = (profile: Profile): Profile => profile.slice(1).map(([out, over], nth) => {
  const [before, under] = profile[nth]!;
  const long = Math.max(1e-9, Math.hypot(out - before, over - under));
  return [(over - under) / long, (before - out) / long];
});

export function mouldingFaces({ from, to, out, over, profile, stays = false }: Moulding, lay: (corners: Four) => void, cap: (corners: readonly SettlingCorner[]) => void): void {
  const height = stays ? 0 : reliefOf(profile);
  const corner = (end: Vec3, [stands, up]: readonly [number, number], normal: Vec3): SettlingCorner => ({ at: add(end, add(scale(out, stands), scale(over, up))), normal, sinks: scale(out, -stands), rests: out, height });
  slopesOf(profile).forEach(([outward, upward], nth) => {
    const normal = add(scale(out, outward), scale(over, upward));
    const [one, other] = [profile[nth]!, profile[nth + 1]!];
    lay([corner(from, one, normal), corner(from, other, normal), corner(to, other, normal), corner(to, one, normal)]);
  });
  const along = normalize(sub(to, from));
  cap(profile.map((each) => corner(from, each, scale(along, -1))));
  cap(profile.map((each) => corner(to, each, along)));
}

export interface Bay {
  readonly corner: Vec3;
  readonly along: Vec3;
  readonly over: Vec3;
  readonly out: Vec3;
  readonly size: readonly [long: number, tall: number];
  readonly steps: Profile;
}

export type BayPart = 'foot' | 'end' | 'head' | 'start' | 'field';
const SIDES = ['foot', 'end', 'head', 'start'] as const satisfies readonly BayPart[];

export function bayFaces({ corner, along, over, out, size: [long, tall], steps }: Bay, lay: (corners: Four, part: BayPart, step: number) => void): void {
  const height = reliefOf(steps);
  const ringAt = ([stands, inset]: readonly [number, number]): readonly Vec3[] => ([[inset, inset], [long - inset, inset], [long - inset, tall - inset], [inset, tall - inset]] as const).map(([a, b]) => add(add(corner, scale(out, stands)), add(scale(along, a), scale(over, b))));
  const settling = (at: Vec3, normal: Vec3, stands: number): SettlingCorner => ({ at, normal, sinks: scale(out, -stands), rests: out, height });
  const rings = steps.map(ringAt);
  const inwards = [over, scale(along, -1), scale(over, -1), along];
  steps.slice(1).forEach(([stands, inset], nth) => {
    const [before, from] = steps[nth]!;
    SIDES.forEach((side, which) => {
      const normal = normalize(add(scale(out, inset - from), scale(inwards[which]!, before - stands)));
      const after = (which + 1) % SIDES.length;
      const [outer, inner] = [rings[nth]!, rings[nth + 1]!];
      lay([settling(outer[which]!, normal, before), settling(outer[after]!, normal, before), settling(inner[after]!, normal, stands), settling(inner[which]!, normal, stands)], side, nth);
    });
  });
  const [last] = steps[steps.length - 1]!;
  const [a, b, c, d] = rings[rings.length - 1]!.map((at) => settling(at, out, last)) as unknown as Four;
  lay([a, b, c, d], 'field', steps.length);
}

export function casingFaces(pathAt: (wider: number) => readonly Vec3[], out: Vec3, profile: Profile, lay: (corners: Four, nth: number) => void): void {
  const height = reliefOf(profile);
  const paths = profile.map(([, wider]) => pathAt(wider));
  slopesOf(profile).forEach(([outward, upward], step) => {
    const [inner, outer] = [paths[step]!, paths[step + 1]!];
    const [[low], [high]] = [profile[step]!, profile[step + 1]!];
    const broader = pathAt(profile[step]![1] + 1);
    inner.slice(1).forEach((_, nth) => {
      const normal = normalize(add(scale(out, outward), scale(normalize(sub(add(broader[nth]!, broader[nth + 1]!), add(inner[nth]!, inner[nth + 1]!))), upward)));
      const corner = (at: Vec3, stands: number): SettlingCorner => ({ at: add(at, scale(out, stands)), normal, sinks: scale(out, -stands), rests: out, height });
      lay([corner(inner[nth]!, low), corner(outer[nth]!, high), corner(outer[nth + 1]!, high), corner(inner[nth + 1]!, low)], nth);
    });
  });
}

const POST: Profile = [[1.15, 0], [1.15, 0.07], [0.6, 0.1], [0.85, 0.14], [0.5, 0.18], [1.05, 0.34], [0.5, 0.8], [0.8, 0.85], [0.55, 0.9], [0.8, 1]];
const KNOB: Profile = [[0.8, 1], [1.5, 1.015], [1.5, 1.03], [0.7, 1.045], [1.35, 1.085], [1.2, 1.13], [0.05, 1.155]];

export const postOutline = (tall: number, girth: number, hasKnob = false): Profile => [...POST, ...(hasKnob ? KNOB.slice(1) : [])].map(([wide, up]) => [wide * girth, up * tall]);

export const bayCount = (long: number, every: number): number => Math.max(1, Math.round(long / every));

export const sidesFor = (radius: number, strays: number, most: number): number => Math.min(most, Math.max(3, Math.ceil(Math.PI * Math.sqrt(radius / (2 * strays)))));

export function thinned(profile: Profile, most: number): Profile {
  const [first, last] = [profile[0]!, profile[profile.length - 1]!];
  const [out, over] = [last[0] - first[0], last[1] - first[1]];
  const long = Math.hypot(out, over);
  const awayOf = (at: Profile[number]): number => (long < 1e-9 ? Math.hypot(at[0] - first[0], at[1] - first[1]) : Math.abs((at[0] - first[0]) * over - (at[1] - first[1]) * out) / long);
  const aways = profile.map(awayOf);
  const far = aways.indexOf(Math.max(...aways));
  return aways[far]! <= most ? [first, last] : [...thinned(profile.slice(0, far + 1), most), ...thinned(profile.slice(far), most).slice(1)];
}

export function curvedProfile(profile: Profile, steps: number, least = 0.001): Profile {
  const at = (nth: number): readonly [number, number] => profile[Math.min(profile.length - 1, Math.max(0, nth))]!;
  const between = (a: number, b: number, c: number, d: number, share: number): number => b + 0.5 * share * (c - a + share * (2 * a - 5 * b + 4 * c - d + share * (3 * (b - c) + d - a)));
  return [...profile.slice(1).flatMap((_, nth) => Array.from({ length: steps }, (__, step): readonly [number, number] => {
    const [before, from, to, after] = [at(nth - 1), at(nth), at(nth + 1), at(nth + 2)];
    return [Math.max(least, between(before[0], from[0], to[0], after[0], step / steps)), between(before[1], from[1], to[1], after[1], step / steps)];
  })), profile[profile.length - 1]!];
}
