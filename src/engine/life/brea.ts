/** @central Brea: black liquid that reflects nothing. The Wendigo's well spreads from the ground, throws shadows to the sky and fades; its trail is laid stroke by stroke behind it and evaporates. As a human it leaves no trail. Everything becomes blots, a stretch of liquid from one point to the next with how wet it still is, which brea-pass.ts draws. */
import type { Restore } from '../math/restore.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { type Monster, MONSTER, riseShare, type Well } from './monster.ts';
import { onSurface, type Surface } from './surface.ts';

export const BREA = {
  wellRadius: 2.1,
  shadowMetres: 46,
  shadowsAfter: 0.8,
  shadowSeconds: 6.5,
  shadowsFadeAfter: 8.5,
  fadesAfter: 11.5,
  shadowsFadeSeconds: 5,
  fadeSeconds: 7,
  strokeMetres: 0.32,
  strokeRadius: 0.2,
  strokeSwells: 0.16,
  strokeSeconds: 26,
  spreadsInSeconds: 1.6,
  driesAfter: 0.2,
  vapourMetres: 1.5,
} as const;

interface Stroke {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly radii: readonly [from: number, to: number];
  readonly seed: number;
  readonly age: number;
}

export interface Blot {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly fromRadius: number;
  readonly toRadius: number;
  readonly wet: number;
  readonly smoke: number;
  readonly smokeMetres: number;
  readonly seed: number;
}

export interface BreaTrail {
  readonly step: (monster: Monster, ground: Surface, seconds: number) => void;
  readonly blots: () => readonly Blot[];
  readonly keep: () => Restore;
}

const share = (value: number, from: number, over: number): number => Math.max(0, Math.min(1, (value - from) / over));
const eased = (value: number): number => value * value * (3 - 2 * value);
const swell = (step: number): number => BREA.strokeRadius + BREA.strokeSwells * (0.5 + 0.5 * Math.sin(step * 1.9) * Math.sin(step * 0.63 + 1));

export function wellBlot({ ground, age }: Well): Blot | null {
  const wet = 1 - eased(share(age, BREA.fadesAfter, BREA.fadeSeconds));
  if (wet <= 0) return null;
  const spread = 1 - (1 - share(age, 0, MONSTER.spreadSeconds)) ** 3;
  const rising = eased(share(age, BREA.shadowsAfter, BREA.shadowSeconds));
  const radius = BREA.wellRadius * spread;
  return { from: ground, to: ground, fromRadius: radius, toRadius: radius, wet, smoke: rising * (1 - eased(share(age, BREA.shadowsFadeAfter, BREA.shadowsFadeSeconds))), smokeMetres: BREA.shadowMetres * rising, seed: 0.37 };
}

function strokeBlot({ from, to, radii, seed, age }: Stroke): Blot {
  const spread = 0.35 + 0.65 * eased(share(age, 0, BREA.spreadsInSeconds));
  const gone = share(age / BREA.strokeSeconds, BREA.driesAfter, 1 - BREA.driesAfter);
  return { from, to, fromRadius: radii[0] * spread, toRadius: radii[1] * spread, wet: 1 - gone, smoke: 0.55 * Math.sin(Math.PI * gone) ** 0.7, smokeMetres: BREA.vapourMetres * (0.5 + gone), seed };
}

const strokeBetween = (from: Vec3, to: Vec3, count: number): Stroke => ({ from, to, radii: [swell(count), swell(count + 1)], seed: (count * 0.618) % 1, age: 0 });

export function createBreaTrail(): BreaTrail {
  let strokes: readonly Stroke[] = [];
  let well: Well | null = null;
  let last: Vec3 | null = null;
  let laid = 0;
  return {
    step: (monster, ground, seconds) => {
      well = monster.well;
      strokes = strokes.map((stroke) => ({ ...stroke, age: stroke.age + seconds })).filter(({ age }) => age < BREA.strokeSeconds);
      if (riseShare(monster) < 1 || monster.form === 'human') {
        last = null;
        return;
      }
      const here = onSurface(ground, monster.at);
      const gone = last === null ? 0 : distanceBetween(last, here);
      if (last !== null && gone < BREA.strokeMetres) return;
      if (last !== null && gone < 2 * BREA.strokeMetres) strokes = [...strokes, strokeBetween(last, here, laid)];
      laid += 1;
      last = here;
    },
    blots: () => {
      const pool = well && wellBlot(well);
      return [...(pool ? [pool] : []), ...strokes.map(strokeBlot)];
    },
    keep: () => {
      const kept = { strokes, well, last, laid };
      return () => ({ strokes, well, last, laid } = kept);
    },
  };
}
