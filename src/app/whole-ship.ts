/** @central One great ship that is whole: its pieces for the picture, the light of its engines, the bodies that make it solid and the shape of its shadow, all from where it stands and how its engines run. One's own ship and those of other people are the same here. */
import type { CastingBody, PieceShown } from '../engine/gpu/index.ts';
import type { Puff } from '../engine/life/index.ts';
import { add, distanceBetween, placedBy, type Pose, riding, rotateByQuaternion, scale, sub, type Vec3 } from '../engine/math/index.ts';
import type { EngineRuns } from '../engine/net/index.ts';
import { capsule, type LedThing, MATTERS } from '../engine/physics/index.ts';
import { BROKEN_PIECES, GREAT_FLAMES, GREAT_PIECES, LEGS_PIECE } from '../engine/world/index.ts';

export const ENGINE_LIGHT = {
  jet: { idle: 0.5, cruise: 3.1, boost: 8.5, wide: 0.34 },
  power: { least: 0.12, spool: 0.5, throttle: 0.5, boost: 1.2, leap: 1.6 },
  legsFold: 2.6,
} as const;

export function enginePower({ spool, throttle, boost, leap }: EngineRuns): number {
  const { power } = ENGINE_LIGHT;
  return power.least + spool * power.spool + throttle * power.throttle + boost * power.boost + leap * power.leap;
}

export const legsAt = (pose: Pose, legs: number): Pose => ({ ...pose, at: add(pose.at, rotateByQuaternion(pose.turn, [0, ENGINE_LIGHT.legsFold * (1 - legs), 0])) });

export function engineLight(ship: Pose, { spool, throttle, boost, leap }: EngineRuns): readonly Puff[] {
  const { jet } = ENGINE_LIGHT;
  const back = rotateByQuaternion(ship.turn, [0, 0, -1]);
  const long = spool * (jet.idle + (jet.cruise - jet.idle) * throttle + (jet.boost - jet.cruise * throttle) * Math.max(boost, leap));
  return GREAT_FLAMES.flatMap(({ at, wide }, index): readonly Puff[] => {
    const nozzle = placedBy(ship, at);
    const reach = long * (0.6 + wide * 1.1);
    return [
      { kind: 'jet', at: add(nozzle, scale(back, reach)), along: scale(back, -reach), wide: jet.wide * (0.6 + wide * 2.2), strength: spool * (0.55 + 0.6 * throttle + 0.8 * boost), heat: 1, own: (index * 0.618) % 1 },
      { kind: 'glow', at: nozzle, wide: 0.7 + wide * 2.4, strength: 0.35 * spool * (1 + boost), heat: -1, own: 0 },
    ];
  });
}

export function wholeShip(ship: Pose, power: number, legs: number): readonly (PieceShown | undefined)[] {
  return GREAT_PIECES.map(({ mount }, index) => {
    const pose = riding(ship, mount);
    if (index === LEGS_PIECE) return legs <= 0 ? undefined : { pose: legsAt(pose, legs), tone: 1, heat: 0, power: 0, isPrinted: true };
    return { pose, tone: 1, heat: 0, power, isPrinted: index >= BROKEN_PIECES };
  });
}

export const wholeShade = (ship: Pose): CastingBody => GREAT_PIECES.flatMap(({ mount, solid, centre }) => {
  const pose = riding(ship, mount);
  return solid.map(({ from, to, radius }) => ({ from: placedBy(pose, sub(from, centre)), to: placedBy(pose, sub(to, centre)), fromRadius: radius * pose.size, toRadius: radius * pose.size }));
});

export const wholeSolids = (key: string, ship: Pose, near: Vec3, metres: number): readonly LedThing[] => GREAT_PIECES.flatMap(({ mount, solid, centre }, index): readonly LedThing[] => {
  const { at, turn, size } = riding(ship, mount);
  if (solid.length === 0 || distanceBetween(at, near) > metres) return [];
  const placed = (point: Vec3): Vec3 => scale(sub(point, centre), size);
  return [{ key: `${key}:${index}`, layer: 'bulk', matter: MATTERS.metal, at, turn, parts: solid.map(({ from, to, radius }) => capsule(placed(from), placed(to), radius * size)) }];
});
