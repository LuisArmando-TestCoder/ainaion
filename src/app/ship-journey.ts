/** @central The journey of the two ships as it is played: it lets them collide, throws their pieces onto free ground, keeps every piece where it lies, flies or is mounted, lets the ship begin where the being wakes the first of them, and carries the story forward when the being does what it asks for. The rules of the story live in src/game/ship-story.ts, the free ground in world/landing-ground.ts; this ties them to the world being played. */
import { type CastingBody, type PieceShown } from '../engine/gpu/index.ts';
import { beginCollision, beginFall, type Blaze, blastPuffs, blazePuffs, flamesOfBlaze, burning, type Collision, collidingShips, type Fall, fallPose, fallPuffs, landingPuffs, landsAt, lowestOf, meetsAt, type Puff, shipAxes, type ShownShip, sparksAlong, towardMount } from '../engine/life/index.ts';
import { type AtHand, gained, lacks, type Need, nextNeed, type Story, STORY, turned, untoldStory } from '../game/ship-story.ts';
import { add, anyPerpendicular, distanceBetween, dot, facingTurn, joined, normalize, placedBy, type Pose, riding, rotateAround, rotateByQuaternion, scale, sub, turnAbout, type Vec3 } from '../engine/math/index.ts';
import type { fire } from '../engine/mappings/index.ts';
import { capsule, type LedThing, MATTERS } from '../engine/physics/index.ts';
import { BROKEN_PIECES, CORE_PIECE, GREAT_PIECES, GREAT_SHIP, groundNormal, type Landing, landingAt, landingPoint, landingsNear, type LandingWish, type LandingWorld, LEGS_PIECE, PLANET, ringAround } from '../engine/world/index.ts';
import { legsAt } from './whole-ship.ts';

export const JOURNEY = {
  wishes: [
    { open: { room: 10, metres: [30, 60], apart: 0, mayFloat: false }, part: { room: 4, metres: [18, 82], apart: 17, mayFloat: true } },
    { open: { room: 10, metres: [12, 100], apart: 0, mayFloat: false }, part: { room: 4, metres: [12, 100], apart: 11, mayFloat: true } },
    { open: { room: 7, metres: [8, 100], apart: 0, mayFloat: false }, part: { room: 3, metres: [8, 100], apart: 7, mayFloat: true } },
  ],
  siteRoom: 10,
  siteRings: { step: 6, most: 160, bearings: 14 },
  siteApart: 14,
  threads: 0.35,
  tilt: 0.32,
  sinks: 0.22,
  bobMetres: 0.16,
  shipFaces: 0.9,
  trailFrom: 1.6,
  trailMetres: 8,
  trailHidesWithin: 7,
  looksAgainSeconds: 2.5,
  wreckHeat: { fades: 55, least: 0.22 },
  windEase: 0.25,
  windMost: 2.2,
  shadowsWithin: 150,
  solidWithin: 40,
  stoneTopBelow: 1.3,
  sweepShare: 0.75,
} as const;

export type PieceState =
  | { readonly kind: 'gone' }
  | { readonly kind: 'fallen'; readonly fall: Fall; readonly landing: Landing }
  | { readonly kind: 'carried'; readonly from: Pose; readonly starts: number; readonly seconds: number; readonly lift: number; readonly burnt: Blaze | null }
  | { readonly kind: 'mounted'; readonly since: number };

export type ShipEventKind = 'blast' | 'lands' | 'splashes' | 'wakes' | 'mounts' | 'gathers' | 'forges' | 'whole' | 'fires' | 'strikes' | 'breaks' | 'leaps';
export interface ShipEvent {
  readonly kind: ShipEventKind;
  readonly at: Vec3;
}

export interface JourneyWorld {
  readonly landing: LandingWorld;
  readonly isOnSand: () => boolean;
  readonly dustAt: (position: Vec3) => Vec3;
  readonly touchesStone: (direction: Vec3, metres: number) => boolean;
  readonly isWading: (position: Vec3) => boolean;
  readonly nearestOf: (need: Exclude<Need, 'part'>, from: Vec3) => Vec3 | null;
  readonly chance: () => number;
}

