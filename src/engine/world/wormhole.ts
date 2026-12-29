/** @central The round mouths of wormholes and how light travels through them, after James, von Tunzelmann, Franklin and Thorne, "Visualizing Interstellar's Wormhole" (2015). Space around a mouth is their three-parameter shape: a throat of one radius, a tunnel of some length, and a flare whose width says how strongly light is bent outside. A ray keeps its impact `b`, its closest distance to the middle in radii: below 1 it falls through to the other world, above 1 it swings around and stays, and close to 1 it circles many times, so the rim holds the whole of both worlds over and over. `bendingTable` measures the flare's part once, by stepping along the true path; the tunnel's part is exact. Those copies never end, but a screen does: `finestSeen` tells how near the rim a pixel can still tell them apart, and closer than that no ray is followed any further. Whoever looks away from the mouth sees the land unbent: the bending fades to nothing before the view is square to it, also right beside the ball and when looking out of it. The two mouths are one ball glued to another as in a mirror, `gluing`, so what goes in on one side comes out facing outward. The tunnel and the flare draw in when anybody comes near (`reachOf`), until at the surface the mouth is a plain opening: that is where being and camera step across, and nothing jumps. When the being is close and the eye looks in after him, `straightness` turns the bent picture into what a flat door would show, so the half of him beyond stands exactly where the half on this side ends. Around that clear middle both worlds go on bending in one ring, `ringTurn`: a ray that passes just inside the rim at `b` and one that passes just outside at `1 / b` are a mirrored pair and turn by the same angle, the first outward into the world beyond, the second inward around the ball, so one world is drawn in where the other is pressed out. Somebody who looks through his own eyes needs no opening: at the surface the ball covers exactly the half of the view that looks in, so the second world stands wherever he looks through it and his own wherever he looks out, one step before the crossing as well as one step after; all it takes is that everything he sees through it is straight by then (`straightForOwnEyes`), whichever way he looks. The ring leaves the picture together with the rim as the eye steps through (`ringShown`). The straightening comes early for an eye that follows him in, and only at the last step for an eye that watches from the side, so a ball he merely walks past stays a ball. */
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { inPortal, metresAwayFrom, portalOn, type Portal } from './portal.ts';

export const WORMHOLE = {
  radius: 1.9,
  middleAbove: 1.25,
  doorWidth: 2.4,
  tunnel: 0.45,
  flare: 0.1,
  drawnInWithin: 0.25,
  wholeBeyond: 4,
  bendsUntil: 2.2,
  bendsLessFrom: 1.5,
  facesFully: 0.5,
  mostTurnPerPixel: Math.PI / 2,
  ringLine: [4, 4, 4],
  ringGlow: [0.36, 0.36, 0.36],
} as const;

export const BENDING = { rows: 256, steps: 320, farthest: 400, finest: 1e-4 } as const;

const DOOR = { width: WORMHOLE.doorWidth, height: 2 * (WORMHOLE.middleAbove + 0.25) } as const;

export function mouthOn(ground: Vec3, toward: Vec3): Portal {
  return { ...portalOn(ground, toward, DOOR), mouth: WORMHOLE.radius };
}

export function mouthLike(kept: Pick<Portal, 'origin' | 'right' | 'up' | 'normal'>): Portal {
  return { ...kept, ...DOOR, mouth: WORMHOLE.radius };
}

function radiusAlong(metres: number, flare: number): number {
  const x = (2 * metres) / (Math.PI * flare);
  return 1 + flare * (x * Math.atan(x) - 0.5 * Math.log(1 + x * x));
}

function closestApproach(impact: number, flare: number): number {
  let [low, high] = [0, impact + 10 * flare];
  for (let step = 0; step < 60; step++) {
    const middle = (low + high) / 2;
    if (radiusAlong(middle, flare) < impact) low = middle;
    else high = middle;
  }
  return high;
}

