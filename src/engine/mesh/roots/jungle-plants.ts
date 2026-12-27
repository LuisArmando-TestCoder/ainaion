/** @central The small bodies of the jungle's plants, each grown once and set down many times: tree ferns arch over giant leaves, and funnels wind upward and fold when one comes near. A body for far away has few and wide leaves. The giants have an engine of their own in jungle-trees.ts. */
import { add, cross, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { JungleKind } from '../../world/roots/jungle.ts';
import type { GiantKind } from '../../world/roots/jungle-trees.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import { createBody, type PlantBody, ROUND, roundAt } from './plant-body.ts';

export const TREE_FERN = { tall: 4.6, fronds: 13, long: 3.3, pairs: 13, curls: 3, crown: { below: 0.7, rises: 0.75, girths: [0.14, 0.135, 0.115, 0.085, 0.045, 0.01], sheath: 0.1 } } as const;

function fern(isNear: boolean): PlantBody {
  const { tall, fronds, long, pairs, curls } = TREE_FERN;
  const dice = diceOf(131, 3);
  const body = createBody();
  const top: Vec3 = [0.35, tall, 0.1];
  const stem = Array.from({ length: 17 }, (_, piece): Vec3 => {
    const share = piece / 16;
    return [0.35 * share * share, tall * share - (piece === 0 ? 0.3 : 0), 0.1 * share];
  });
  body.tube(stem, stem.map((_, piece) => 0.2 - 0.06 * (piece / (stem.length - 1)) + (piece === 0 ? 0.08 : 0)), isNear ? 9 : 4, (share) => ({ matter: 'cane', shade: 0.6 + 0.4 * share }), isNear ? ROUND / 2 : ROUND * 1.5);
  const { below, girths, rises } = TREE_FERN.crown;
  const crown = girths.map((_, piece): Vec3 => [top[0], tall - below + (rises + below) * (piece / (girths.length - 1)), top[2]]);
  body.tube(crown, girths, isNear ? 6 : 3, (share) => ({ matter: 'fern', shade: 0.85 + 0.15 * share }));
  for (let frond = 0; frond < fronds; frond++) {
    const angle = frond * 2.39996;
    const [reach, lift] = [long * (0.8 + 0.35 * dice()), 0.9 + 0.8 * dice()];
    const along = (share: number): Vec3 => add(top, roundAt(angle, reach * share * (1 - 0.12 * share), lift * Math.sin(share * 2.1) - 1.55 * share * share));
    const side: Vec3 = [-Math.sin(angle), 0, Math.cos(angle)];
    const steps = isNear ? 10 : 4;
    body.ribbon(Array.from({ length: steps + 1 }, (_, step) => along(step / steps)), () => side, (share) => 0.06 * (1 - 0.7 * share) + 0.01 + TREE_FERN.crown.sheath * Math.max(0, 1 - share * 5), (share) => ({ matter: 'fern', glow: 0.25, sways: share * 0.8 }));
    const each = isNear ? pairs : 4;
    for (let pair = 0; pair < each; pair++) {
      const share = (pair + 0.8) / (each + 0.6);
      const from = along(share);
      const ahead = normalize(sub(along(Math.min(1, share + 0.05)), from));
      const pinna = 0.85 * Math.sin(Math.PI * (0.16 + 0.8 * share)) ** 0.8;
      for (const hand of [-1, 1]) {
        const way = normalize(add(add(scale(side, hand), scale(ahead, 0.45)), [0, -0.22, 0]));
        body.leaf({ at: add(from, scale(way, pinna / 2)), along: way, normal: normalize([0.15 * way[0], 1, 0.15 * way[2]]), long: pinna, wide: isNear ? 0.27 : 0.75, paint: { matter: 'fern', shade: 0.65 + 0.35 * share, sways: 0.2 + share * 0.6 }, tipGlow: 0.5 * share });
      }
    }
  }
  if (!isNear) return body.packed();
  for (let curl = 0; curl < curls; curl++) {
    const angle = curl * 2.1 + 0.6;
    const points = Array.from({ length: 17 }, (_, piece): Vec3 => {
      const share = piece / 16;
      if (share < 0.4) return add(top, roundAt(angle, 0.12 + share * 0.5, share * 2.4));
      const wound = (share - 0.4) / 0.6;
      const turn = wound * 9.5;
      const radius = 0.26 * (1 - 0.85 * wound);
      return add(top, roundAt(angle, 0.32 + 0.26 - radius * Math.cos(turn), 0.96 + radius * Math.sin(turn)));
    });
    body.tube(points, points.map((_, piece) => 0.045 * (1 - 0.6 * (piece / 16))), 4, (share) => ({ matter: 'fern', glow: share, sways: 0.3 }));
  }
  return body.packed();
}

function parasol(isNear: boolean): PlantBody {
  const dice = diceOf(151, 3);
  const body = createBody();
  for (let index = 0; index < 5; index++) {
    const angle = index * 2.39996;
    const [out, tall, wide] = [0.5 + 0.75 * dice(), 0.8 + 1.1 * dice(), 0.62 + 0.55 * dice()];
    const points = [0, 0.5, 1].map((share): Vec3 => roundAt(angle, out * share * share + 0.06, tall * share - (share === 0 ? 0.1 : 0)));
    body.tube(points, [0.055, 0.045, 0.035], isNear ? 4 : 3, (share) => ({ matter: 'fern', glow: 0.2 * share, sways: 0.25 * share }));
    const middle = points[2]!;
    const normal = normalize(roundAt(angle, 0.42, 1));
    const right = normalize(cross(normal, [0, 0, 1]));
    const over = cross(right, normal);
    const rim = isNear ? 22 : 9;
    body.fan(middle, Array.from({ length: rim }, (_, at): Vec3 => {
      const turn = (at / rim) * 2 * Math.PI;
      const lobes = wide * (1 + (isNear ? 0.16 * (at % 2) - 0.08 : 0) + 0.12 * Math.sin(turn * 5));
      return add(middle, add(add(scale(right, Math.cos(turn) * lobes), scale(over, Math.sin(turn) * lobes)), scale(normal, 0.2 * wide - 0.05 * Math.sin(turn * 5))));
    }), normal, { matter: 'leaf', glow: 0.75, sways: 0.25 }, { matter: 'leaf', glow: 0.1, sways: 0.35 });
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
      body.leaf({ at: add(at(share), scale(way, 0.09)), along: way, normal: normalize(roundAt(turn, 0.4, 1)), long: 0.2 * (1.2 - 0.5 * share), wide: isNear ? 0.075 : 0.13, paint: { matter: 'petal', glow: 0.45, sways: 0.45 * share }, tipGlow: 1 });
    }
    const blade = normalize(roundAt(angle + 1, 0.55, 1));
    body.leaf({ at: scale(blade, 0.35), along: blade, normal: normalize(roundAt(angle + 1, 1, 0.6)), long: 0.75, wide: 0.15, paint: { matter: 'fern', sways: 0.2 }, tipGlow: 0.2 });
  }
  return body.packed();
}

const SMALL: Readonly<Record<Exclude<JungleKind, GiantKind>, (isNear: boolean) => PlantBody>> = { fern, parasol, funnel, spike };

export const growSmallPlant = (kind: Exclude<JungleKind, GiantKind>, isNear: boolean): PlantBody => SMALL[kind](isNear);
