/** @central The small bodies of the jungle's plants, each grown once and set down many times: giant leaves spread like parasols, and funnels wind upward. A body for far away has few and wide leaves. The giants have an engine of their own in jungle-trees.ts. */
import { add, cross, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import type { JungleKind } from '../../world/roots/jungle.ts';
import type { GiantKind } from '../../world/roots/jungle-trees.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import { createBody, type PlantBody, ribbedAt, roundAt } from './plant-body.ts';

function parasol(isNear: boolean): PlantBody {
  const dice = diceOf(151, 3);
  const body = createBody();
  for (let index = 0; index < 5; index++) {
    const angle = index * 2.39996;
    const [out, tall, wide] = [0.5 + 0.75 * dice(), 0.8 + 1.1 * dice(), 0.62 + 0.55 * dice()];
    const along = isNear ? [0, 0.2, 0.4, 0.6, 0.8, 1] : [0, 0.5, 1];
    const points = along.map((share): Vec3 => roundAt(angle, out * share * share + 0.06, tall * share - (share === 0 ? 0.1 : 0)));
    body.tube(points, along.map((share) => 0.055 - 0.02 * share), isNear ? 6 : 3, (share) => ({ matter: 'fern', glow: 0.2 * share, sways: 0.25 * share }));
    const middle = points.at(-1)!;
    const shade = 1 - 0.03 * index;
    const normal = normalize(roundAt(angle, 0.42, 1));
    const right = normalize(cross(normal, [0, 0, 1]));
    const over = cross(right, normal);
    const rim = isNear ? 48 : 8;
    body.fan(middle, Array.from({ length: rim }, (_, at): Vec3 => {
      const turn = (at / rim) * 2 * Math.PI;
      const lobes = wide * (1 + (isNear ? 0.2 * (1 - Math.abs(ribbedAt(at))) ** 0.7 - 0.1 : 0) + 0.12 * Math.sin(turn * 5));
      return add(middle, add(add(scale(right, Math.cos(turn) * lobes), scale(over, Math.sin(turn) * lobes)), scale(normal, 0.2 * wide - 0.05 * Math.sin(turn * 5))));
    }), normal, { matter: 'leaf', glow: 0.75, shade, sways: 0.25 }, { matter: 'leaf', glow: 0.1, shade, sways: 0.35 });
  }
  return body.packed();
}

function funnel(isNear: boolean): PlantBody {
  const body = createBody();
  const steps = isNear ? 34 : 12;
  const angleAt = (share: number): number => share * 2.6 * 2 * Math.PI;
  const points = Array.from({ length: steps + 1 }, (_, step): Vec3 => {
    const share = step / steps;
    return roundAt(angleAt(share), 0.05 + 0.62 * share ** 1.2, 0.05 + 1.25 * share ** 0.75);
  });
  body.ribbon(points, (piece) => normalize(roundAt(angleAt(piece / steps), 1, 1.1)), (share) => 0.09 + 0.42 * share, (share) => ({ matter: 'petal', glow: 0.18 + 0.6 * share, sways: 0.12 * share }));
  body.tube([[0, -0.1, 0], [0, 0.5, 0]], [0.06, 0.03], 4, () => ({ matter: 'fern', glow: 0.1 }));
  return body.packed();
}

function spike(isNear: boolean): PlantBody {
  const dice = diceOf(173, 3);
  const body = createBody();
  for (let stem = 0; stem < 4; stem++) {
    const angle = stem * 2.39996;
    const [out, tall] = [0.12 + 0.32 * dice(), 0.7 + 0.75 * dice()];
    const at = (share: number): Vec3 => roundAt(angle, 0.05 + out * share * share, tall * share);
    body.tube([at(0), at(0.5), at(1)], [0.02, 0.016, 0.009], 3, (share) => ({ matter: 'fern', glow: 0.25 * share, sways: 0.45 * share }));
    const bracts = isNear ? 7 : 3;
    for (let bract = 0; bract < bracts; bract++) {
      const share = 0.45 + (0.55 * bract) / bracts;
      const turn = angle + (bract % 2) * Math.PI + 0.3 * bract;
      const way = normalize(roundAt(turn, 1, 0.8));
      body.leaf({ at: add(at(share), scale(way, 0.09)), along: way, normal: normalize(roundAt(turn, 0.4, 1)), long: 0.2 * (1.2 - 0.5 * share), wide: isNear ? 0.075 : 0.13, paint: { matter: 'petal', glow: 0.45, sways: 0.45 * share }, tipGlow: 1, isPointed: isNear });
    }
    const blade = normalize(roundAt(angle + 1, 0.55, 1));
    body.leaf({ at: scale(blade, 0.35), along: blade, normal: normalize(roundAt(angle + 1, 1, 0.6)), long: 0.75, wide: 0.15, paint: { matter: 'fern', sways: 0.2 }, tipGlow: 0.2, isPointed: isNear });
  }
  return body.packed();
}

const SMALL: Readonly<Record<Exclude<JungleKind, GiantKind>, (isNear: boolean) => PlantBody>> = { parasol, funnel, spike };

export const growSmallPlant = (kind: Exclude<JungleKind, GiantKind>, isNear: boolean): PlantBody => SMALL[kind](isNear);