export interface Hands {
  readonly at: Vec3;
  readonly forward: Vec3;
  readonly isUsing: boolean;
  readonly scooped: boolean;
  readonly mayAct: boolean;
  readonly wind: Vec3;
}

type Carried = Extract<PieceState, { readonly kind: 'carried' }>;
export type PieceRecord = Exclude<PieceState, Carried> | (Carried & { readonly burnt: null });

export interface JourneyRecord {
  readonly story: Story;
  readonly landings: readonly Landing[];
  readonly pieces: readonly PieceRecord[];
  readonly site: Pose;
}

export interface ShipJourney {
  readonly record: () => JourneyRecord | null;
  readonly resume: (record: JourneyRecord) => void;
  readonly story: () => Story;
  readonly step: (hands: Hands, now: number, seconds: number) => void;
  readonly collide: (ships: readonly ShownShip[], viewer: Vec3, now: number) => boolean;
  readonly strays: (now: number) => readonly ShownShip[];
  readonly atHand: () => AtHand | undefined;
  readonly events: () => readonly ShipEvent[];
  readonly completeAt: (landing: Landing, viewer: Vec3, now: number) => void;
  readonly site: () => Pose;
  readonly meetingAt: () => Vec3 | null;
  readonly toward: () => Vec3 | null;
  readonly wreckAt: () => Vec3 | null;
  readonly lying: () => readonly Vec3[];
  readonly fires: () => readonly Vec3[];
  readonly flames: (now: number) => readonly fire.Flame[];
  readonly pieces: (now: number, ship: Pose, power: number, legs: number, opened?: number) => readonly (PieceShown | undefined)[];
  readonly puffs: (now: number, ship: Pose) => readonly Puff[];
  readonly casting: (now: number, ship: Pose, eye: Vec3) => readonly CastingBody[];
  readonly solids: (now: number, near: Vec3, ship: Pose) => readonly LedThing[];
  readonly topAt: (direction: Vec3) => number;
}

const GONE: PieceState = { kind: 'gone' };
const NOWHERE: Pose = { at: [0, 0, 0], turn: turnAbout([0, 1, 0], 0), size: GREAT_SHIP.size };
const OPEN_PIECE = 0;
const isDoused = (state: PieceState, now: number): boolean => (state.kind === 'fallen' && state.landing.isWater && now >= landsAt(state.fall)) || (state.kind === 'carried' && state.burnt?.burns === false);
const share = (value: number): number => Math.max(0, Math.min(1, value));

const cornersOf = GREAT_PIECES.map(({ shapes, centre }) => shapes.flatMap(({ from, to }) => [from, to].flatMap(({ at, half: [wide, high] }) => [[wide, high], [-wide, -high]].map(([x, y]): Vec3 => sub([at[0] + x!, at[1] + y!, at[2]], centre)))));

export function standingPose(landing: Landing, normal: Vec3, ahead: Vec3): Pose {
  return { at: add(landingPoint(landing), scale(normal, GREAT_SHIP.standsAt * GREAT_SHIP.size)), turn: facingTurn(ahead, normal), size: GREAT_SHIP.size };
}

export function restingPose(piece: number, landing: Landing, normal: Vec3, chance: () => number): Pose {
  const flat = anyPerpendicular(normal);
  const tipped = turnAbout(rotateAround(flat, normal, chance() * 2 * Math.PI), (chance() - 0.5) * 2 * JOURNEY.tilt);
  const turn = joined(tipped, facingTurn(rotateAround(flat, normal, chance() * 2 * Math.PI), normal));
  const loose: Pose = { at: [0, 0, 0], turn, size: GREAT_SHIP.wreckSize };
  const lift = landing.isWater ? 0 : -lowestOf(loose, cornersOf[piece]!, normal) - JOURNEY.sinks;
  return { ...loose, at: add(landingPoint(landing), scale(normal, lift)) };
}

