/** @central Shooting at the meteorites. The cannons lead the rock nearest to the ship's nose, bolts fly straight, a rock breaks after as many hits as its size asks for, and what it was made of streams to the ship and is handed over as atoms once it arrives. Rocks near the ship are looked up now and then and followed in between, so ten thousand of them cost next to nothing. */
import type { Puff } from '../life/index.ts';
import type { Capsule } from '../math/capsule.ts';
import { add, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { type Atoms, atomsIn } from '../matter/index.ts';
import { type FarRock, farRockAt, farRocks, GONE_WORDS, MOST_SHARDS, rockReach } from '../world/index.ts';

export const STAR_HUNT = {
  aims: { within: 1700, cone: 0.13, widerForSize: 1.2 },
  bolt: { metresPerSecond: 1500, seconds: 1.5, every: 0.13, long: 55, wide: 0.4, widerFar: 0.004, fatter: 1.25, farthest: 2.8, flashSeconds: 0.07 },
  strength: { least: 2, metresEach: 2.6 },
  burst: { seconds: 5, sparks: 34, clouds: 12, flash: 0.35 },
  shards: { count: 13, seconds: 9, fades: 2.5, share: [0.13, 0.36], speed: [0.35, 1.5] },
  stream: { waits: 0.5, seconds: 2.4, motes: 46, within: 5200 },
  looksAgainSeconds: 0.25,
  looksWithin: 3400,
  roomsWithin: 260,
  spark: 0.22,
} as const;

interface Bolt {
  readonly at: Vec3;
  readonly velocity: Vec3;
  readonly left: number;
}

interface Hit {
  readonly at: Vec3;
  readonly since: number;
}

export interface Broken {
  readonly rock: FarRock;
  readonly at: Vec3;
  readonly since: number;
  readonly atoms: Atoms;
}

export interface Followed {
  readonly rock: FarRock;
  readonly at: Vec3;
  readonly seconds: number;
}

export interface Gunner {
  readonly at: Vec3;
  readonly nose: Vec3;
  readonly velocity: Vec3;
  readonly muzzles: readonly Vec3[];
  readonly fires: boolean;
}

export interface HuntShown {
  readonly gone: Uint32Array;
  readonly shards: Float32Array;
  readonly shardCount: number;
}

export interface StarHunt {
  readonly step: (gunner: Gunner, worldSeconds: number, now: number, seconds: number) => void;
  readonly rest: (now: number) => void;
  readonly target: () => Followed | null;
  readonly nearest: () => Followed | null;
  readonly near: () => readonly Followed[];
  readonly shots: () => number;
  readonly struck: () => readonly Vec3[];
  readonly broken: () => readonly Broken[];
  readonly breaking: () => number;
  readonly gathered: () => readonly Broken[];
  readonly shown: (now: number) => HuntShown;
  readonly puffs: (now: number, blend: number, seconds: number, ship: Vec3) => readonly Puff[];
}

const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));
const chanceOf = (index: number, salt: number): number => {
  const mixed = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return mixed - Math.floor(mixed);
};
const share = (value: number): number => Math.max(0, Math.min(1, value));
const between = ([least, most]: readonly [number, number], at: number): number => least + (most - least) * at;
const outward = (index: number, salt: number): Vec3 => {
  const height = 1 - 2 * chanceOf(index, salt);
  const ring = Math.sqrt(1 - height * height);
  const turn = index * GOLDEN_TURN + salt;
  return [Math.cos(turn) * ring, height, Math.sin(turn) * ring];
};

export const hitsToBreak = (radius: number): number => Math.round(STAR_HUNT.strength.least + radius / STAR_HUNT.strength.metresEach);

const skinToward = ({ rock, at, seconds }: Followed, from: Vec3): number => rockReach(rock, seconds, sub(from, at));