function angleSwept(impact: number, from: number, flare: number, finest: number): number {
  const { steps, farthest } = BENDING;
  const span = Math.log(farthest / finest + 1);
  let angle = 0;
  for (let step = 0; step < steps; step++) {
    const [near, far] = [step, step + 1].map((edge) => finest * Math.expm1((span * edge) / steps)) as [number, number];
    const isTurning = from > 0;
    const middle = isTurning ? ((Math.sqrt(near) + Math.sqrt(far)) / 2) ** 2 : (near + far) / 2;
    const r = radiusAlong(from + middle, flare);
    const inward = Math.sqrt(Math.max(1 - (impact * impact) / (r * r), 1e-14));
    const width = isTurning ? 2 * Math.sqrt(middle) * (Math.sqrt(far) - Math.sqrt(near)) : far - near;
    angle += (impact * width) / (r * r * inward);
  }
  return angle + impact / (from + farthest);
}

const steepness = (row: number): number => ((row + 0.5) / BENDING.rows) ** 3;

export const rowOf = (impact: number): number => {
  const steep = Math.sqrt(Math.abs(1 - (impact < 1 ? impact * impact : 1 / (impact * impact))));
  return Math.cbrt(steep) * BENDING.rows - 0.5;
};

export function bendingTable(flare: number = WORMHOLE.flare): Float32Array<ArrayBuffer> {
  const table = new Float32Array(BENDING.rows * 2);
  for (let row = 0; row < BENDING.rows; row++) {
    const steep = steepness(row);
    const falls = Math.sqrt(1 - steep * steep);
    const passes = 1 / falls;
    const finest = Math.max(BENDING.finest * steep, 1e-9);
    table[row * 2] = 2 * (angleSwept(falls, 0, flare, finest) - Math.asin(falls));
    table[row * 2 + 1] = 2 * angleSwept(passes, closestApproach(passes, flare), flare, finest) - Math.PI;
  }
  return table;
}

function tableAt(table: Float32Array, impact: number, column: 0 | 1): number {
  const place = Math.min(BENDING.rows - 1, Math.max(0, rowOf(impact)));
  const row = Math.min(BENDING.rows - 2, Math.floor(place));
  const [here, next] = [table[row * 2 + column]!, table[row * 2 + 2 + column]!];
  return here + (next - here) * (place - row);
}

export function finestSeen(pixel: number): number {
  const circling = (pixel * Math.PI * Math.sqrt(WORMHOLE.flare)) / 4 / WORMHOLE.mostTurnPerPixel;
  const slanting = ((pixel * WORMHOLE.tunnel) / Math.sqrt(8) / WORMHOLE.mostTurnPerPixel) ** (2 / 3);
  return Math.min(0.5, circling + slanting);
}

export interface Bent {
  readonly isThrough: boolean;
  readonly place: number;
  readonly turn: number;
}

export function bentAt(table: Float32Array, angle: number, away: number, reach: number, finest = 0): Bent {
  const aimed = Math.max(away, 1) * Math.sin(angle);
  const impact = aimed < 1 ? Math.min(aimed, 1 - finest) : Math.max(aimed, 1 + finest);
  if (aimed < 1) {
    const meets = Math.asin(impact);
    const place = meets - angle + reach * (WORMHOLE.tunnel * Math.tan(meets) + tableAt(table, impact, 0));
    return { isThrough: true, place, turn: place + meets };
  }
  const fades = 1 - smoothstep(WORMHOLE.bendsLessFrom, WORMHOLE.bendsUntil, impact);
  const faces = smoothstep(0, WORMHOLE.facesFully, Math.cos(angle));
  return { isThrough: false, place: 0, turn: reach * fades * faces * tableAt(table, impact, 1) };
}

export function smallness(table: Float32Array, away: number, reach: number): { readonly turns: number; readonly shifts: number } {
  const little = 0.02 / Math.max(away, 1);
  const { place, turn } = bentAt(table, little, away, reach);
  return { turns: turn / little, shifts: place / little };
}

export function reachOf(nearestMetres: number): number {
  return smoothstep(WORMHOLE.drawnInWithin, WORMHOLE.wholeBeyond, nearestMetres);
}

export const STRAIGHT = { within: 0.15, bentFrom: 2.2, bentFromAside: 0.6, aside: 0.5, behind: 0.85, onceBeyond: 0.05, edgeOn: 0.3 } as const;

