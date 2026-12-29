/** @central Everything of the wrecks and the great ship that is light or air: columns of smoke, flames where a piece lies on land, sparks, dust, the blast, the jets of the engines and the air that streams past. Each is a list of puffs worked out from the time alone, so nothing is remembered between pictures and slow motion glides. PLUME holds every number. */
import { add, anyPerpendicular, cross, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { type Fall, fallPlace, landsAt } from './wreck-fall.ts';

export const PUFF_KINDS = ['smoke', 'fire', 'spark', 'jet', 'dust', 'steam', 'glow', 'streak', 'vapour'] as const;
export type PuffKind = (typeof PUFF_KINDS)[number];

interface Puffed {
  readonly at: Vec3;
  readonly along?: Vec3;
  readonly wide: number;
  readonly strength: number;
  readonly heat: number;
  readonly own: number;
}

export type Puff = Puffed & ({ readonly kind: Exclude<PuffKind, 'dust'> } | { readonly kind: 'dust'; readonly colour: Vec3 });

export const PLUME = {
  most: 1400,
  column: { puffs: 54, seconds: 15, metres: 88, widens: [1.1, 8.5], drift: 1.5, sway: 1.6, veil: 0.62 },
  fire: { tongues: 7, tall: 2.6, wide: 0.95, spread: 1.5 },
  sparks: { count: 12, seconds: 2.6, metres: 7 },
  trail: { every: 0.085, seconds: 4.6, widens: [0.7, 3.6], burns: 0.55 },
  blast: { seconds: 11, puffs: 46, reach: 34, sparks: 70, flash: 0.55 },
  dust: { puffs: 16, seconds: 4.5, reach: 9, lastsLonger: 0.5 },
  smoulders: 0.14,
  burnsFully: 95,
  diesOver: 70,
} as const;

const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));
const share = (value: number): number => Math.max(0, Math.min(1, value));
const between = ([least, most]: readonly [number, number], at: number): number => least + (most - least) * at;
const chanceOf = (index: number, salt: number): number => {
  const mixed = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return mixed - Math.floor(mixed);
};

export function burning(age: number): number {
  if (age <= 0) return 0;
  return Math.min(1, age / 1.5) * (PLUME.smoulders + (1 - PLUME.smoulders) * (1 - share((age - PLUME.burnsFully) / PLUME.diesOver)));
}

export interface Blaze {
  readonly at: Vec3;
  readonly since: number;
  readonly size: number;
  readonly own: number;
  readonly wind: Vec3;
  readonly burns: boolean;
  readonly fuel: (age: number) => number;
}

const flat = (up: Vec3): readonly [Vec3, Vec3] => {
  const east = anyPerpendicular(up);
  return [east, cross(up, east)];
};

function smokeColumn({ at, since, own, wind, burns, fuel, size }: Blaze, now: number): readonly Puff[] {
  const { puffs, seconds, metres, widens, drift, sway, veil } = PLUME.column;
  const up = normalize(at);
  const [east, north] = flat(up);
  return Array.from({ length: puffs }, (_, index) => index).flatMap((index): readonly Puff[] => {
    const turn = now / seconds + (index + own) / puffs;
    const risen = turn - Math.floor(turn);
    const born = now - risen * seconds;
    const lit = fuel(born - since);
    if (born < since || lit <= 0) return [];
    const strong = 0.35 + 0.65 * lit;
    const life = Math.floor(turn) * puffs + index;
    const swing = own * 9 + risen * 5 + now * 0.12;
    const spread = risen * sway * 3 + 0.3;
    const side = add(scale(east, Math.sin(swing) * spread + (chanceOf(life, 1) - 0.5) * spread), scale(north, Math.cos(swing * 0.8) * spread + (chanceOf(life, 2) - 0.5) * spread));
    const height = metres * strong * risen ** 0.86 + 0.6;
    const centre = add(add(at, scale(up, height * size)), add(side, scale(wind, drift * risen * risen * seconds)));
    const faint = share(risen * 9) * (1 - risen) ** 0.9;
    return [{ kind: 'smoke', at: centre, wide: between(widens, risen ** 0.75) * size * (0.8 + 0.5 * chanceOf(life, 3)) * (0.6 + 0.4 * strong), strength: veil * faint * strong, heat: burns ? Math.max(0, 1 - risen * 13) * lit : 0, own: chanceOf(life, 4) }];
  });
}