export function firstStruck(from: Vec3, to: Vec3, near: readonly Followed[]): Followed | null {
  const path = sub(to, from);
  const metres = length(path);
  if (metres === 0) return null;
  const way = scale(path, 1 / metres);
  let [first, found]: [number, Followed | null] = [Infinity, null];
  for (const followed of near) {
    const toward = sub(followed.at, from);
    const along = dot(toward, way);
    const farthest = followed.rock.radius * STAR_HUNT.bolt.farthest;
    if (along < -farthest || along > metres + farthest || along >= first) continue;
    const nearest = add(from, scale(way, Math.max(0, Math.min(metres, along))));
    const away = distanceBetween(nearest, followed.at);
    if (away < farthest && (away < STAR_HUNT.bolt.wide || away < skinToward(followed, nearest) * STAR_HUNT.bolt.fatter)) [first, found] = [along, followed];
  }
  return found;
}

export function leadOn(from: Vec3, velocity: Vec3, at: Vec3): Vec3 {
  const flight = distanceBetween(from, at) / STAR_HUNT.bolt.metresPerSecond;
  return normalize(sub(sub(at, scale(velocity, flight)), from));
}

export function createStarHunt(rocks: readonly FarRock[] = farRocks()): StarHunt {
  const gone = new Uint32Array(GONE_WORDS);
  const shards = new Float32Array(MOST_SHARDS * 4);
  const damage = new Map<number, number>();
  let near: readonly Followed[] = [];
  let lookedAt = -Infinity;
  let target: Followed | null = null;
  let bolts: readonly Bolt[] = [];
  let hits: readonly Hit[] = [];
  let breaks: readonly Broken[] = [];
  let [struck, broken, gathered]: [readonly Vec3[], readonly Broken[], readonly Broken[]] = [[], [], []];
  let shots = 0;
  let flownAt: Vec3 = [0, 0, 0];
  let fired: readonly Hit[] = [];
  let reload = 0;
  const isGone = ({ number }: FarRock): boolean => ((gone[number >>> 5]! >>> (number & 31)) & 1) === 1;

  const follow = ({ at }: Gunner, worldSeconds: number, now: number): void => {
    if (now - lookedAt >= STAR_HUNT.looksAgainSeconds) {
      lookedAt = now;
      near = rocks.flatMap((rock) => {
        if (isGone(rock)) return [];
        const place = farRockAt(rock, worldSeconds);
        return distanceBetween(place, at) < STAR_HUNT.looksWithin ? [{ rock, at: place, seconds: worldSeconds }] : [];
      });
      return;
    }
    near = near.flatMap(({ rock }) => (isGone(rock) ? [] : [{ rock, at: farRockAt(rock, worldSeconds), seconds: worldSeconds }]));
  };

  const aim = ({ at, nose }: Gunner): Followed | null => {
    let [best, found]: [number, Followed | null] = [1, null];
    for (const followed of near) {
      const toward = sub(followed.at, at);
      const metres = length(toward);
      if (metres > STAR_HUNT.aims.within) continue;
      const off = Math.acos(Math.min(1, Math.max(-1, dot(toward, nose) / metres)));
      const wide = STAR_HUNT.aims.cone + (STAR_HUNT.aims.widerForSize * followed.rock.radius) / metres;
      const score = off / wide + (metres / STAR_HUNT.aims.within) * 0.6 - (followed.rock.number === target?.rock.number ? 0.15 : 0);
      if (off < wide && score < best) [best, found] = [score, followed];
    }
    return found;
  };

  const strike = ({ rock, at }: Followed, now: number): void => {
    const taken = (damage.get(rock.number) ?? 0) + 1;
    damage.set(rock.number, taken);
    if (taken < hitsToBreak(rock.radius) || isGone(rock)) return;
    gone[rock.number >>> 5]! |= 1 << (rock.number & 31);
    damage.delete(rock.number);
    const piece: Broken = { rock, at, since: now, atoms: atomsIn(rock.kind, rock.radius) };
    breaks = [...breaks, piece];
    broken = [...broken, piece];
  };

  const settle = (now: number): void => {
    const { waits, seconds } = STAR_HUNT.stream;
    gathered = breaks.filter(({ since }) => now >= since + waits + seconds && now - since - waits - seconds < 1 && !arrived.has(since + waits));
    gathered.forEach(({ since }) => arrived.add(since + waits));
    breaks = breaks.filter(({ since }) => now - since < STAR_HUNT.shards.seconds);
    fired = fired.filter(({ since }) => now - since < STAR_HUNT.bolt.flashSeconds);
    hits = hits.filter(({ since }) => now - since < STAR_HUNT.spark);
  };
  const arrived = new Set<number>();

  return {
    step: (gunner, worldSeconds, now, seconds) => {
      [struck, broken, shots] = [[], [], 0];
      flownAt = gunner.at;
      follow(gunner, worldSeconds, now);
      target = aim(gunner);
      bolts = bolts.flatMap((bolt): readonly Bolt[] => {
        const to = add(bolt.at, scale(bolt.velocity, seconds));
        const found = firstStruck(bolt.at, to, near);
        if (!found) return bolt.left > seconds ? [{ ...bolt, at: to, left: bolt.left - seconds }] : [];
        const skin = add(found.at, scale(normalize(sub(bolt.at, found.at)), skinToward(found, bolt.at)));
        struck = [...struck, skin];
        hits = [...hits, { at: skin, since: now }];
        strike(found, now);
        return [];
      });
      reload = Math.max(0, reload - seconds);
      if (gunner.fires && reload === 0) {
        const ahead = add(gunner.at, scale(gunner.nose, STAR_HUNT.aims.within / 2));
        bolts = [...bolts, ...gunner.muzzles.map((from): Bolt => {
          const way = target ? leadOn(from, gunner.velocity, target.at) : normalize(sub(ahead, from));
          return { at: from, velocity: add(scale(way, STAR_HUNT.bolt.metresPerSecond), gunner.velocity), left: STAR_HUNT.bolt.seconds };
        })];
        fired = [...fired, ...gunner.muzzles.map((at) => ({ at, since: now }))];
        [reload, shots] = [STAR_HUNT.bolt.every, gunner.muzzles.length];
      }
      settle(now);
    },
    rest: (now) => {
      [struck, broken, shots, near, target, bolts, lookedAt] = [[], [], 0, [], null, [], -Infinity];
      settle(now);
    },
    target: () => target,
    nearest: () => near.reduce<Followed | null>((best, followed) => (!best || distanceBetween(followed.at, flownAt) < distanceBetween(best.at, flownAt) ? followed : best), null),
    near: () => near,
    shots: () => shots,
    struck: () => struck,
    broken: () => broken,
    breaking: () => breaks.length,
    gathered: () => gathered,
    shown: (now) => {
      const { count, seconds, fades, share: sizes, speed } = STAR_HUNT.shards;
      let shardCount = 0;
      for (const { rock, at, since } of breaks) {
        const age = now - since;
        const size = rock.radius * share((seconds - age) / fades);
        for (let index = 0; index < count && shardCount < MOST_SHARDS && age >= 0; index++) {
          const far = rock.radius * (0.35 + between(speed, chanceOf(index, rock.number)) * 0.9 * (1 - Math.exp(-age * 0.55)) * 2.2);
          shards.set([...add(at, scale(outward(index, rock.number % 97), far)), size * between(sizes, chanceOf(index, rock.number + 1) ** 2)], shardCount * 4);
          shardCount++;
        }
      }
      return { gone, shards, shardCount };
    },
    puffs: (now, blend, seconds, ship) => {
      const { long, wide } = STAR_HUNT.bolt;
      const late = (1 - blend) * seconds;
      const flying = bolts.map(({ at, velocity }, index): Puff => ({ kind: 'streak', at: add(sub(at, scale(velocity, late)), scale(normalize(velocity), long)), along: scale(normalize(velocity), long), wide: wide + STAR_HUNT.bolt.widerFar * distanceBetween(at, ship), strength: 16, heat: -1, own: chanceOf(index, 3) }));
      const flashes = hits.map(({ at, since }): Puff => ({ kind: 'glow', at, wide: 5, strength: 1.6 * Math.max(0, 1 - (now - since) / STAR_HUNT.spark), heat: 0.4, own: 0 }));
      const muzzles = fired.map(({ at, since }): Puff => ({ kind: 'glow', at, wide: 1.7, strength: 3 * Math.max(0, 1 - (now - since) / STAR_HUNT.bolt.flashSeconds), heat: 0, own: 0 }));
      return [...flying, ...muzzles, ...flashes, ...breaks.flatMap((piece) => [...burst(piece, now), ...stream(piece, now, ship)])];
    },
  };
}

