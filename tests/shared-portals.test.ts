/** @central Portals that other people can walk through: both ends come over the line, a page or a relay from before them is told nothing it does not know, and whoever watches somebody go through sees one body in two halves that moves on without a break. Lines and clocks are made up here, so nothing waits. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gatesAt, halvesOf } from '../src/app/half-through.ts';
import { PORTAL_MAKING } from '../src/app/portal-making.ts';
import { createSharedWays, sharedBy } from '../src/app/shared-ways.ts';
import { BODIES, EASY_HANDS, UNDRESSED } from '../src/engine/body/index.ts';
import { add, distanceBetween, dot, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { belongingsRow, browserNote, carriedPerson, createDeltaLine, createGathering, createPlayback, createRelay, type Dial, type Gathering, heldWayIn, lengthOf, NO_BELONGINGS, NO_PUSH, NO_WAY, NOTE_SLOT, type Own, OWN_SLOT, OWN_BELONGINGS_SLOT, type Person, relayKnowsBelongings, RELAY, rowOf, SEATS_MOST, type SharedWay, WAY_FIELDS, belongingsHolderIn, wayIn, wayPartOf, wayRow, belongingsSlotOf } from '../src/engine/net/index.ts';
import { isInUse, mouthOn, passageThrough, type PortalPair, turnedToward } from '../src/engine/world/index.ts';

const FRAME = 1 / 60;
const PAIR: PortalPair = { near: mouthOn([0, 900, 0], [0, 900, 10]), far: mouthOn([0, 0, 4200], [10, 0, 4200]) };
const LANDS = { isReady: () => true, prepare: () => undefined };

const standing = (pelvis: Vec3, forward: Vec3): Person => {
  const { rest } = BODIES.female;
  const shift = add(pelvis, scale(rest.pelvis, -1));
  const pose = Object.fromEntries(Object.entries(rest).map(([joint, at]) => [joint, add(at, shift)])) as unknown as Person['pose'];
  return { isShown: true, isAfoot: true, body: 'female', pose, hands: EASY_HANDS, forward, headTurn: 0, chestSwell: 0, frame: 0 };
};
const before = (metres: number): Person => standing(add(PAIR.near.origin, scale(PAIR.near.normal, PAIR.near.mouth! + metres)), scale(PAIR.near.normal, -1));
const walked = (metres: number): Person => (metres >= 0 ? before(metres) : carriedPerson(before(metres), passageThrough(PAIR.near, PAIR.far)));

const ownOf = (person: Person, way?: SharedWay): Own => ({ person: () => person, frame: person.frame, at: person.pose.pelvis, forward: person.forward, isAfoot: true, pushed: NO_PUSH, isPilot: false, belongings: { way, board: undefined, burning: 0, outfit: UNDRESSED }, looksAt: undefined });

function room() {
  let clock = 0;
  const relay = createRelay(() => clock);
  const dial: Dial = (ears) => {
    const seat = relay.enter({ isClear: () => true, say: ears.heard, close: ears.closed })!;
    queueMicrotask(ears.opened);
    return { isClear: () => true, say: seat.hear, close: seat.leave };
  };
  const pass = async (seconds: number, each: readonly (readonly [Gathering, () => Own])[], after = (): void => undefined): Promise<void> => {
    for (let step = 0; step < seconds / FRAME; step++) {
      clock += FRAME;
      each.forEach(([gathering, own]) => gathering.step(own(), FRAME));
      if (step % (60 / RELAY.ticksPerSecond) === 0) relay.tick();
      await Promise.resolve();
      after();
    }
  };
  return { relay, dial, pass, tick: (seconds: number) => {
    clock += seconds;
    relay.tick();
  } };
}

test('both ends of a portal come out of the wire as they went in, and what is no portal is none', () => {
  const told = wayIn(wayRow(PAIR))!;
  for (const end of ['near', 'far'] as const) {
    assert.ok(distanceBetween(told[end].origin, PAIR[end].origin) < 0.001);
    assert.ok(distanceBetween(told[end].normal, PAIR[end].normal) < 1e-5);
  }
  assert.equal(wayIn(NO_WAY), undefined);
  assert.equal(wayIn(wayRow(PAIR).with(3, 5_000_000)), undefined);
  assert.equal(wayIn(new Int32Array(WAY_FIELDS).fill(1)), undefined);
});

test('every listener has a slot of its own for the portal of everybody else', () => {
  const seats = Array.from({ length: SEATS_MOST }, (_, seat) => seat);
  for (const listener of seats) {
    const holders = seats.filter((seat) => seat !== listener);
    const slots = holders.map((holder) => belongingsSlotOf(holder, listener));
    assert.equal(new Set(slots).size, holders.length);
    assert.ok(slots.every((slot) => slot >= SEATS_MOST && slot < NOTE_SLOT));
    assert.deepEqual(slots.map((slot) => belongingsHolderIn(slot, listener)), holders);
  }
});

test('a portal that one opens stands for the others, and is gone when it is closed or its maker leaves', async () => {
  const { dial, pass } = room();
  const [maker, guest] = [createGathering(dial), createGathering(dial)];
  let way: SharedWay | undefined = sharedBy(PAIR);
  const both = [[maker, () => ownOf(before(5), way)], [guest, () => ownOf(before(3))]] as const;
  await pass(2, both);
  const [first] = guest.ways().values();
  assert.ok(first && distanceBetween(first.far.origin, PAIR.far.origin) < 0.001);
  assert.equal(maker.ways().size, 0);
  await pass(1, both);
  assert.equal([...guest.ways().values()][0], first);
  way = undefined;
  await pass(1, both);
  assert.equal(guest.ways().size, 0);
  way = PAIR;
  await pass(1, both);
  assert.equal(guest.ways().size, 1);
  maker.leave();
  await pass(1, [both[1]]);
  assert.equal(guest.ways().size, 0);
});

test('a page from before portals were shared is told of none, and a relay from before them is sent none', () => {
  const { relay, tick } = room();
  const enter = (knowsBelongings: boolean) => {
    const line = createDeltaLine(lengthOf);
    const slots = new Set<number>();
    const seat = relay.enter({ isClear: () => true, close: () => assert.fail('the line was closed'), say: (bytes) => line.open(bytes)!.rows.forEach((_, slot) => slots.add(slot)) })!;
    const note = browserNote({ behind: 0, looksAt: undefined }).with(1, knowsBelongings ? 4 : 0);
    return { slots, say: (seconds: number, way?: SharedWay) => seat.hear(line.pack(new Map([[OWN_SLOT, rowOf({ seconds, person: before(3) })], ...(way ? [[OWN_BELONGINGS_SLOT, belongingsRow({ way, board: undefined, burning: 0, outfit: UNDRESSED }, before(3).pose.pelvis)] as const] : []), [NOTE_SLOT, note]]))) };
  };
  const [maker, old, fresh] = [enter(true), enter(false), enter(true)];
  for (let turn = 1; turn < 6; turn++) {
    maker.say(turn / 20, PAIR);
    old.say(turn / 20);
    fresh.say(turn / 20);
    tick(0.05);
  }
  assert.ok([...old.slots].every((slot) => slot < SEATS_MOST || slot === NOTE_SLOT));
  assert.ok(fresh.slots.has(belongingsSlotOf(0, 2)));
  assert.equal(relayKnowsBelongings(new Int32Array(6)), false);
});

test('a portal opened and closed again before any answer came is closed for everybody', async () => {
  const [from, to] = [createDeltaLine(lengthOf), createDeltaLine(lengthOf)];
  const say = (row: Int32Array): boolean => {
    if (from.isSettled(OWN_BELONGINGS_SLOT, row, NO_BELONGINGS)) return false;
    to.open(from.pack(new Map([[OWN_BELONGINGS_SLOT, row]])));
    return true;
  };
  const answer = (): void => void from.open(to.pack(new Map()));
  const open = belongingsRow({ way: PAIR, board: undefined, burning: 0, outfit: UNDRESSED }, before(3).pose.pelvis);
  assert.equal(say(NO_BELONGINGS), false);
  assert.ok(say(open));
  assert.ok(say(NO_BELONGINGS));
  answer();
  assert.equal(say(NO_BELONGINGS), false);
  from.pack(new Map([[OWN_BELONGINGS_SLOT, open]]));
  assert.ok(say(NO_BELONGINGS), 'what was lost on the way was forgotten');
});

test('no portal is one whose ends lean, stand on one spot, or are far from whoever holds it', () => {
  const { near, far } = PAIR;
  assert.equal(wayIn(wayRow({ near, far: { ...far, normal: far.up, up: far.normal } })), undefined);
  assert.equal(wayIn(wayRow({ near, far: near })), undefined);
  const row = belongingsRow({ way: PAIR, board: undefined, burning: 7, outfit: UNDRESSED }, near.origin);
  assert.ok(heldWayIn(row, add(far.origin, [30, 0, 0])));
  assert.equal(heldWayIn(row, add(far.origin, [200, 0, 0])), undefined);
});

function listening() {
  const { relay, tick } = room();
  return { tick, enter: (at: Person) => {
    const line = createDeltaLine(lengthOf);
    const heard: (readonly [number, Int32Array])[][] = [];
    const seat = relay.enter({ isClear: () => true, close: () => assert.fail('the line was closed'), say: (bytes) => void heard.push([...line.open(bytes)!.rows]) })!;
    const say = (seconds: number, way?: SharedWay): void => seat.hear(line.pack(new Map([[OWN_SLOT, rowOf({ seconds, person: at })], [OWN_BELONGINGS_SLOT, belongingsRow({ way, board: undefined, burning: 0, outfit: UNDRESSED }, at.pose.pelvis)], [NOTE_SLOT, browserNote({ behind: 0, looksAt: undefined })]])));
    return { heard, say };
  } };
}

test('the relay passes a portal on to nobody while its holder is nowhere near it', () => {
  const { enter, tick } = listening();
  const [cheat, guest] = [enter(standing([900, 0, 0], [0, 1, 0])), enter(before(3))];
  for (let turn = 1; turn < 10; turn++) {
    cheat.say(turn / 20, PAIR);
    guest.say(turn / 20);
    tick(0.05);
  }
  const told = guest.heard.flat().filter(([slot]) => slot === belongingsSlotOf(0, 1));
  assert.ok(told.every(([, row]) => wayIn(wayPartOf(row)) === undefined));
  assert.ok(guest.heard.flat().some(([slot]) => slot === 0), 'the holder went missing with the portal');
});

test('a portal that closes is news at once, and both of its ends are one place while it stands', () => {
  const { enter, tick } = listening();
  const [maker, guest] = [enter(walked(-5)), enter(before(3))];
  const turns = (from: number, count: number, way?: SharedWay): number => {
    const heardBefore = guest.heard.length;
    for (let turn = from; turn < from + count; turn++) {
      maker.say(turn / 20, way);
      guest.say(turn / 20);
      tick(0.05);
    }
    return guest.heard.slice(heardBefore).filter((rows) => rows.some(([slot]) => slot === 0)).length;
  };
  assert.ok(turns(1, 20, PAIR) >= 19);
  turns(21, 2);
  const last = guest.heard.flat().filter(([slot]) => slot === belongingsSlotOf(0, 1)).at(-1)!;
  assert.equal(wayIn(wayPartOf(last[1])), undefined);
  assert.ok(turns(23, 20) <= 2, 'somebody far away is told of at every tick');
});

test('whoever looks through a portal hears at every tick of those at its other end', () => {
  const { relay, tick } = room();
  const heardWhile = (looksAt: Vec3 | undefined): number => {
    let heard = 0;
    const [line, other] = [createDeltaLine(lengthOf), createDeltaLine(lengthOf)];
    const looker = relay.enter({ isClear: () => true, close: () => undefined, say: (bytes) => (heard += Number([...line.open(bytes)!.rows.keys()].some((slot) => slot < SEATS_MOST))) })!;
    const beyond = relay.enter({ isClear: () => true, close: () => undefined, say: (bytes) => void other.open(bytes) })!;
    for (let turn = 1; turn <= 20; turn++) {
      looker.hear(line.pack(new Map([[OWN_SLOT, rowOf({ seconds: turn / 20, person: before(3) })], [NOTE_SLOT, browserNote({ behind: 0, looksAt })]])));
      beyond.hear(other.pack(new Map([[OWN_SLOT, rowOf({ seconds: turn / 20, person: walked(-3) })]])));
      tick(0.05);
    }
    looker.leave();
    beyond.leave();
    return heard;
  };
  assert.ok(heardWhile(PAIR.far.origin) >= 19);
  assert.ok(heardWhile(undefined) <= 2);
});

test('somebody who walks through goes on without a break, and is never shown beyond the door they have not passed', () => {
  const playback = createPlayback((place) => gatesAt([PAIR], place));
  const metresAlong = ({ pose: { pelvis } }: Person): number => {
    const isHere = distanceBetween(pelvis, PAIR.near.origin) < 50;
    const end = isHere ? PAIR.near : PAIR.far;
    const ahead = dot(add(pelvis, scale(end.origin, -1)), end.normal) - end.mouth!;
    assert.ok(ahead > -0.01, `${ahead}`);
    return isHere ? -ahead : ahead;
  };
  const shown: number[] = [];
  let told = 0;
  for (let frame = 0; frame < 3 / FRAME; frame++) {
    const seconds = frame * FRAME;
    if (seconds >= told) {
      playback.hear({ seconds: Math.round(seconds * 1000) / 1000, person: walked(1.5 - 1.4 * seconds) });
      told += 1 / 20;
    }
    playback.step(FRAME);
    const person = playback.shown();
    if (person && seconds > 0.5) shown.push(metresAlong(person));
  }
  const longest = Math.max(...shown.slice(1).map((metres, index) => Math.abs(metres - shown[index]!)));
  assert.ok(shown[0]! < 0 && shown.at(-1)! > 1);
  assert.ok(longest < 1.4 * FRAME * 2, `${longest} m in one frame`);
});

test('the places of somebody are known before they are seen there, so no door closes before them', async () => {
  const { dial, pass } = room();
  const [walker, maker] = [createGathering(dial), createGathering(dial, (place) => gatesAt([PAIR], place))];
  let metres = 6;
  let gaps = 0;
  await pass(1, [[walker, () => ownOf(before(metres))], [maker, () => ownOf(before(20))]]);
  await pass(1.5, [[walker, () => ownOf(walked(metres -= 8 * FRAME))], [maker, () => ownOf(before(20))]], () => {
    const [shown] = maker.others();
    const isShownHere = distanceBetween(shown!.pose.pelvis, PAIR.near.origin) < 50;
    const isHeardThere = maker.places().some((place) => distanceBetween(place, PAIR.far.origin) < 50);
    if (isShownHere && isHeardThere && !isInUse(PAIR, maker.places())) gaps += 1;
  });
  assert.ok(metres < -3);
  assert.equal(gaps, 0);
});

test('a body in the doorway is cut once, and both halves together are the whole of it', () => {
  const [whole, ...more] = halvesOf(before(1.5), [PAIR]);
  assert.equal(more.length, 0);
  assert.deepEqual(whole!.clip, [0, 0, 0, 1]);
  const halves = halvesOf(before(0.05), [PAIR]);
  assert.equal(halves.length, 2);
  const isLeft = (half: number, joint: keyof Person['pose']): boolean => {
    const { person, clip } = halves[half]!;
    const [x, y, z] = person.pose[joint];
    return x * clip[0] + y * clip[1] + z * clip[2] + clip[3] >= 0;
  };
  for (const joint of Object.keys(BODIES.female.rest) as (keyof Person['pose'])[]) assert.notEqual(isLeft(0, joint), isLeft(1, joint), joint);
});

test('it makes no difference to the picture on which side of the door the body counts', () => {
  const [justBefore, justAfter] = [halvesOf(before(0.001), [PAIR]), halvesOf(walked(-0.001), [PAIR])];
  assert.ok(distanceBetween(justBefore[0]!.person.pose.head, justAfter[1]!.person.pose.head) < 0.01);
  assert.ok(distanceBetween(justBefore[1]!.person.pose.head, justAfter[0]!.person.pose.head) < 0.01);
});

test('the portal of somebody else opens only when its lands are ready, keeps its places, and closes softly', () => {
  let isReady = false;
  let prepared = 0;
  const ways = createSharedWays({ isReady: () => isReady, prepare: () => void (prepared += 1) });
  const told = new Map([[1, wayIn(wayRow(PAIR))!]]);
  const run = (seconds: number, known: ReadonlyMap<number, SharedWay>, here: Vec3 = [0, 900, 0], bodies: readonly Vec3[] = []): void => {
    for (let t = 0; t < seconds; t += FRAME) ways.step(known, here, FRAME, bodies);
  };
  run(1, told, [0, -900, 0]);
  assert.equal(prepared, 0);
  run(1, told);
  assert.equal(ways.pairs().length, 0);
  isReady = true;
  run(0.2, told);
  const [opening] = ways.pairs();
  run(2, told);
  const [open] = ways.pairs();
  assert.ok(opening!.near.openness! < 1 && open!.near.openness === 1);
  assert.equal(open!.near.origin, opening!.near.origin);
  const inside = add(PAIR.far.origin, scale(PAIR.far.normal, PAIR.far.mouth!));
  run(3, new Map(), [0, 900, 0], [inside]);
  assert.ok(!ways.pairs()[0]!.near.isClosing && ways.pairs()[0]!.near.openness === 1, 'it closed on somebody');
  run(0.1, new Map());
  assert.ok(ways.pairs()[0]!.near.isClosing);
  run(1, new Map());
  assert.equal(ways.pairs().length, 0);
  assert.equal(prepared, 1);
  run(1, told, [0, 900, 0], [inside]);
  assert.equal(ways.pairs().length, 0, 'it opened over somebody');
  run(1, told);
  assert.equal(ways.pairs().length, 1);
});

test('whoever keeps changing their mind about a portal does not make others prepare land after land', () => {
  let prepared = 0;
  const ways = createSharedWays({ isReady: () => false, prepare: () => void (prepared += 1) });
  for (let frame = 0; frame < 2 / FRAME; frame++) ways.step(new Map(frame % 2 ? [] : [[1, wayIn(wayRow(PAIR))!]]), [0, 900, 0], FRAME, []);
  assert.ok(prepared <= 2 / PORTAL_MAKING.closesIn + 1, `${prepared}`);
});

test('a shared mouth faces whoever comes, as the one that was opened does', () => {
  const ways = createSharedWays(LANDS);
  ways.step(new Map([[1, wayIn(wayRow(PAIR))!]]), [0, 900, 0], 1, []);
  const from: Vec3 = [3, 901, -4];
  const [mine, theirs] = [turnedToward(PAIR.near, from), turnedToward(ways.pairs()[0]!.near, from)];
  assert.ok(distanceBetween(mine.normal, theirs.normal) < 1e-3);
  assert.ok(distanceBetween(normalize(mine.right), normalize(theirs.right)) < 1e-3);
});
