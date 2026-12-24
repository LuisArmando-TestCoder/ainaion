/** @central The journey of the two ships as it is played: it lets them collide, throws their pieces onto free ground, keeps every piece where it lies, flies or is mounted, and carries the story forward when the being does what it asks for. The rules of the story live in life/ship-story.ts, the free ground in world/landing-ground.ts; this ties them to the world being played. */
import { type CastingBody, type PieceShown } from '../engine/gpu/index.ts';
import { type AtHand, beginCollision, beginFall, type Blaze, blastPuffs, blazePuffs, burning, type Collision, collidingShips, type Fall, fallPose, fallPuffs, gained, lacks, landingPuffs, landsAt, lowestOf, meetsAt, type Need, nextNeed, type Puff, shipAxes, type ShownShip, sparksAlong, type Story, STORY, towardMount, turned, UNTOLD } from '../engine/life/index.ts';
import { add, anyPerpendicular, distanceBetween, dot, facingTurn, joined, normalize, placedBy, type Pose, riding, rotateAround, rotateByQuaternion, scale, sub, turnAbout, type Vec3 } from '../engine/math/index.ts';
import { BROKEN_PIECES, CORE_PIECE, GREAT_PIECES, GREAT_SHIP, groundNormal, type Landing, landingPoint, landingsNear, type LandingWish, type LandingWorld, LEGS_PIECE, PLANET } from '../engine/world/index.ts';

export const JOURNEY = {
  hullWish: { room: 10, metres: [30, 60], apart: 0, mayFloat: false },
  partWish: { room: 4, metres: [18, 82], apart: 17, mayFloat: true },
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
  stoneTopBelow: 1.3,
  sweepShare: 0.75,
  legsFold: 2.6,
} as const;

type PieceState =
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

export interface ShipJourney {
  readonly story: () => Story;
  readonly step: (hands: Hands, now: number, seconds: number) => void;
  readonly collide: (ships: readonly ShownShip[], viewer: Vec3, now: number) => boolean;
  readonly strays: (now: number) => readonly ShownShip[];
  readonly atHand: () => AtHand | undefined;
  readonly heldShare: () => number;
  readonly events: () => readonly ShipEvent[];
  readonly completeAt: (landing: Landing, viewer: Vec3, now: number) => void;
  readonly site: () => Pose;
  readonly meetingAt: () => Vec3 | null;
  readonly toward: () => Vec3 | null;
  readonly hullAt: () => Vec3 | null;
  readonly fires: () => readonly Vec3[];
  readonly pieces: (now: number, ship: Pose, power: number, legs: number) => readonly (PieceShown | undefined)[];
  readonly puffs: (now: number, ship: Pose) => readonly Puff[];
  readonly casting: (now: number, ship: Pose, eye: Vec3) => readonly CastingBody[];
  readonly topAt: (direction: Vec3) => number;
}

