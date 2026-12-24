import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freeGroundOn, landRadius, sitesOn, surveyPatiently } from '../src/app/survey.ts';
import { routeThrough } from '../src/engine/life/index.ts';
import { rotateByQuaternion } from '../src/engine/math/dual-quaternion.ts';
import { add, cross, distanceBetween, dot, hurried, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createTimbers, createWalker, planetGround, stepWalker } from '../src/engine/physics/index.ts';
import { buildPlanet, buildTimber, type Deck, type Piece, rockModels, rocksFrom, WORLD_SEED } from '../src/engine/world/index.ts';

const TICK = 1 / 60;
const PACE = 1.6;
const WAY = { half: 0.45, from: 0.25, to: 1.9 } as const;
const planet = buildPlanet(WORLD_SEED);
const models = rockModels(WORLD_SEED);
const survey = hurried(surveyPatiently(planet, sitesOn(planet), models));
const rocks = rocksFrom(planet, models, survey.rocks, freeGroundOn(planet, sitesOn(planet), routeThrough(survey.route)));
const land = planetGround(planet, undefined, undefined, undefined, undefined, rocks);
const radiusAt = landRadius(planet, rocks);
const work = buildTimber(survey.timber, rocks.all, models, radiusAt);
const decksOf = (kind: Deck['kind']): readonly Deck[] => work.decks.filter((deck) => deck.kind === kind);
const [stairs, landings, bridges] = [decksOf('stair'), decksOf('landing'), decksOf('bridge')];
const pieces = [...work.pieces.filter(({ isFar }) => !isFar), ...work.loose.map(({ piece }) => piece)];
const onLand = (point: Vec3): Vec3 => scale(normalize(point), radiusAt(normalize(point)));

interface Entry {
  readonly name: string;
  readonly from: Vec3;
  readonly to: Vec3;
  readonly clear: readonly Vec3[];
}

function topOf(stair: Deck, which: number): Entry {
  const landing = landings[which]!;
  const middle = landing.at[1]!;
  const inward = scale(landing.across[1]!, landing.keeps.right[1] ? -1 : 1);
  const [first, second] = [stair.at[0]!, stair.at[2]!];
  const mouth = add(first, scale(landing.along[1]!, -1.2));
  return { name: `top of stair ${which}`, from: onLand(add(add(middle, scale(inward, landing.half + 0.6)), scale(landing.along[1]!, -1))), to: first, clear: [mouth, first, second] };
}

function footOf(stair: Deck, which: number): Entry {
  const last = stair.at.length - 1;
  const from = onLand(add(stair.at[last]!, scale(stair.along[last]!, 1.7)));
  return { name: `foot of stair ${which}`, from, to: stair.at[last - 2]!, clear: [from, stair.at[last]!, stair.at[last - 3]!] };
}

function endOf(bridge: Deck, which: number, isFar: boolean): Entry {
  const last = bridge.at.length - 1;
  const [at, inside] = isFar ? [bridge.at[last]!, bridge.at[last - 5]!] : [bridge.at[0]!, bridge.at[5]!];
  const back = scale(bridge.along[isFar ? last : 0]!, isFar ? 1 : -1);
  const hasRoom = Math.abs(radiusAt(normalize(add(at, scale(back, 1.6)))) - length(at)) < 0.8;
  const from = onLand(add(at, scale(back, hasRoom ? 1.6 : 0.8)));
  return { name: `${isFar ? 'far' : 'near'} end of bridge ${which}`, from, to: inside, clear: [from, at, inside] };
}

const entries = [...stairs.map(topOf), ...stairs.map(footOf), ...bridges.flatMap((bridge, which) => [endOf(bridge, which, false), endOf(bridge, which, true)])];

function isAcross({ at, turn, half }: Piece, [a, b]: readonly [Vec3, Vec3]): boolean {
  const up = normalize(a);
  const flat = tangentPart(sub(b, a), up);
  const [metres, onward] = [length(flat), normalize(flat)];
  const longest = half.indexOf(Math.max(...half));
  const steps = Math.ceil(half[longest]! / 0.04);
  return Array.from({ length: steps * 2 + 1 }, (_, step) => (step / steps - 1) * half[longest]!).some((along) => {
    const point = add(at, rotateByQuaternion(turn, [0, 1, 2].map((axis) => (axis === longest ? along : 0)) as unknown as Vec3));
    const share = dot(sub(point, a), onward) / metres;
    const over = length(point) - length(mix(a, b, Math.max(0, Math.min(1, share))));
    return share >= 0 && share <= 1 && Math.abs(dot(sub(point, a), cross(onward, up))) < WAY.half && over > WAY.from && over < WAY.to;
  });
}

const timbers = createTimbers(work);
const ground = timbers.withDecks(land);

function walkedStraight({ from, to }: Entry): { readonly missedBy: number; readonly aloft: number; readonly seconds: number } {
  const heading = sub(to, from);
  timbers.expect(normalize(from));
  let walker = createWalker(from, heading, ground);
  const flat = (): number => length(tangentPart(sub(to, walker.position), normalize(to)));
  const most = (distanceBetween(from, to) / PACE) * 1.5 + 1;
  let [seconds, aloft] = [0, 0];
  while (seconds < most && flat() > 0.25) {
    timbers.attend(walker);
    walker = timbers.kept(stepWalker(walker, { forward: PACE, turn: 0 }, TICK, ground, ground.sea).state, land);
    seconds += TICK;
    aloft += walker.grounded ? 0 : 1;
  }
  return { missedBy: Math.max(flat(), Math.abs(length(walker.position) - length(to))), aloft, seconds };
}

test('no rail, post, rope or board stands across the way on to a stair or a bridge', () => {
  const barred = entries.flatMap(({ name, clear }) => {
    const near = pieces.filter(({ at }) => distanceBetween(at, clear[1]!) < 8);
    const across = near.filter((piece) => clear.slice(1).some((to, index) => isAcross(piece, [clear[index]!, to])));
    return across.map(({ matter }) => `${name}: ${matter}`);
  });
  assert.deepEqual(barred, []);
});

test('the being walks straight on to every stair and bridge, without a jump or a turn', () => {
  assert.equal(entries.length, (stairs.length + bridges.length) * 2);
  const failed = entries.flatMap((entry) => {
    const { missedBy, aloft } = walkedStraight(entry);
    return missedBy < 0.45 && aloft === 0 ? [] : [`${entry.name}: ${missedBy.toFixed(2)} m short, ${aloft} ticks off the ground`];
  });
  assert.deepEqual(failed, []);
});

test('every way in lies level with the ground it starts from', () => {
  const ramps = decksOf('ramp');
  assert.ok(ramps.length > 0);
  ramps.forEach(({ at }) => assert.ok(Math.abs(length(at[0]!) - radiusAt(normalize(at[0]!))) < 0.1));
  const high = bridges.flatMap((bridge, which) => [0, bridge.at.length - 1].flatMap((station) => {
    const at = bridge.at[station]!;
    const back = scale(bridge.along[station]!, station === 0 ? -0.1 : 0.1);
    const isRamped = ramps.some((ramp) => distanceBetween(ramp.at.at(-1)!, at) < 0.05);
    return isRamped || length(at) - radiusAt(normalize(add(at, back))) < 0.2 ? [] : [`bridge ${which} at ${station}`];
  }));
  assert.deepEqual(high, []);
});