export function straightness(door: Portal, eye: Vec3, being: Vec3 | 'beyond'): number {
  const [across, above, ahead] = inPortal(door, eye);
  if (ahead <= 0) return 0;
  const facing = ahead / Math.hypot(across, above, ahead);
  if (being === 'beyond') return smoothstep(0, STRAIGHT.onceBeyond, (ahead + (door.mouth ?? 0)) / Math.hypot(across, above, ahead + (door.mouth ?? 0)));
  const follows = smoothstep(STRAIGHT.aside, STRAIGHT.behind, facing);
  const bentFrom = STRAIGHT.bentFromAside + (STRAIGHT.bentFrom - STRAIGHT.bentFromAside) * follows;
  return smoothstep(0, STRAIGHT.edgeOn, facing) * (1 - smoothstep(STRAIGHT.within, bentFrom, metresAwayFrom(door, being)));
}

export const RING = { width: 0.5, turnsAtRim: 1.9, leavesBelow: 0.35 } as const;

export function ringTurn(impact: number, width: number = RING.width): number {
  const fromRim = Math.min(Math.abs(Math.log(impact)) / width, 1);
  return RING.turnsAtRim * (1 - fromRim) ** 3;
}

export function ringShown(straight: number, radiiAway: number): number {
  return straight * smoothstep(0, RING.leavesBelow, radiiAway - 1);
}

export const MOUTH_OPENS = { from: 0.05, until: 3.2, nearFirst: 0.15, doneBefore: 0.4 } as const;

export function openingAt(beyondMetres: number, eyeMetres: number): number {
  return Math.max(smoothstep(MOUTH_OPENS.from, MOUTH_OPENS.until, beyondMetres), 1 - smoothstep(MOUTH_OPENS.doneBefore, 2 * MOUTH_OPENS.doneBefore + 0.4, eyeMetres));
}

export const OWN_EYES = { straightWithin: 0.3, bentFrom: 1.4 } as const;

export function straightForOwnEyes(eyeMetres: number): number {
  return 1 - smoothstep(OWN_EYES.straightWithin, OWN_EYES.bentFrom, eyeMetres);
}

export function nearOpened(opening: number): number {
  return smoothstep(0, MOUTH_OPENS.nearFirst, opening);
}

export type GlobeSide = 'near' | 'far';

export type Gluing = (direction: Vec3) => Vec3;

export function gluing(entry: Portal, exit: Portal): Gluing {
  return (direction) => add(scale(exit.right, -dot(direction, entry.right)), add(scale(exit.up, dot(direction, entry.up)), scale(exit.normal, dot(direction, entry.normal))));
}

export interface FarLook {
  readonly eye: Vec3;
  readonly forward: Vec3;
  readonly turns: number;
}

export const LOOKS_NO_FARTHER_ASIDE = 0.7;

export function farLook(table: Float32Array, entry: Portal, exit: Portal, radius: number, eye: Vec3, forward: Vec3, reach: number): FarLook {
  const glued = gluing(entry, exit);
  const offset = sub(eye, entry.origin);
  const metres = Math.sqrt(dot(offset, offset));
  const outward = normalize(offset);
  const away = Math.max(1, metres / radius);
  const { turns, shifts } = smallness(table, away, reach);
  const aside = add(forward, scale(outward, -dot(forward, outward)));
  const sine = Math.sqrt(dot(aside, aside));
  const angle = Math.min(Math.atan2(sine, -dot(forward, outward)), Math.asin(LOOKS_NO_FARTHER_ASIDE / away));
  const { turn } = bentAt(table, angle, away, reach);
  const axis = glued(outward);
  const across = sine > 1e-6 ? glued(scale(aside, 1 / sine)) : normalize(cross(axis, exit.up));
  return {
    eye: add(exit.origin, scale(axis, radius * Math.max(0.3, 1 - shifts / turns))),
    forward: normalize(add(scale(axis, Math.cos(turn)), scale(across, Math.sin(turn)))),
    turns,
  };
}