function burst({ rock, at, since }: Broken, now: number): readonly Puff[] {
  const { seconds, sparks, clouds, flash } = STAR_HUNT.burst;
  const age = now - since;
  if (age < 0 || age > seconds) return [];
  const swept = 1 - Math.exp(-age * 1.6);
  const light = Math.exp(-age / flash);
  const size = rock.radius;
  const dust = Array.from({ length: clouds }, (_, index): Puff => ({ kind: 'steam', at: add(at, scale(outward(index, 5), size * 2.4 * swept * (0.3 + 0.7 * chanceOf(index, 8)))), wide: size * (0.6 + 1.7 * swept), strength: 0.42 * (1 - age / seconds) ** 1.6, heat: 0, own: chanceOf(index, rock.number) }));
  const flying = age > 1.8 ? [] : Array.from({ length: sparks }, (_, index): Puff => {
    const way = outward(index, 9);
    const speed = size * (3 + 9 * chanceOf(index, 10));
    return { kind: 'streak', at: add(at, scale(way, size * 0.6 + speed * (1 - Math.exp(-age * 1.5)))), along: scale(way, size * 0.5 * (1 - age / 1.8)), wide: 0.035 * size, strength: 5 * (1 - age / 1.8) ** 2, heat: 1, own: chanceOf(index, 12) };
  });
  return [...dust, ...flying, { kind: 'glow', at, wide: size * 7, strength: 2.2 * light, heat: 0.5, own: 0 }, { kind: 'glow', at, wide: size * 2.6, strength: 5 * light, heat: 0.2, own: 0 }];
}