function flames({ at, since, own, fuel, size }: Blaze, now: number): readonly Puff[] {
  const lit = fuel(now - since);
  if (lit <= 0) return [];
  const { tongues, tall, wide, spread } = PLUME.fire;
  const up = normalize(at);
  const [east, north] = flat(up);
  const grown = size * (0.3 + 0.7 * lit);
  const burningTongues = Array.from({ length: tongues }, (_, index): Puff => {
    const [angle, out] = [index * GOLDEN_TURN + own * 6, spread * grown * Math.sqrt(index / tongues)];
    const height = tall * grown * (1 - 0.5 * (index / tongues)) * (0.88 + 0.12 * Math.sin(now * 7 + index * 2.1));
    const foot = add(at, add(scale(east, Math.cos(angle) * out), scale(north, Math.sin(angle) * out)));
    return { kind: 'fire', at: add(foot, scale(up, height * 0.82)), along: scale(up, height), wide: wide * grown * (1 - 0.3 * (index / tongues)), strength: 0.4 + 0.6 * lit, heat: 1, own: chanceOf(index, own) };
  });
  const { count, seconds, metres } = PLUME.sparks;
  const sparks = Array.from({ length: count }, (_, index): Puff => {
    const turn = now / seconds + chanceOf(index, own + 3);
    const risen = turn - Math.floor(turn);
    const life = Math.floor(turn) * count + index;
    const out = (0.4 + 2.2 * risen) * grown;
    const angle = chanceOf(life, 6) * 2 * Math.PI + risen * 2;
    const centre = add(add(at, scale(up, metres * risen * grown)), add(scale(east, Math.cos(angle) * out), scale(north, Math.sin(angle) * out)));
    return { kind: 'spark', at: centre, wide: 0.035, strength: lit * (1 - risen), heat: 1 - risen * 0.6, own: chanceOf(life, 7) };
  });
  return [...burningTongues, ...sparks, { kind: 'glow', at: add(at, scale(up, 0.8 * grown)), wide: 5 * grown, strength: 0.32 * lit * (0.9 + 0.1 * Math.sin(now * 11 + own * 5)), heat: 1, own }];
}

export const blazePuffs = (blaze: Blaze, now: number): readonly Puff[] => [...smokeColumn(blaze, now), ...(blaze.burns ? flames(blaze, now) : [])];

export function fallPuffs(fall: Fall, own: number, onWater: boolean, now: number): readonly Puff[] {
  const { every, seconds, widens, burns } = PLUME.trail;
  const until = Math.min(now, landsAt(fall));
  const first = Math.max(0, Math.ceil((now - seconds - fall.starts) / every));
  const last = Math.floor((until - fall.starts) / every);
  const isDoused = onWater && now >= landsAt(fall);
  const trail: Puff[] = [];
  for (let step = first; step <= last; step++) {
    const born = fall.starts + step * every;
    const age = (now - born) / seconds;
    const at = fallPlace(fall, born);
    const kept = scale(normalize(at), age * 2.5);
    trail.push({ kind: 'smoke', at: add(at, kept), wide: between(widens, Math.sqrt(age)) * (0.75 + 0.5 * chanceOf(step, own)), strength: 0.5 * (1 - age) ** 1.4, heat: isDoused ? 0 : share(1 - (now - born) / burns), own: chanceOf(step, own + 1) });
  }
  if (now >= landsAt(fall)) return trail;
  const at = fallPlace(fall, now);
  return [...trail, { kind: 'glow', at, wide: 4.4, strength: 0.7, heat: 1, own }, { kind: 'glow', at, wide: 1.7, strength: 1, heat: 0.4, own }];
}

