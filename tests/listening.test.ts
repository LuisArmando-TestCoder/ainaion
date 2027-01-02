/** @central What he hears follows where he is and what he sees. The music dies away on the stairs of the great temple and is gone inside its circle; creatures count only when they are really in sight. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { worldFor } from '../src/app/audio/music/mix.ts';
import { type Around, createListener, hasMusic, LISTENING, shipSong, templeSilence, tempoFor, type Looking, type Whereabouts } from '../src/app/listening.ts';
import { MOMENTS } from '../src/app/moments.ts';
import { DUET } from '../src/game/duet.ts';
import type { Told } from '../src/game/told.ts';
import { add, distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { biomeAt, buildPlanet, CHAMBERS, gardenSites, nearestPlace, PLACES, PLANET, sunDirection, surfaceRadius, TEMPLE, templeOn, templePlace, WORLD_SEED } from '../src/engine/world/index.ts';

const STEP = 1 / 60;
const planet = buildPlanet(WORLD_SEED);
const temple = templeOn(planet)!;
const HOME = normalize([0.5579, 0.1228, -0.8208]);
const AFOOT = { mode: 'afoot', height: 0, speed: 0, isLeaping: false } as const;
const at = (direction: Vec3): Whereabouts => ({ position: scale(direction, surfaceRadius(planet, direction)), speed: 1, airspeed: null, isOnWater: false, isRowing: false, isGathering: false, ownSong: null, isInLaboratory: false, cave: null, voyage: AFOOT });
const NOTHING: Looking = { eye: scale(HOME, PLANET.radius + 5), forward: [0, 1, 0], medusas: [], nightwings: [], giants: [], whales: [], ship: null, formation: 'vee', wendigo: null };
const AIR = { sun: sunDirection(0), breathsPerMinute: 14, lungs: 0, openness: 1, whales: 0, wind: 0, risen: [], happened: [], passages: 0, isCameraBehind: false, meeting: null };
const open = { clear: () => true };
const listener = (clear = open) => createListener({ seed: WORLD_SEED, temple, tree: scale(HOME, -PLANET.radius), standing: () => [], plots: () => [], butterflies: new Float32Array(0), sight: clear });

test('the music fades all the way up the stairs of the great temple and is silent inside its circle', () => {
  const silences = Array.from({ length: 40 }, (_, step) => templeSilence(temple, templePlace(temple, [(200 * step) / 39, 0, 0])));
  silences.forEach((silence, index) => assert.ok(index === 0 || silence <= silences[index - 1]! + 1e-9));
  assert.equal(templeSilence(temple, templePlace(temple, [TEMPLE.reach - 1, 0, 0])), 1);
  assert.equal(templeSilence(temple, templePlace(temple, [0, 0, 0])), 1);
  assert.equal(templeSilence(temple, templePlace(temple, [TEMPLE.stair.starts + 40, 0, 0])), 0);
  const onTheStairs = templeSilence(temple, templePlace(temple, [110, 0, 0]));
  assert.ok(onTheStairs > 0.2 && onTheStairs < 0.8, `${onTheStairs}`);
  assert.ok(silences.every((silence, index) => index === 0 || silences[index - 1]! - silence < 0.1));
});

test('each land has its own song', () => {
  const songs = (['grass', 'sand', 'snow', 'rock'] as const).map((place) => listener().step(at(nearestPlace(planet, place, HOME, 1.4)!), NOTHING, AIR, STEP).song);
  assert.equal(new Set(songs).size, 4, songs.join(', '));
  assert.equal(songs[1], 'dunes');
  const garden = gardenSites(WORLD_SEED).find(({ centre }) => biomeAt(centre, normalize(centre), WORLD_SEED).meadow > 0.5)!;
  assert.equal(listener().step(at(normalize(garden.centre)), NOTHING, AIR, STEP).song, 'garden');
  assert.equal(listener().step({ ...at(HOME), isRowing: true }, NOTHING, AIR, STEP).song, 'boat');
  assert.equal(listener().step({ ...at(HOME), isInLaboratory: true }, NOTHING, AIR, STEP).song, 'laboratory');
  assert.equal(listener().step({ ...at(HOME), isOnWater: true }, NOTHING, AIR, STEP).song, 'water');
  assert.equal(listener().step({ ...at(HOME), airspeed: 14 }, NOTHING, AIR, STEP).song, 'sky');
});

test('the Wendigo changes the music only once he is seen, not behind him and not through a hill, and stays on his mind', () => {
  const ahead: Vec3 = add(NOTHING.eye, [0, 30, 0]);
  const behind: Vec3 = add(NOTHING.eye, [0, -30, 0]);
  const watch = (looking: Looking, clear = open): string => {
    const hears = listener(clear);
    return Array.from({ length: 30 }, () => hears.step(at(HOME), looking, AIR, STEP).song).at(-1)!;
  };
  assert.equal(watch({ ...NOTHING, wendigo: ahead }), 'wendigo');
  assert.notEqual(watch({ ...NOTHING, wendigo: behind }), 'wendigo');
  assert.notEqual(watch({ ...NOTHING, wendigo: ahead }, { clear: () => false }), 'wendigo');
  assert.equal(watch({ ...NOTHING, medusas: [behind, ahead] }), 'medusas');
  const hears = listener();
  for (let look = 0; look < 30; look++) hears.step(at(HOME), { ...NOTHING, wendigo: ahead }, AIR, STEP);
  assert.equal(hears.step(at(HOME), NOTHING, AIR, 5).song, 'wendigo');
  assert.notEqual(hears.step(at(HOME), NOTHING, AIR, LISTENING.wendigo.remembered).song, 'wendigo');
});

test('dread grows slowly, so the Wendigo never startles', () => {
  const hears = listener();
  let before = 0;
  for (let second = 0; second < 20; second += STEP) {
    const { dread } = hears.step(at(HOME), { ...NOTHING, wendigo: add(NOTHING.eye, [0, 9, 0]) }, AIR, STEP);
    assert.ok(dread - before < 0.006);
    before = dread;
  }
  assert.ok(before > 0.9);
});

test('the ship has a song for each stage: parked, take-off, over the planet, space, adrift, hyperdrive and landing', () => {
  assert.equal(shipSong(AFOOT, 0), null);
  assert.equal(shipSong({ mode: 'standing', height: 5, speed: 0, isLeaping: false }, 0), 'ship-parked');
  assert.equal(shipSong({ mode: 'lifting', height: 8, speed: 3, isLeaping: false }, 1), 'ship-takeoff');
  assert.equal(shipSong({ mode: 'flying', height: 60, speed: 60, isLeaping: false }, 40), 'ship-planet');
  assert.equal(shipSong({ mode: 'flying', height: 900, speed: 130, isLeaping: false }, 40), 'ship-space');
  assert.equal(shipSong({ mode: 'flying', height: 900, speed: 2, isLeaping: false }, 40), 'ship-adrift');
  assert.equal(shipSong({ mode: 'landing', height: 20, speed: 10, isLeaping: false }, 0), 'ship-landing');
  assert.equal(shipSong({ mode: 'flying', height: 9000, speed: 9000, isLeaping: true }, 40), 'ship-hyperdrive');
});

const UNDERGROUND = { inward: 30, square: 0, depth: 0, toGallery: 200 };
const live = (seconds: number, where: (at: number) => Whereabouts, looking: Looking = NOTHING, air: (at: number) => typeof AIR = () => AIR): readonly Told[] => {
  const hears = listener();
  return Array.from({ length: Math.round(seconds / STEP) }, (_, step) => hears.step(where(step * STEP), looking, air(step * STEP), STEP));
};
const loudest = (heard: readonly Told[]): number => Math.max(...heard.map(({ power }) => power));

test('every cave has a song, and never the song of the cave before', () => {
  const songs = CHAMBERS.map((_, depth) => listener().step({ ...at(HOME), cave: { ...UNDERGROUND, depth } }, NOTHING, AIR, STEP).song);
  assert.equal(new Set(songs).size, 5);
  songs.slice(1).forEach((song, index) => assert.notEqual(song, songs[index], `cave ${index} and the next share a song`));
});

test('brass is low at the mouth of the cave, grows towards the gallery, and there everything but his steps is gone', () => {
  const powerAt = (cave: typeof UNDERGROUND): number => live(12, () => ({ ...at(HOME), cave })).at(-1)!.power;
  const [mouth, deep, nearly] = [powerAt(UNDERGROUND), powerAt({ ...UNDERGROUND, depth: 9 }), powerAt({ ...UNDERGROUND, depth: 9, toGallery: 6 })];
  assert.ok(mouth < 0.15 && deep > mouth + 0.2 && nearly > 0.85, `${mouth} ${deep} ${nearly}`);
  const inside = live(20, (now) => ({ ...at(HOME), cave: { ...UNDERGROUND, depth: 9, toGallery: now < 15 ? 6 : 0, square: now < 15 ? 0 : 1 } })).at(-1)!;
  assert.equal(inside.silence, 1);
  assert.equal(inside.hush, 1);
  assert.ok(inside.power < 0.01);
});

test('plain walking has no brass, and a moment swells without a jump and sinks again', () => {
  assert.equal(loudest(live(30, () => at(HOME))), 0);
  const heard = live(50, () => at(HOME), NOTHING, (now) => (now >= 5 && now < 5 + STEP ? { ...AIR, happened: ['blast'] as never[] } : AIR));
  assert.ok(loudest(heard) > 0.95 && heard.at(-1)!.power < 0.05);
  heard.forEach(({ power }, index) => assert.ok(index === 0 || Math.abs(power - heard[index - 1]!.power) < 0.012));
});

test('the first portal counts once he has stayed beyond it for a second, and only the first', () => {
  const passing = (back: number): number => loudest(live(8, () => at(HOME), NOTHING, (now) => ({ ...AIR, passages: now < 1 ? 0 : now < 1 + back ? 1 : 2 })));
  assert.equal(passing(0.5), 0);
  assert.ok(passing(6) > MOMENTS.staysBeyond.power * 0.8);
});

test('the giant brings his own song and the brass, and meeting butterflies, medusas or the flock changes it', () => {
  const giant: Vec3 = add(NOTHING.eye, [0, 100, 0]);
  const beside: Vec3 = add(giant, [20, 0, 0]);
  const watch = (looking: Partial<Looking>): readonly Told[] => live(6, () => at(HOME), { ...NOTHING, giants: [giant], ...looking });
  assert.equal(watch({}).at(-1)!.song, 'giant');
  assert.ok(loudest(watch({})) > 0.7);
  assert.equal(watch({ nightwings: [beside] }).at(-1)!.song, 'giant-butterflies');
  assert.equal(watch({ medusas: [beside] }).at(-1)!.song, 'giant-medusas');
  assert.equal(watch({ ship: beside }).at(-1)!.song, 'giant-flock');
});

test('a sprint leans the tempo a little, and the ship goes from very slow at rest to fastest in hyperdrive', () => {
  assert.equal(tempoFor(AFOOT, 0.3), 1);
  assert.ok(tempoFor(AFOOT, 1) > 1.05 && tempoFor(AFOOT, 1) < 1.12);
  const flying = (speed: number, isLeaping = false): number => tempoFor({ mode: 'flying', height: 900, speed, isLeaping }, 0);
  assert.ok(flying(0) < flying(60) && flying(60) < flying(155) && flying(155) < flying(9000, true));
});

test('the world falls silent under the music as the camera climbs, and boarding the ship begins in silence', () => {
  const above = (metres: number): number => live(STEP, () => at(HOME), { ...NOTHING, eye: scale(HOME, surfaceRadius(planet, HOME) + metres) })[0]!.rise;
  assert.equal(above(7), 0);
  assert.ok(above(40) > 0.2 && above(40) < 0.8);
  assert.equal(above(80), 1);
  const aboard = live(12, () => ({ ...at(HOME), voyage: { mode: 'standing', height: 5, speed: 0, isLeaping: false } }));
  assert.equal(aboard[60]!.silence, 1);
  assert.equal(aboard.at(-1)!.silence, 0);
});

const settled = (looking: Looking, around: typeof AIR | Around, where = at(HOME), seconds = 20): Told => {
  const hears = listener();
  return Array.from({ length: seconds / STEP }, () => hears.step(where, looking, around, STEP)).at(-1)!;
};

test('two giants who sing to each other silence the music and the world but not the air, only near them and only while they sing', () => {
  const { position } = at(HOME);
  const meeting = { big: add(position, [60, 0, 0]), little: position, secondsIn: 5 };
  const heard = settled(NOTHING, { ...AIR, meeting });
  assert.ok(heard.duet > 0.99);
  const levels = worldFor(heard);
  assert.ok(levels.world < 0.01 && levels.air > 0.9 && levels.steps > 0.9);
  assert.equal(settled(NOTHING, { ...AIR, meeting: { ...meeting, big: add(position, [LISTENING.duet.far, 0, 0]) } }).duet, 0);
  assert.equal(settled(NOTHING, { ...AIR, meeting }, { ...at(HOME), isInLaboratory: true }).duet, 0);
  const hears = listener();
  const song = Array.from({ length: (DUET.seconds + 15) / STEP }, (_, step) => hears.step(at(HOME), NOTHING, { ...AIR, meeting: step * STEP < DUET.seconds ? meeting : null }, STEP).duet);
  assert.ok(song.every((duet, step) => step === 0 || Math.abs(duet - song[step - 1]!) < 0.03));
  assert.ok(song.at(-1)! < 0.01);
});

test('no song can start in the gallery, whatever he meets there: only his steps are left', () => {
  const inGallery: Whereabouts = { ...at(HOME), cave: { inward: 60, square: 1, depth: 4, toGallery: 0 } };
  const { eye } = NOTHING;
  const ahead = (metres: number): Vec3 => add(eye, [0, metres, 0]);
  const met: readonly Looking[] = [
    NOTHING,
    ...[3, 10, 24, 50].flatMap((metres) => [{ ...NOTHING, wendigo: ahead(metres) }, { ...NOTHING, giants: [ahead(metres)] }, { ...NOTHING, medusas: [ahead(metres)] }, { ...NOTHING, nightwings: [ahead(metres)] }]),
  ];
  const meeting = { big: ahead(20), little: ahead(5), secondsIn: 5 };
  const everything = { ...AIR, happened: ['blast', 'whole'], passages: 1, isCameraBehind: true, meeting };
  met.forEach((looking) => [AIR, everything].forEach((around) => {
    const hears = listener();
    Array.from({ length: 12 / STEP }, () => hears.step(inGallery, looking, around, STEP)).forEach((heard) => {
      assert.equal(heard.silence, 1);
      assert.equal(heard.power, 0);
      assert.equal(heard.duet, 0);
      assert.deepEqual(worldFor(heard), { world: 0, air: 0, steps: 1 });
    });
  }));
  assert.equal(listener().step(at(HOME), { ...NOTHING, wendigo: ahead(10) }, AIR, STEP).silence, 0);
});

test('every silence belongs to its place: whichever way he leaves it, the music and the world come back', () => {
  const RETURNS_WITHIN = 10;
  const seenFrom = ({ position }: Whereabouts): Looking => ({ ...NOTHING, eye: position });
  const templeAt: Whereabouts = { ...at(HOME), position: templePlace(temple, [0, 0, 0]) };
  const galleryAt: Whereabouts = { ...at(HOME), cave: { inward: 60, square: 1, depth: 4, toGallery: 0 } };
  const caveAt: Whereabouts = { ...galleryAt, cave: { inward: 30, square: 0, depth: 3, toGallery: 40 } };
  const meeting = { big: add(at(HOME).position, [0, 20, 0]), little: at(HOME).position, secondsIn: 5 };
  const far = at(nearestPlace(planet, 'sand', HOME, 1.4, (direction) => hasMusic(temple, at(direction).position) && distanceBetween(at(direction).position, at(HOME).position) > LISTENING.duet.far + 20)!);
  const silences = [[templeAt, AIR], [galleryAt, AIR], [at(HOME), { ...AIR, meeting }]] as const;
  const exits = [[at(HOME), AIR], [far, AIR], [caveAt, AIR], [far, { ...AIR, meeting }]] as const;
  for (const [silent, during] of silences) for (const stays of [0.3, 30]) for (const [outside, after] of exits) {
    const hears = listener();
    for (let second = 0; second < stays; second += STEP) hears.step(silent, seenFrom(silent), during, STEP);
    for (let second = 0; second < RETURNS_WITHIN; second += STEP) hears.step(outside, seenFrom(outside), after, STEP);
    const heard = hears.step(outside, seenFrom(outside), after, STEP);
    assert.equal(heard.silence, 0);
    assert.ok(heard.duet < 0.05 && worldFor({ ...heard, gaze: 0 }).world > 0.95, `${heard.duet} ${heard.hush} ${heard.rise}`);
  }
});

test('from inside the great temple every kind of ground is found where the music plays', () => {
  const inside = normalize(templePlace(temple, [0, 0, 0]));
  const isWelcome = (direction: Vec3): boolean => hasMusic(temple, at(direction).position);
  assert.ok(!isWelcome(inside));
  for (const place of PLACES) assert.equal(listener().step(at(nearestPlace(planet, place, inside, 1.4, isWelcome)!), NOTHING, AIR, STEP).silence, 0, place);
});
