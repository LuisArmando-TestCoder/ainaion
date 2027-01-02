/** @central How much of the wings of every thrust the lens of the camera is in at this moment, told as meetings to the one lens (mappings/lens/residue.ts). A wing is where the shader draws it: the same shape, THROWN_SHEET, worked out from a strike and its age, so what is seen to fly into the face is what settles there. Water leaves drops; snow leaves snow and a little frost; where grass grows its blades stick; every other ground leaves its own dust. */
import { type Meeting, type Residue } from '../mappings/lens/index.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { mattersIn, type MatterName } from '../world/grounds.ts';
import { GROUND_THROWN } from '../world/ground-thrown.ts';
import { THROWN_SHEET, THROWN_WATER } from '../world/thrown-water.ts';
import { type Strike, THRUST } from './thrust.ts';
import { type Sheet, sheetOf } from './thrown.ts';

export const AT_LENS = { touches: [0.25, 1.5], reach: 9, rises: [0.2, 0.5, 0.8, 1], snowFrosts: 0.35 } as const;

function nearestOf(strike: Strike, { force }: Sheet, age: number, eye: Vec3): number {
  const { high, out, curls, foot, carried } = THROWN_SHEET;
  const { at, along, velocity, spread, pull, wings } = strike;
  const up = normalize(at);
  const ahead = scale(along, -1);
  const right = cross(ahead, up);
  const behind = sub(eye, at);
  const lies = add(at, scale(tangentPart(velocity, up), Math.min(THRUST.beat, Math.max(0, dot(behind, ahead) / Math.max(1e-3, dot(velocity, ahead))))));
  const sides = [[-1, wings.left], [1, wings.right]] as const;
  return Math.min(...sides.flatMap(([side, wing]) => AT_LENS.rises.map((rises) => {
    const climbs = Math.sqrt(2 * pull * high * force * wing * rises ** curls);
    const over = climbs * age - 0.5 * pull * age * age;
    if (over < 0) return Infinity;
    const aside = side * (0.5 * spread + out * Math.sqrt(force) * (foot + (1 - foot) * rises) * age);
    return distanceBetween(eye, add(add(lies, scale(velocity, carried * rises * age)), add(scale(right, aside), scale(up, over))));
  })));
}

function leftBy(name: MatterName, share: number, colour: Vec3): readonly Meeting[] {
  const as = (of: Residue, amount: number): readonly Meeting[] => (amount > 0 ? [{ of, amount: share * amount, colour }] : []);
  if (name === 'water') return as('water', 1);
  const { of, sward } = GROUND_THROWN[name];
  const bare = 1 - sward;
  return [...as('blades', sward), ...(of === 'snow' ? [...as('snow', bare), ...as('frost', bare * AT_LENS.snowFrosts)] : as('dust', bare))];
}

export function wingsAtLens(strikes: readonly Strike[], now: number, eye: Vec3): readonly Meeting[] {
  return strikes.filter(({ since, at }) => now - since < THROWN_WATER.seconds && distanceBetween(at, eye) < AT_LENS.reach).flatMap((strike) => {
    const sheet = sheetOf(strike);
    if (sheet.force < THROWN_WATER.faintest) return [];
    const met = sheet.thick * strike.share * Math.sqrt(sheet.force) * (1 - smoothstep(...AT_LENS.touches, nearestOf(strike, sheet, now - strike.since, eye)));
    return met > 0 ? mattersIn(strike.matter).flatMap(([name, share]) => leftBy(name, share * met, sheet.colour)) : [];
  });
}