export function createShipJourney(world: JourneyWorld): ShipJourney {
  let story = untoldStory(BROKEN_PIECES);
  let collision: Collision | null = null;
  let landings: readonly Landing[] = [];
  let blast: { readonly at: Vec3; readonly since: number } | null = null;
  let pieces: readonly PieceState[] = GREAT_PIECES.map(() => GONE);
  let site = NOWHERE;
  let near: { readonly what: AtHand; readonly piece?: number } | undefined;
  let held = 0;
  let isSpent = false;
  let events: ShipEvent[] = [];
  let guide: { readonly need: Need | undefined; readonly to: Vec3 | null; readonly since: number } = { need: undefined, to: null, since: -Infinity };
  let being: Vec3 = [0, PLANET.radius, 0];
  let trailFrom: Vec3 = being;
  let wind: Vec3 = [0, 0, 0];

  const normalAt = ({ direction, room, isWater }: Landing): Vec3 => (isWater ? direction : groundNormal(world.landing.groundRadius, direction, room / 2));
  const say = (kind: ShipEventKind, at: Vec3): void => void events.push({ kind, at });
  const put = (piece: number, state: PieceState): void => {
    pieces = pieces.map((before, index) => (index === piece ? state : before));
  };

  const poseOf = (index: number, now: number, ship: Pose): Pose | undefined => {
    const state = pieces[index]!;
    const mounted = riding(ship, GREAT_PIECES[index]!.mount);
    if (state.kind === 'gone') return undefined;
    if (state.kind === 'mounted') return mounted;
    if (state.kind === 'carried') return towardMount(state.from, mounted, (now - state.starts) / state.seconds, state.lift);
    const pose = fallPose(state.fall, now);
    const settled = now - landsAt(state.fall);
    if (!state.landing.isWater || settled < 0) return pose;
    const calm = share(settled / 3);
    return { ...pose, at: add(pose.at, scale(state.landing.direction, calm * JOURNEY.bobMetres * Math.sin(now * 1.1 + index * 2))), turn: joined(turnAbout(anyPerpendicular(state.landing.direction), calm * 0.07 * Math.sin(now * 0.8 + index)), pose.turn) };
  };

  const blazeOf = (index: number, fall: Fall, landing: Landing): Blaze => ({ at: add(landingPoint(landing), scale(landing.direction, landing.isWater ? 0.3 : 0.5)), since: landsAt(fall), size: landing.isWater ? 0.8 : 1, own: (index * 0.618) % 1, wind, burns: !landing.isWater, fuel: burning });

  const wake = (index: number, now: number, seconds: number, lift: number): void => {
    const state = pieces[index]!;
    if (state.kind !== 'fallen') return;
    const lit = blazeOf(index, state.fall, state.landing);
    const wokenAt = now - lit.since;
    const burnt: Blaze = { ...lit, fuel: (age) => burning(age) * (age < wokenAt ? 1 : Math.exp((wokenAt - age) * 1.6)) };
    put(index, { kind: 'carried', from: poseOf(index, now, site)!, starts: now, seconds, lift, burnt });
    say('wakes', lit.at);
  };

  const scattered = (viewer: Vec3): readonly Landing[] | null => {
    for (const { open, part } of JOURNEY.wishes) {
      const found = landingsNear(world.landing, viewer, Array.from({ length: BROKEN_PIECES }, (_, piece): LandingWish => (piece === OPEN_PIECE ? open : part)), world.chance);
      if (found) return found;
    }
    return null;
  };

  const crash = (now: number): void => {
    const ships = collidingShips(collision!, meetsAt(collision!));
    const at = collision!.point;
    pieces = GREAT_PIECES.map(({ centre }, index): PieceState => {
      if (index >= BROKEN_PIECES) return GONE;
      const ship = ships[index < BROKEN_PIECES / 2 ? 0 : 1]!;
      const { nose, top } = shipAxes(ship);
      const flying: Pose = { at: ship.at, turn: facingTurn(nose, top), size: GREAT_SHIP.wreckSize };
      const landing = landings[index]!;
      return { kind: 'fallen', landing, fall: beginFall({ ...flying, at: placedBy(flying, centre) }, restingPose(index, landing, normalAt(landing), world.chance), now, world.chance) };
    });
    blast = { at, since: now };
    collision = null;
    story = turned(story, 'falling', now);
    say('blast', at);
  };

  const landingsDone = (now: number): boolean => pieces.every((state) => state.kind !== 'fallen' || now >= landsAt(state.fall));

  const heardLandings = (now: number, seconds: number): void =>
    pieces.forEach((state) => {
      if (state.kind !== 'fallen') return;
      const lands = landsAt(state.fall);
      if (lands <= now && lands > now - seconds) say(state.landing.isWater ? 'splashes' : 'lands', landingPoint(state.landing));
    });

  const settle = (now: number): void =>
    pieces.forEach((state, index) => {
      if (state.kind !== 'carried' || now < state.starts + state.seconds) return;
      put(index, { kind: 'mounted', since: now });
      say('mounts', placedBy(site, GREAT_PIECES[index]!.mount.at));
      if (index < BROKEN_PIECES) story = gained(story, 'part', now);
    });

  const lyingPlace = (index: number, now: number): Vec3 | null => {
    const state = pieces[index]!;
    return state.kind === 'fallen' && now >= landsAt(state.fall) ? landingPoint(state.landing) : null;
  };

  const lyingNear = (at: Vec3, now: number): readonly { readonly piece: number; readonly place: Vec3; readonly metres: number }[] =>
    pieces
      .flatMap((_, piece) => {
        const place = lyingPlace(piece, now);
        return place ? [{ piece, place, metres: distanceBetween(place, at) }] : [];
      })
      .sort((one, other) => one.metres - other.metres);

  const openGroundBy = (piece: number): Landing => {
    const { step, most, bearings } = JOURNEY.siteRings;
    const start = landings[piece]!.direction;
    const others = landings.filter((_, index) => index !== piece && pieces[index]!.kind === 'fallen');
    for (let metres = 0; metres <= most; metres += step) {
      for (const direction of metres === 0 ? [start] : ringAround(start, metres, bearings)) {
        if (others.some((other) => distanceBetween(direction, other.direction) * PLANET.radius < JOURNEY.siteApart)) continue;
        const landing = landingAt(world.landing, direction, JOURNEY.siteRoom, false);
        if (landing) return landing;
      }
    }
    return landings[OPEN_PIECE]!;
  };

  const beginAt = (piece: number, now: number): void => {
    const landing = openGroundBy(piece);
    const normal = normalAt(landing);
    site = standingPose(landing, normal, rotateAround(normalize(sub(being, landingPoint(landing))), normal, JOURNEY.shipFaces));
    wake(piece, now, STORY.risesSeconds, 1.5);
    put(LEGS_PIECE, { kind: 'mounted', since: now });
    story = turned(story, 'gathering', now);
  };

  const lookAround = ({ at, mayAct }: Hands, now: number): typeof near => {
    if (!mayAct) return undefined;
    if (story.chapter === 'searching') {
      const first = lyingNear(at, now).find(({ piece, metres }) => metres < STORY.firstReach + GREAT_PIECES[piece]!.reach);
      return first && { what: 'first', piece: first.piece };
    }
    if (story.chapter !== 'gathering') return undefined;
    const [nearest] = lyingNear(at, now);
    if (nearest && nearest.metres < STORY.handReach) return { what: 'part', piece: nearest.piece };
    if (lacks(story, 'iron') && world.touchesStone(normalize(at), STORY.stoneReach)) return { what: 'iron' };
    if (lacks(story, 'hydrogen') && world.isWading(at)) return { what: 'hydrogen' };
    return undefined;
  };

  const act = (now: number): void => {
    if (near?.what === 'first') {
      beginAt(near.piece!, now);
    } else if (near?.what === 'part') {
      wake(near.piece!, now, STORY.carrySeconds, STORY.carryLift);
    } else if (near) {
      story = gained(story, near.what as Need, now);
      say('gathers', being);
    }
  };

  const seek = (now: number): void => {
    const need = story.chapter === 'searching' ? 'part' : nextNeed(story);
    if (need === guide.need && now - guide.since < JOURNEY.looksAgainSeconds) return;
    const found = need === undefined ? null : need === 'part' ? (lyingNear(being, now)[0]?.place ?? null) : world.nearestOf(need, normalize(being));
    guide = { need, to: found, since: now };
  };

  const onGround = (point: Vec3, above: number): Vec3 => {
    const direction = normalize(point);
    return scale(direction, Math.max(world.landing.seaRadius, world.landing.groundRadius(direction)) + above);
  };

  const guiding = (now: number): readonly Puff[] => {
    if (!guide.to || near) return [];
    const to = scale(normalize(guide.to), Math.hypot(...being));
    const metres = distanceBetween(to, being);
    if (metres < JOURNEY.trailHidesWithin) return [];
    const toward = normalize(sub(to, being));
    const from = add(trailFrom, scale(toward, JOURNEY.trailFrom));
    const until = add(from, scale(toward, Math.min(metres - JOURNEY.trailFrom, JOURNEY.trailMetres)));
    return sparksAlong(onGround(from, 0.7), onGround(until, 1.3), now, 0.8);
  };

  const forgeShare = (now: number): number => (story.chapter === 'whole' ? 1 : story.chapter === 'forging' ? share((now - story.since) / STORY.forgeSeconds) : 0);
  const isStanding = (): boolean => pieces[LEGS_PIECE]!.kind === 'mounted';

  const holdingPuffs = (now: number): readonly Puff[] => {
    if (story.chapter !== 'gathering') return [];
    const middle = placedBy(site, [0, 0.4, 0]);
    return pieces.flatMap((state, index) => (index < BROKEN_PIECES && state.kind === 'mounted' ? sparksAlong(middle, placedBy(site, GREAT_PIECES[index]!.mount.at), now + index, JOURNEY.threads * share(now - state.since), 6) : []));
  };

  const forgePuffs = (now: number, ship: Pose): readonly Puff[] => {
    if (story.chapter !== 'forging') return [];
    const gone = forgeShare(now);
    const lit = Math.sin(Math.PI * gone);
    const middle = placedBy(ship, [0, 0.4, 0]);
    const threads = pieces.flatMap((_, index) => (index >= BROKEN_PIECES ? [] : sparksAlong(placedBy(ship, GREAT_PIECES[index]!.mount.at), middle, now + index, lit, 8)));
    return [...threads, { kind: 'glow', at: middle, wide: 13, strength: 0.7 * lit, heat: -1, own: 0 }, { kind: 'glow', at: middle, wide: 4, strength: 1.6 * lit, heat: 0, own: 0 }];
  };

  return {
    story: () => story,
    record: () => (story.chapter === 'calm' || story.chapter === 'meeting' ? null : { story, landings, pieces: pieces.map((state): PieceRecord => (state.kind === 'carried' ? { ...state, burnt: null } : state)), site }),
    resume: (record) => {
      if (record.pieces.length !== GREAT_PIECES.length || record.landings.length > BROKEN_PIECES) return;
      ({ story, landings, pieces, site } = record);
      [collision, blast, near] = [null, null, undefined];
    },
    collide: (ships, viewer, now) => {
      if (story.chapter !== 'calm') return false;
      const found = scattered(viewer);
      if (!found) return false;
      landings = found;
      collision = beginCollision(ships, now);
      story = turned(story, 'meeting', now);
      return true;
    },
    step: (hands, now, seconds) => {
      events = [];
      being = hands.at;
      trailFrom = hands.at;
      const blowing = Math.hypot(...hands.wind);
      const eased = 1 - Math.exp(-JOURNEY.windEase * seconds);
      wind = add(scale(wind, 1 - eased), scale(hands.wind, eased * Math.min(1, JOURNEY.windMost / Math.max(1e-3, blowing))));
      if (story.chapter === 'calm') return;
      if (collision && now >= meetsAt(collision)) crash(now);
      heardLandings(now, seconds);
      if (story.chapter === 'falling' && landingsDone(now)) story = turned(story, 'searching', now);
      settle(now);
      if (hands.scooped && lacks(story, 'sand')) {
        story = gained(story, 'sand', now);
        say('gathers', being);
      }
      near = lookAround(hands, now);
      if (!hands.isUsing) isSpent = false;
      const isHolding = near !== undefined && hands.isUsing && !isSpent;
      held = isHolding ? held + seconds : 0;
      if (near && near.what !== 'ship' && held >= STORY.holdSeconds[near.what]) {
        isSpent = near.what === 'first' || near.what === 'part';
        act(now);
        held = 0;
      }
      if (story.chapter === 'searching' || story.chapter === 'gathering') seek(now);
      if (story.chapter === 'forging' && pieces[CORE_PIECE]!.kind === 'gone') {
        put(CORE_PIECE, { kind: 'mounted', since: now });
        say('forges', site.at);
      }
      if (story.chapter === 'forging' && forgeShare(now) >= 1) {
        story = turned(story, 'whole', now);
        near = undefined;
        say('whole', site.at);
      }
    },
    strays: (now) => (collision ? collidingShips(collision, now) : []),
    atHand: () => near?.what,
    events: () => events,
    completeAt: (landing, viewer, now) => {
      const normal = normalAt(landing);
      site = standingPose(landing, normal, rotateAround(normalize(sub(viewer, landingPoint(landing))), normal, JOURNEY.shipFaces));
      pieces = GREAT_PIECES.map((): PieceState => ({ kind: 'mounted', since: now - STORY.forgeSeconds }));
      [collision, blast, near] = [null, null, undefined];
      story = { chapter: 'whole', since: now, held: story.wanted, wanted: story.wanted };
    },
    site: () => site,
    meetingAt: () => collision?.point ?? null,
    toward: () => guide.to,
    wreckAt: () => (isStanding() ? site.at : landings[OPEN_PIECE] && story.chapter !== 'calm' ? landingPoint(landings[OPEN_PIECE]) : null),
    lying: () => pieces.flatMap((state) => (state.kind === 'fallen' ? [landingPoint(state.landing)] : [])),
    fires: () => pieces.flatMap((state) => (state.kind === 'fallen' && !state.landing.isWater ? [landingPoint(state.landing)] : [])),
    flames: (now) => pieces.flatMap((state, index): readonly fire.Flame[] => {
      if (state.kind === 'carried' && state.burnt) return flamesOfBlaze({ ...state.burnt, wind }, now);
      return state.kind === 'fallen' ? flamesOfBlaze(blazeOf(index, state.fall, state.landing), now) : [];
    }),
    pieces: (now, ship, power, legs, opened = 0) => {
      const tone = forgeShare(now);
      return GREAT_PIECES.map((_, index): PieceShown | undefined => {
        const pose = poseOf(index, now, ship);
        const state = pieces[index]!;
        if (!pose) return undefined;
        const printed = index >= BROKEN_PIECES;
        const cooled = state.kind === 'fallen' ? now - landsAt(state.fall) : state.kind === 'carried' && state.burnt ? now - state.burnt.since : JOURNEY.wreckHeat.fades;
        const heat = JOURNEY.wreckHeat.least + (1 - JOURNEY.wreckHeat.least) * Math.exp(-Math.max(0, cooled) / JOURNEY.wreckHeat.fades);
        const swept = share(tone / JOURNEY.sweepShare - (1 / JOURNEY.sweepShare - 1) * ((index % 4) / 4));
        if (index === LEGS_PIECE) return legs <= 0 || !isStanding() ? undefined : { pose: legsAt(pose, legs), tone: story.chapter === 'whole' ? 1 : share((now - (state as { since: number }).since) / STORY.risesSeconds), heat: 0, power: 0, isPrinted: true };
        return { pose, tone: printed ? tone : swept, heat: index === CORE_PIECE && opened > 0 && tone >= 1 ? opened : tone > 0 || state.kind === 'mounted' ? 0.12 * (1 - tone) : isDoused(state, now) ? 0 : heat, power: tone >= 1 ? power : 0.25 * swept, isPrinted: printed };
      });
    },
    puffs: (now, ship) => {
      const burningPieces = pieces.flatMap((state, index): readonly Puff[] => {
        if (state.kind === 'carried') {
          const pose = poseOf(index, now, ship)!;
          const lit = Math.sin(Math.PI * share((now - state.starts) / state.seconds));
          return [...(state.burnt ? blazePuffs({ ...state.burnt, wind }, now) : []), ...sparksAlong(pose.at, add(pose.at, scale(normalize(sub(state.from.at, pose.at)), 5 * lit)), now, lit, 10), { kind: 'glow', at: pose.at, wide: 5, strength: 0.5 * lit, heat: -1, own: 0 }];
        }
        if (state.kind === 'mounted' && index < BROKEN_PIECES) return [];
        if (state.kind !== 'fallen') return [];
        return [...fallPuffs(state.fall, index, state.landing.isWater, now), ...landingPuffs(landingPoint(state.landing), landsAt(state.fall), () => (state.landing.isWater ? null : world.dustAt(landingPoint(state.landing))), now), ...blazePuffs(blazeOf(index, state.fall, state.landing), now)];
      });
      return [...(blast ? blastPuffs(blast.at, blast.since, now) : []), ...burningPieces, ...(story.chapter === 'searching' || story.chapter === 'gathering' ? guiding(now) : []), ...holdingPuffs(now), ...forgePuffs(now, ship)];
    },
    casting: (now, ship, eye) => {
      const shaded = (index: number): CastingBody => {
        const pose = poseOf(index, now, ship)!;
        const { solid, centre } = GREAT_PIECES[index]!;
        return solid.map(({ from, to, radius }) => ({ from: placedBy(pose, sub(from, centre)), to: placedBy(pose, sub(to, centre)), fromRadius: radius * pose.size, toRadius: radius * pose.size }));
      };
      const shown = pieces.flatMap((state, index) => (state.kind === 'gone' || GREAT_PIECES[index]!.solid.length === 0 || distanceBetween(poseOf(index, now, ship)!.at, eye) > JOURNEY.shadowsWithin ? [] : [{ index, isMounted: state.kind === 'mounted' }]));
      const mounted = shown.filter(({ isMounted }) => isMounted).flatMap(({ index }) => shaded(index));
      return [...(mounted.length > 0 ? [mounted] : []), ...shown.filter(({ isMounted }) => !isMounted).map(({ index }) => shaded(index))];
    },
    solids: (now, near, ship) => pieces.flatMap((state, index): readonly LedThing[] => {
      if (state.kind !== 'fallen' && state.kind !== 'mounted') return [];
      const { at, turn, size } = poseOf(index, now, ship)!;
      const { solid, centre } = GREAT_PIECES[index]!;
      if (solid.length === 0 || distanceBetween(at, near) > JOURNEY.solidWithin) return [];
      const placed = (point: Vec3): Vec3 => scale(sub(point, centre), size);
      return [{ key: `${state.kind}:${index}`, layer: 'bulk', matter: MATTERS.metal, at, turn, parts: solid.map(({ from, to, radius }) => capsule(placed(from), placed(to), radius * size)) }];
    }),
    topAt: (direction) => {
      let top = -Infinity;
      pieces.forEach((state, index) => {
        if (state.kind !== 'fallen' || state.landing.isWater || story.chapter === 'falling') return;
        const { solid, centre, reach } = GREAT_PIECES[index]!;
        if (Math.acos(Math.min(1, dot(direction, state.landing.direction))) * PLANET.radius > reach * 2 + 4) return;
        solid.forEach((capsule) => (top = Math.max(top, topOfCapsule(direction, state.fall.rest, sub(capsule.from, centre), sub(capsule.to, centre), capsule.radius, state.landing.radius))));
      });
      return top;
    },
  };
}

function topOfCapsule(direction: Vec3, pose: Pose, from: Vec3, to: Vec3, radius: number, ground: number): number {
  const start = placedBy(pose, from);
  const line = rotateByQuaternion(pose.turn, scale(sub(to, from), pose.size));
  const [flatLine, flatStart] = [sub(line, scale(direction, dot(line, direction))), sub(start, scale(direction, dot(start, direction)))];
  const along = share(-dot(flatStart, flatLine) / Math.max(1e-6, dot(flatLine, flatLine)));
  const centre = add(start, scale(line, along));
  const height = dot(centre, direction);
  const aside = distanceBetween(centre, scale(direction, height));
  const thick = radius * pose.size;
  if (aside >= thick) return -Infinity;
  const half = Math.sqrt(thick * thick - aside * aside);
  return height - half > ground + JOURNEY.stoneTopBelow ? -Infinity : height + half;
}