const GONE: PieceState = { kind: 'gone' };
const NOWHERE: Pose = { at: [0, 0, 0], turn: turnAbout([0, 1, 0], 0), size: GREAT_SHIP.size };
const HULL = 0;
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
  let story = UNTOLD;
  let collision: Collision | null = null;
  let landings: readonly Landing[] = [];
  let blast: { readonly at: Vec3; readonly since: number } | null = null;
  let pieces: readonly PieceState[] = GREAT_PIECES.map(() => GONE);
  let site = NOWHERE;
  let near: { readonly what: AtHand; readonly piece?: number } | undefined;
  let held = 0;
  let isSpent = false;
  let events: ShipEvent[] = [];
  let guide: { readonly need: Need | 'hull' | undefined; readonly to: Vec3 | null; readonly since: number } = { need: undefined, to: null, since: -Infinity };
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

  const blazeOf = (index: number, fall: Fall, landing: Landing): Blaze => ({ at: add(landingPoint(landing), scale(landing.direction, landing.isWater ? 0.3 : 0.5)), since: landsAt(fall), size: index === HULL ? 1.25 : landing.isWater ? 0.7 : 0.9, own: (index * 0.618) % 1, wind, fuel: burning });

  const wake = (index: number, now: number, seconds: number, lift: number): void => {
    const state = pieces[index]!;
    if (state.kind !== 'fallen') return;
    const lit = blazeOf(index, state.fall, state.landing);
    const wokenAt = now - lit.since;
    const burnt: Blaze = { ...lit, fuel: (age) => burning(age) * (age < wokenAt ? 1 : Math.exp((wokenAt - age) * 1.6)) };
    put(index, { kind: 'carried', from: poseOf(index, now, site)!, starts: now, seconds, lift, burnt });
    say('wakes', lit.at);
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
      if (index !== HULL) story = gained(story, 'part', now);
    });

  const lyingPlace = (index: number, now: number): Vec3 | null => {
    const state = pieces[index]!;
    return state.kind === 'fallen' && now >= landsAt(state.fall) ? landingPoint(state.landing) : null;
  };

  const lookAround = ({ at, mayAct }: Hands, now: number): typeof near => {
    if (!mayAct) return undefined;
    if (story.chapter === 'searching') {
      const hull = lyingPlace(HULL, now);
      return hull && distanceBetween(hull, at) < STORY.hullReach + GREAT_PIECES[HULL]!.reach ? { what: 'hull', piece: HULL } : undefined;
    }
    if (story.chapter !== 'gathering') return undefined;
    const parts = pieces.flatMap((_, piece) => {
      const place = lyingPlace(piece, now);
      return place ? [{ piece, metres: distanceBetween(place, at) }] : [];
    }).sort((one, other) => one.metres - other.metres);
    if (parts[0] && parts[0].metres < STORY.handReach) return { what: 'part', piece: parts[0].piece };
    if (lacks(story, 'iron') && world.touchesStone(normalize(at), STORY.stoneReach)) return { what: 'iron' };
    if (lacks(story, 'hydrogen') && world.isWading(at)) return { what: 'hydrogen' };
    return undefined;
  };

  const act = (now: number): void => {
    if (near?.what === 'hull') {
      wake(HULL, now, STORY.risesSeconds, 1.5);
      put(LEGS_PIECE, { kind: 'mounted', since: now });
      story = turned(story, 'gathering', now);
    } else if (near?.what === 'part') {
      wake(near.piece!, now, STORY.carrySeconds, STORY.carryLift);
    } else if (near) {
      story = gained(story, near.what as Need, now);
      say('gathers', being);
    }
  };

  const seek = (now: number): void => {
    const need = story.chapter === 'searching' ? 'hull' : nextNeed(story);
    if (need === guide.need && now - guide.since < JOURNEY.looksAgainSeconds) return;
    const nearestPart = (): Vec3 | null =>
      pieces.reduce<Vec3 | null>((best, _, index) => {
        const place = lyingPlace(index, now);
        return place && (!best || distanceBetween(place, being) < distanceBetween(best, being)) ? place : best;
      }, null);
    const found = need === undefined ? null : need === 'hull' ? lyingPlace(HULL, now) : need === 'part' ? nearestPart() : world.nearestOf(need, normalize(being));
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

  const forgePuffs = (now: number, ship: Pose): readonly Puff[] => {
    if (story.chapter !== 'forging') return [];
    const gone = forgeShare(now);
    const lit = Math.sin(Math.PI * gone);
    const middle = placedBy(ship, [0, 0.4, 0]);
    const threads = pieces.flatMap((_, index) => (index === HULL || index >= BROKEN_PIECES ? [] : sparksAlong(placedBy(ship, GREAT_PIECES[index]!.mount.at), middle, now + index, lit, 8)));
    return [...threads, { kind: 'glow', at: middle, wide: 13, strength: 0.7 * lit, heat: -1, own: 0 }, { kind: 'glow', at: middle, wide: 4, strength: 1.6 * lit, heat: 0, own: 0 }];
  };

  return {
    story: () => story,
    collide: (ships, viewer, now) => {
      if (story.chapter !== 'calm') return false;
      const found = landingsNear(world.landing, viewer, [JOURNEY.hullWish, ...Array.from({ length: BROKEN_PIECES - 1 }, (): LandingWish => JOURNEY.partWish)], world.chance);
      if (!found) return false;
      landings = found;
      const [hull] = found;
      const normal = normalAt(hull!);
      site = standingPose(hull!, normal, rotateAround(normalize(sub(viewer, landingPoint(hull!))), normal, JOURNEY.shipFaces));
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
        isSpent = near.what === 'hull' || near.what === 'part';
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
    heldShare: () => (near && near.what !== 'ship' ? share(held / STORY.holdSeconds[near.what]) : 0),
    events: () => events,
    completeAt: (landing, viewer, now) => {
      const normal = normalAt(landing);
      site = standingPose(landing, normal, rotateAround(normalize(sub(viewer, landingPoint(landing))), normal, JOURNEY.shipFaces));
      pieces = GREAT_PIECES.map((): PieceState => ({ kind: 'mounted', since: now - STORY.forgeSeconds }));
      [collision, blast, near] = [null, null, undefined];
      story = { chapter: 'whole', since: now, held: STORY.needs };
    },
    site: () => site,
    meetingAt: () => collision?.point ?? null,
    toward: () => guide.to,
    hullAt: () => (landings[HULL] && story.chapter !== 'calm' ? landingPoint(landings[HULL]) : null),
    fires: () => pieces.flatMap((state) => (state.kind === 'fallen' ? [landingPoint(state.landing)] : [])),
    pieces: (now, ship, power, legs) => {
      const tone = forgeShare(now);
      return GREAT_PIECES.map((_, index): PieceShown | undefined => {
        const pose = poseOf(index, now, ship);
        const state = pieces[index]!;
        if (!pose) return undefined;
        const printed = index >= BROKEN_PIECES;
        const cooled = state.kind === 'fallen' ? now - landsAt(state.fall) : state.kind === 'carried' && state.burnt ? now - state.burnt.since : JOURNEY.wreckHeat.fades;
        const heat = JOURNEY.wreckHeat.least + (1 - JOURNEY.wreckHeat.least) * Math.exp(-Math.max(0, cooled) / JOURNEY.wreckHeat.fades);
        const swept = share(tone / JOURNEY.sweepShare - (1 / JOURNEY.sweepShare - 1) * ((index % 4) / 4));
        if (index === LEGS_PIECE) return legs <= 0 || !isStanding() ? undefined : { pose: { ...pose, at: add(pose.at, rotateByQuaternion(pose.turn, [0, JOURNEY.legsFold * (1 - legs), 0])) }, tone: story.chapter === 'whole' ? 1 : share((now - (state as { since: number }).since) / STORY.risesSeconds), heat: 0, power: 0, isPrinted: true };
        return { pose, tone: printed ? tone : swept, heat: tone > 0 || state.kind === 'mounted' ? 0.12 * (1 - tone) : heat, power: tone >= 1 ? power : 0.25 * swept, isPrinted: printed };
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
        return [...fallPuffs(state.fall, index, now), ...landingPuffs(landingPoint(state.landing), landsAt(state.fall), state.landing.isWater, now), ...blazePuffs(blazeOf(index, state.fall, state.landing), now)];
      });
      return [...(blast ? blastPuffs(blast.at, blast.since, now) : []), ...burningPieces, ...(story.chapter === 'searching' || story.chapter === 'gathering' ? guiding(now) : []), ...forgePuffs(now, ship)];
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
