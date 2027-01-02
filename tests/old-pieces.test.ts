/** @central The old pieces come where they belong, play to their end, rest, and give way to what matters more; inside the temple nothing plays. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { mixFor } from '../src/app/audio/music/mix.ts';
import { type Around, createListener, LISTENING, type Looking, oldPieceFor, templeOpens, type Whereabouts } from '../src/app/listening.ts';
import { isInGrassland } from '../src/engine/world/grasslands.ts';
import { GORGE, intoWall, plainAt } from '../src/engine/world/roots/gorge.ts';
import { GREAT_CAVE, greatFloor } from '../src/engine/world/roots/great-cave.ts';
import { planRoots, type Spot } from '../src/engine/world/roots/root-plan.ts';
import { RIFT } from '../src/engine/world/roots/rift.ts';
import { ROOT_STONE } from '../src/engine/world/roots/root-shape.ts';
import { ROOT_SPACE, rootSpace } from '../src/engine/world/roots/root-space.ts';
import { volunaSongAt } from '../src/app/own-songs.ts';
import { createProgramme, PROGRAMME } from '../src/app/programme.ts';
import { evenPitch, hertzOf, RESTED_MOOD, TUNING } from '../src/engine/music/index.ts';
import { OLD_PIECE_NAMES, OLD_PIECES, type OldPiece } from '../src/game/old-pieces.ts';
import { QUIET } from '../src/game/told.ts';
import { normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { buildPlanet, DAY_SECONDS, mountOf, nearestPlace, sanctuariesOf, SKY_FRAME, sunDirection, surfaceRadius, TEMPLE, templeOn, templePlace, WORLD_SEED } from '../src/engine/world/index.ts';
import { RIFT_OF_THE_WORLD, VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const STEP = 0.5;
const BYTES_PER_KILOBIT = 125;
const planet = buildPlanet(WORLD_SEED);
const temple = templeOn(planet)!;
const mount = mountOf(WORLD_SEED)!;
const TREE = scale(mount.up, -surfaceRadius(planet, scale(mount.up, -1)));
const ELSEWHERE = { ownSong: null, song: 'meadow', ground: 'meadow', hasRisen: false, sunHeight: 0.6, fromMount: 900, fromDarkPole: 900, fromTree: 900, fromSanctuary: 900 } as const;
const AFOOT = { mode: 'afoot', height: 0, speed: 0, isLeaping: false } as const;
const LOOKING: Looking = { eye: [0, 0, 0], forward: [0, 1, 0], medusas: [], nightwings: [], giants: [], whales: [], ship: null, formation: 'vee', wendigo: null };
const AIR: Around = { sun: sunDirection(0), breathsPerMinute: 14, lungs: 0, openness: 1, whales: 0, wind: 0, risen: [0], happened: [], passages: 0, isCameraBehind: false, meeting: null };
const SANCTUARIES = sanctuariesOf(WORLD_SEED).map((sanctuary) => ({ sanctuary, lift: 0, trunk: 1 }));
const at = (position: Vec3): Whereabouts => ({ position, speed: 1, airspeed: null, isOnWater: false, isRowing: false, isGathering: false, ownSong: null, isInLaboratory: false, cave: null, voyage: AFOOT });
const onGround = (direction: Vec3): Vec3 => scale(direction, surfaceRadius(planet, direction));
const listener = () => createListener({ seed: WORLD_SEED, temple, tree: TREE, standing: () => SANCTUARIES, plots: () => [], butterflies: new Float32Array(0), sight: { clear: () => true } });
const heardAt = (position: Vec3, seconds: number, air: (now: number) => Around = () => AIR, where: Partial<Whereabouts> = {}) => {
  const hears = listener();
  return Array.from({ length: seconds / STEP }, (_, step) => hears.step({ ...at(position), ...where }, { ...LOOKING, eye: position }, air(step * STEP), STEP));
};

test('each place asks for its own old piece', () => {
  assert.equal(oldPieceFor(ELSEWHERE), null);
  assert.equal(oldPieceFor({ ...ELSEWHERE, song: 'stone', ground: 'stone' }), 'flute');
  assert.equal(oldPieceFor({ ...ELSEWHERE, song: 'valley', ground: 'stone' }), 'flute');
  assert.equal(oldPieceFor({ ...ELSEWHERE, song: 'medusas', ground: 'stone' }), null);
  assert.equal(oldPieceFor({ ...ELSEWHERE, song: 'dunes', ground: 'dunes' }), 'gymnopedie');
  assert.equal(oldPieceFor({ ...ELSEWHERE, song: 'snow', ground: 'snow' }), 'footsteps');
  assert.equal(oldPieceFor({ ...ELSEWHERE, song: 'water', ground: 'dunes' }), null);
  assert.equal(oldPieceFor({ ...ELSEWHERE, song: 'wendigo', ground: 'snow' }), null);
  assert.equal(oldPieceFor({ ...ELSEWHERE, song: 'gathering' }), 'endaro');
  assert.equal(oldPieceFor({ ...ELSEWHERE, fromMount: 100 }), 'chant');
  assert.equal(oldPieceFor({ ...ELSEWHERE, fromMount: 100, sunHeight: 0.2 }), 'steppe');
  assert.equal(oldPieceFor({ ...ELSEWHERE, fromDarkPole: 200 }), 'steppe');
  assert.equal(oldPieceFor({ ...ELSEWHERE, fromDarkPole: 100, fromTree: 20 }), null);
  assert.equal(oldPieceFor({ ...ELSEWHERE, hasRisen: true, fromSanctuary: 60 }), 'cathedral');
  assert.equal(oldPieceFor({ ...ELSEWHERE, hasRisen: true }), null);
  assert.equal(oldPieceFor({ ...ELSEWHERE, song: 'wendigo', hasRisen: true, fromSanctuary: 60 }), null);
});

test('on the great mountain the sun goes low enough for the long song and high enough for the chant', () => {
  const heights = Array.from({ length: 96 }, (_, step) => sunDirection((step * DAY_SECONDS) / 96)).map((sun) => sun[0] * mount.up[0] + sun[1] * mount.up[1] + sun[2] * mount.up[2]);
  const low = heights.filter((height) => height < LISTENING.oldPieces.lowSun).length / heights.length;
  assert.ok(low > 0.15 && low < 0.5, `${low}`);
});

test('walking the mountain brings the chant or the long song, and inside the temple nothing plays', () => {
  const outside = heardAt(templePlace(temple, [120, 0, 0]), 10).at(-1)!;
  assert.ok(outside.piece === 'chant' || outside.piece === 'steppe');
  assert.equal(outside.pieceLevel, 1);
  const inside = heardAt(templePlace(temple, [0, 0, 0]), 10).at(-1)!;
  assert.equal(inside.piece, null);
  assert.equal(inside.silence, 1);
  assert.equal(templeOpens(temple, templePlace(temple, [TEMPLE.reach - 1, 0, 0])), 0);
});

test('the dark pole sings the long song, the rocks the flute, the dunes Satie, the snow the footsteps, the gathering Endaro', () => {
  const pole = normalize([-SKY_FRAME.axis[0], -SKY_FRAME.axis[1], -SKY_FRAME.axis[2]]);
  assert.equal(heardAt(onGround(pole), 10).at(-1)!.piece, 'steppe');
  const home = normalize([0.5579, 0.1228, -0.8208]);
  assert.equal(heardAt(onGround(nearestPlace(planet, 'rock', home, 1.4)!), 10).at(-1)!.piece, 'flute');
  assert.equal(heardAt(onGround(nearestPlace(planet, 'sand', home, 1.4)!), 10).at(-1)!.piece, 'gymnopedie');
  assert.equal(heardAt(onGround(nearestPlace(planet, 'snow', home, 1.4)!), 10).at(-1)!.piece, 'footsteps');
  assert.equal(heardAt(onGround(home), 10, () => AIR, { isGathering: true }).at(-1)!.piece, 'endaro');
});

test('the cathedral rises once with a sanctuary and plays to its end', () => {
  const heard = heardAt(onGround(SANCTUARIES[0]!.sanctuary.up), 300, (now) => ({ ...AIR, risen: [now < 10 ? 0 : Math.min(1, (now - 10) / 20)] }));
  const playing = heard.filter(({ piece }) => piece === 'cathedral').length * STEP;
  assert.ok(Math.abs(playing - OLD_PIECES.cathedral.seconds) <= 2 * STEP, `${playing}`);
  assert.notEqual(heard[Math.round(8 / STEP)]!.piece, 'cathedral');
});

const inCave = (square: number, inward = 30): Partial<Whereabouts> => ({ cave: { inward, square, depth: 3, toGallery: 40 } });
const HOME = onGround(normalize([0.5579, 0.1228, -0.8208]));

test('the song of the caves goes round for as long as he stays, and begins only inside', () => {
  const stay = heardAt(HOME, 3 * OLD_PIECES.caves.seconds, () => AIR, inCave(0));
  const began = stay.findIndex(({ piece }) => piece === 'caves') * STEP;
  assert.ok(began > 0 && began <= PROGRAMME.settlesSeconds + STEP, `${began}`);
  assert.ok(stay.slice(began / STEP).every(({ piece, pieceLevel }) => piece === 'caves' && pieceLevel === 1));
  assert.ok(heardAt(HOME, 10, () => AIR, inCave(0, 0)).every(({ piece }) => piece !== 'caves'));
});

test('the gallery takes the song of the caves away and gives it back', () => {
  const hears = listener();
  const levelIn = (square: number): number => Array.from({ length: 10 / STEP }, () => hears.step({ ...at(HOME), ...inCave(square) }, { ...LOOKING, eye: HOME }, AIR, STEP)).at(-1)!.pieceLevel;
  assert.deepEqual([0, 1, 0].map(levelIn), [1, 0, 1]);
});

test('leaving the caves ends their song, and the Wendigo silences it', () => {
  const hears = listener();
  const pieceAfter = (where: Partial<Whereabouts>, looking: Partial<Looking> = {}): OldPiece | null => Array.from({ length: 10 / STEP }, () => hears.step({ ...at(HOME), ...where }, { ...LOOKING, eye: HOME, ...looking }, AIR, STEP)).at(-1)!.piece;
  assert.equal(pieceAfter(inCave(0)), 'caves');
  assert.notEqual(pieceAfter({}), 'caves');
  assert.equal(listener().step({ ...at(HOME), ...inCave(0) }, LOOKING, AIR, STEP).silence, 0);
  assert.equal(oldPieceFor({ ...ELSEWHERE, ownSong: 'caves', song: 'cave-rain' }), 'caves');
  assert.equal(oldPieceFor({ ...ELSEWHERE, ownSong: 'caves', song: 'wendigo' }), null);
});

test('the song of the prairie goes round on the grasslands of Voluna, whatever flies by, and gives way to the giant', () => {
  const stay = heardAt(HOME, 2 * OLD_PIECES.prairie.seconds, () => AIR, { ownSong: 'prairie' });
  const began = stay.findIndex(({ piece }) => piece === 'prairie');
  assert.ok(began > 0 && stay.slice(began).every(({ piece, pieceLevel }) => piece === 'prairie' && pieceLevel === 1));
  assert.equal(oldPieceFor({ ...ELSEWHERE, ownSong: 'prairie', song: 'medusas' }), 'prairie');
  assert.equal(oldPieceFor({ ...ELSEWHERE, ownSong: 'prairie', song: 'giant' }), null);
});

test('the prairie of the menu lies in the grasslands, the great forest does not, and the first planet has none', () => {
  const voluna = { recipe: VOLUNA_OF_THE_WORLD, seed: WORLD_SEED };
  const { prairie, 'giant-forest': forest } = VOLUNA_OF_THE_WORLD.places(WORLD_SEED);
  assert.ok(isInGrassland(voluna, prairie!.up));
  assert.ok(!isInGrassland(voluna, forest!.up));
  assert.ok(!isInGrassland(planet, prairie!.up));
});

test('the song of the rift reaches from the way in to the great cave, and stops under the rim', () => {
  const room = rootSpace({ foot: RIFT_OF_THE_WORLD.up, inward: RIFT_OF_THE_WORLD.inward });
  const voluna = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
  const songAt = (spot: Spot) => volunaSongAt(room.worldOf(spot), voluna, room);
  const { way, pass } = planRoots();
  const deepDown: readonly Spot[] = [[0, RIFT.sunk + 0.5, 9], pass, ...way.points.map(({ at: on }) => on), ...GREAT_CAVE.passage.map(({ x, z }): Spot => [x, greatFloor(x, z), z])];
  deepDown.forEach((spot) => assert.equal(songAt(spot), 'rift', `${spot}`));
  const { min, max } = ROOT_STONE.bounds;
  const steps = Array.from({ length: 40 }, (_, step) => (step + 0.5) / 40);
  steps.flatMap((x) => steps.map((z) => [min[0] + x * (max[0] - min[0]), min[2] + z * (max[2] - min[2])] as const)).filter(([x, z]) => intoWall(x, GORGE.rim, z) > 0).forEach(([x, z]) => {
    const up = normalize(room.worldOf([x, 0, z]));
    const ground = Math.min(plainAt(x, z), surfaceRadius(voluna, up) - ROOT_SPACE.radius);
    assert.notEqual(songAt([x, ground, z]), 'rift', `${x} ${ground} ${z}, plain ${plainAt(x, z)}`);
  });
});

const programmed = (wanted: (now: number) => OldPiece | null, seconds: number): readonly (OldPiece | null)[] => {
  const programme = createProgramme();
  return Array.from({ length: seconds / STEP }, (_, step) => programme.step(wanted(step * STEP), STEP));
};
const beginnings = (played: readonly (OldPiece | null)[]): readonly number[] => played.flatMap((piece, index) => (piece && piece !== played[index - 1] ? [index * STEP] : []));

test('a piece rests after its end before it comes again', () => {
  const [first, second] = beginnings(programmed(() => 'flute', 300));
  assert.ok(Math.abs(second! - first! - OLD_PIECES.flute.seconds - PROGRAMME.restsSeconds) < 2, `${first} ${second}`);
});

test('walking to and fro over a border never starts a piece again and again', () => {
  const starts = beginnings(programmed((now) => (now % 8 < 5 ? 'chant' : null), 120));
  starts.forEach((start, index) => assert.ok(index === 0 || start - starts[index - 1]! > PROGRAMME.returnsAfterSeconds));
});

test('the song steps back completely for an old piece', () => {
  assert.ok(mixFor(QUIET, RESTED_MOOD).level > 0.1);
  assert.equal(mixFor({ ...QUIET, makesWay: 1 }, RESTED_MOOD).level, 0);
});

test('the recordings are as long as the table says', () => {
  OLD_PIECE_NAMES.forEach((name) => {
    const { seconds, kilobits } = OLD_PIECES[name];
    const lasts = readFileSync(`assets/old-pieces/${name}.mp3`).length / (kilobits * BYTES_PER_KILOBIT);
    assert.ok(Math.abs(lasts - seconds) < 0.5, `${name} ${lasts}`);
  });
});

test('an even pitch sounds as on a piano, and whole pitches keep their pure ratios', () => {
  Array.from({ length: 60 }, (_, step) => step - 10).forEach((step) => {
    const wanted = TUNING.rootHertz * 2 ** (step / TUNING.stepsPerOctave);
    assert.ok(Math.abs(hertzOf(evenPitch(step)) / wanted - 1) < 1e-9);
  });
  assert.equal(hertzOf(7), 82.5);
});