export function blastPuffs(at: Vec3, since: number, now: number): readonly Puff[] {
  const { seconds, puffs, reach, sparks, flash } = PLUME.blast;
  const age = now - since;
  if (age < 0 || age > seconds) return [];
  const outward = (index: number, salt: number): Vec3 => normalize([chanceOf(index, salt) - 0.5, chanceOf(index, salt + 1) - 0.5, chanceOf(index, salt + 2) - 0.5]);
  const swept = 1 - Math.exp(-age * 1.9);
  const cloud = Array.from({ length: puffs }, (_, index): Puff => {
    const far = reach * (0.25 + 0.75 * chanceOf(index, 11)) * swept;
    return { kind: 'smoke', at: add(at, scale(outward(index, 12), far)), wide: 3 + 9 * swept * (0.6 + 0.6 * chanceOf(index, 15)), strength: 0.75 * (1 - age / seconds) ** 1.3, heat: share(1 - age / (1.1 + chanceOf(index, 16))), own: chanceOf(index, 17) };
  });
  const flying = age > 3 ? [] : Array.from({ length: sparks }, (_, index): Puff => {
    const speed = 26 + 60 * chanceOf(index, 21);
    const toward = outward(index, 22);
    const place = add(add(at, scale(toward, (speed * (1 - Math.exp(-age * 0.9))) / 0.9)), scale(normalize(at), -4.9 * age * age));
    return { kind: 'spark', at: place, wide: 0.28, strength: (1 - age / 3) ** 1.5, heat: 1 - age / 4, own: chanceOf(index, 25) };
  });
  const light = Math.exp(-age / flash);
  return [...cloud, ...flying, { kind: 'glow', at, wide: 58, strength: 2.4 * light, heat: 0.3, own: 0 }, { kind: 'glow', at, wide: 17 + 22 * swept, strength: 5 * light, heat: 0.1, own: 0 }];
}

export function landingPuffs(at: Vec3, since: number, dustOf: () => Vec3 | null, now: number, size = 1): readonly Puff[] {
  const { puffs, seconds, reach, lastsLonger } = PLUME.dust;
  const age = (now - since) / (seconds * size ** lastsLonger);
  if (age < 0 || age > 1) return [];
  const up = normalize(at);
  const [east, north] = flat(up);
  const swept = 1 - Math.exp(-age * 5);
  const colour = dustOf();
  const matter = colour === null ? ({ kind: 'steam' } as const) : ({ kind: 'dust', colour } as const);
  return Array.from({ length: puffs }, (_, index): Puff => {
    const angle = index * GOLDEN_TURN;
    const out = reach * swept * (0.4 + 0.6 * chanceOf(index, 31));
    const rise = (colour === null ? 5 : 2.4) * swept * chanceOf(index, 32) * (1 - 0.5 * age);
    return { ...matter, at: add(add(at, scale(up, (rise + 0.5) * size)), scale(add(scale(east, Math.cos(angle) * out), scale(north, Math.sin(angle) * out)), size)), wide: (1.2 + 3.4 * swept) * size, strength: 0.7 * (1 - age) ** 1.5, heat: 0, own: chanceOf(index, 33) };
  });
}

export function sparksAlong(from: Vec3, to: Vec3, now: number, strength: number, count = 14): readonly Puff[] {
  return Array.from({ length: count }, (_, index): Puff => {
    const turn = now * 0.35 + index / count;
    const gone = turn - Math.floor(turn);
    const line = add(scale(from, 1 - gone), scale(to, gone));
    const up = normalize(line);
    const [east, north] = flat(up);
    const swirl = gone * 7 + index * GOLDEN_TURN;
    const away = 0.35 + 0.5 * Math.sin(gone * Math.PI);
    return { kind: 'spark', at: add(add(line, scale(up, 0.5 * Math.sin(gone * Math.PI))), add(scale(east, Math.cos(swirl) * away), scale(north, Math.sin(swirl) * away))), wide: 0.03, strength: strength * Math.sin(gone * Math.PI), heat: 0.7, own: chanceOf(index, 41) };
  });
}