function stream({ rock, at, since }: Broken, now: number, ship: Vec3): readonly Puff[] {
  const { waits, seconds, motes, within } = STAR_HUNT.stream;
  const age = now - since - waits;
  if (age < 0 || age > seconds || distanceBetween(at, ship) > within) return [];
  return Array.from({ length: motes }, (_, index): Puff | null => {
    const leaves = 0.45 * chanceOf(index, 41);
    const gone = (age / seconds - leaves) / (1 - 0.45);
    if (gone <= 0 || gone >= 1) return null;
    const flown = gone * gone * (3 - 2 * gone);
    const loose = add(at, scale(outward(index, rock.number % 89), rock.radius * (1 + 1.4 * Math.sqrt(gone)) * (1 - flown)));
    const place = add(scale(loose, 1 - flown), scale(ship, flown));
    const far = distanceBetween(place, ship);
    return { kind: 'glow', at: place, wide: 0.5 + Math.min(3, far * 0.012), strength: 1.5 * Math.sin(Math.PI * gone), heat: index % 3 === 0 ? 0.6 : -1, own: 0 };
  }).filter((mote) => mote !== null);
}

export const asRoomFor = (ship: Vec3) => (followed: Followed): Capsule => ({ from: followed.at, to: followed.at, radius: skinToward(followed, ship) });
