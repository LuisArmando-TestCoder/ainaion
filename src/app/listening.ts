/** @central What the music is told about the world. `songFor` is the order of importance, from the laboratory and the ship through the creatures he has really seen, in front of the camera with nothing in between, down to the ground he stands on. What he has seen stays on his mind for a while. The great events go to moments.ts, which decides when brass may sound. The music goes silent inside the great temple, for a breath when he boards the ship, in the gallery, where nothing he meets brings a song and only his steps are left, and while two giants sing to each other. `oldPieceFor` says where an old piece may take the place of the song: the drowned cathedral when a sanctuary rises, the chant on the great mountain up to the temple's circle, the long song of the steppe there while the sun is lowest and all around the dark pole, Endaro at the gathering the flute among the rocks, Satie in the dunes, Debussy's footsteps in the snow and O's own songs in the grasslands of Voluna, in its rift and in the caves, where the song goes round until the gallery takes it away. */
import { type Hours, MOOD } from '../engine/music/index.ts';
import type { Duet } from '../game/duet.ts';
import { OLD_PIECES, type OldPiece, type OwnSong } from '../game/old-pieces.ts';
import type { SongName } from '../game/songs.ts';
import type { Told } from '../game/told.ts';
import { distanceBetween, dot, length, normalize, scale, smoothstep, sub, type Vec3 } from '../engine/math/index.ts';
import { type Biome, biomeAt, BUTTERFLY_FLOATS, CHAMBERS, type ClimateName, dayStateShares, gardenSiteNear, GARDENS, isNear, metresFromMount, PLANET, type Plot, type Sight, SKY_FRAME, type Standing, sunOver, TEMPLE, type Temple } from '../engine/world/index.ts';
import { createMoments, type MomentName } from './moments.ts';
import { createProgramme, PROGRAMME } from './programme.ts';

export const LISTENING = {
  takeoffSeconds: 16,
  spaceFrom: 260,
  shipSpeed: 155,
  driftsBelow: 14,
  boarding: { silentFor: 3.5, risesFor: 4 },
  glideSpeed: 24,
  runSpeed: 3.3,
  hurries: { from: 0.35, by: 0.08 },
  shipTempo: { resting: 0.72, byThrust: 0.38, leaping: 0.2 },
  caveFrom: 4,
  cavePower: { entering: 0.1, deepest: 0.4, byGallery: 0.9, near: 6, far: 55 },
  gallery: [0.25, 0.6],
  looksAroundEvery: 0.5,
  inView: 0.74,
  medusas: { within: 105, remembered: 16 },
  wendigo: { within: 65, remembered: 20, nearest: 8, leastDread: 0.45 },
  giant: { within: 260, remembered: 14 },
  nightwings: { within: 60, remembered: 14 },
  ships: { within: 150, remembered: 12 },
  meeting: { nightwings: 60, medusas: 90, ships: 130 },
  whaleBeforeSun: { inView: 0.86, apart: [0.9, 0.985], remembered: 8 },
  sun: { inView: 0.955, above: -0.03, remembered: 5, rayMetres: 400 },
  tree: { from: 170, whole: 25, power: 0.9 },
  sanctuaryTree: { from: 26, whole: 6, power: 0.7 },
  butterfliesWithin: 11,
  woods: { within: 20, trees: 5 },
  dreadFollows: 4,
  giants: { near: 25, far: 130 },
  duet: { near: 140, far: 320, comesSeconds: 0.8, goesSeconds: 2.5 },
  wind: [4, 20],
  rise: [14, 75],
  beyondSeconds: 1,
  oldPieces: { onMount: 240, templeOpensBy: 30, lowSun: 0.32, darkPole: 330, treeKeeps: 45, sanctuary: 160 },
} as const;

const LOOSE_SHAPES: ReadonlySet<string> = new Set(['vee', 'bow', 'cluster', 'helix', 'braid', 'wheel']);

const CAVE_SONGS: Readonly<Record<ClimateName, SongName>> = { mossy: 'cave-rain', lagoon: 'cave-lagoon', thorns: 'cave-spores', painted: 'cave-frost', spores: 'cave-ember', dripping: 'cave-rain', frost: 'cave-frost' };

export interface ShipVoyage {
  readonly mode: 'afoot' | 'standing' | 'lifting' | 'flying' | 'landing';
  readonly height: number;
  readonly speed: number;
  readonly isLeaping: boolean;
}

export interface CaveAround {
  readonly inward: number;
  readonly square: number;
  readonly depth: number;
  readonly toGallery: number;
}

export interface Whereabouts {
  readonly position: Vec3;
  readonly speed: number;
  readonly airspeed: number | null;
  readonly isOnWater: boolean;
  readonly isRowing: boolean;
  readonly isGathering: boolean;
  readonly ownSong: OwnSong | null;
  readonly isInLaboratory: boolean;
  readonly cave: CaveAround | null;
  readonly voyage: ShipVoyage;
}

export interface Looking {
  readonly eye: Vec3;
  readonly forward: Vec3;
  readonly medusas: readonly Vec3[];
  readonly nightwings: readonly Vec3[];
  readonly giants: readonly Vec3[];
  readonly whales: readonly Vec3[];
  readonly ship: Vec3 | null;
  readonly formation: string;
  readonly wendigo: Vec3 | null;
}

export interface Around {
  readonly sun: Vec3;
  readonly wind: number;
  readonly breathsPerMinute: number;
  readonly lungs: number;
  readonly openness: number;
  readonly whales: number;
  readonly risen: readonly number[];
  readonly happened: readonly string[];
  readonly passages: number;
  readonly isCameraBehind: boolean;
  readonly meeting: Duet | null;
}

export interface Listener {
  readonly step: (where: Whereabouts, looking: Looking, around: Around, seconds: number) => Told;
}

export interface ListenedWorld {
  readonly seed: number;
  readonly temple: Temple | undefined;
  readonly tree: Vec3;
  readonly standing: () => readonly Standing[];
  readonly plots: () => readonly Plot[];
  readonly butterflies: Float32Array;
  readonly sight: Pick<Sight, 'clear'>;
}

const unit = (value: number): number => Math.max(0, Math.min(1, value));

export function groundSong({ meadow, sand, snow, rock }: Biome): SongName {
  const shares = { meadow, dunes: sand, snow, stone: rock };
  return (Object.keys(shares) as (keyof typeof shares)[]).reduce((best, next) => (shares[next] > shares[best] ? next : best));
}

export function shipSong({ mode, height, speed, isLeaping }: ShipVoyage, secondsAloft: number): SongName | null {
  if (mode === 'afoot') return null;
  if (mode === 'standing') return 'ship-parked';
  if (mode === 'landing') return 'ship-landing';
  if (isLeaping) return 'ship-hyperdrive';
  if (secondsAloft < LISTENING.takeoffSeconds) return 'ship-takeoff';
  if (height <= LISTENING.spaceFrom) return 'ship-planet';
  return speed < LISTENING.driftsBelow ? 'ship-adrift' : 'ship-space';
}

export function tempoFor({ mode, speed, isLeaping }: ShipVoyage, pace: number): number {
  const { hurries, shipTempo, shipSpeed } = LISTENING;
  if (mode === 'afoot') return 1 + hurries.by * smoothstep(hurries.from, 1, pace);
  return shipTempo.resting + shipTempo.byThrust * unit(speed / shipSpeed) + (isLeaping ? shipTempo.leaping : 0);
}

export function caveSong({ depth }: CaveAround): SongName {
  return CAVE_SONGS[CHAMBERS[Math.round(Math.max(0, Math.min(CHAMBERS.length - 1, depth)))]!.climate];
}

export function cavePower({ depth, toGallery }: CaveAround): number {
  const { entering, deepest, byGallery, near, far } = LISTENING.cavePower;
  return Math.max(entering + (deepest - entering) * unit(depth / (CHAMBERS.length - 1)), byGallery * (1 - smoothstep(near, far, toGallery)));
}

export function templeSilence(temple: Temple | undefined, position: Vec3): number {
  return temple ? 1 - smoothstep(TEMPLE.reach, TEMPLE.stair.starts, distanceBetween(temple.foot, position)) : 0;
}

export const hasMusic = (temple: Temple | undefined, position: Vec3): boolean => templeSilence(temple, position) === 0;

export function hoursOver(sun: Vec3, up: Vec3): Hours {
  const { elevation, rising } = sunOver(sun, up);
  const [dawn, noon, dusk, midnight] = dayStateShares(elevation, rising);
  return { dawn, noon, dusk, midnight };
}

const SEEN = ['wendigo', 'giant', 'medusas', 'nightwings', 'ships', 'sunrise', 'sun'] as const;
type Seen = (typeof SEEN)[number];
type OnHisMind = Readonly<Record<Seen, number>>;

interface Standpoint {
  readonly ground: SongName;
  readonly isInSanctuary: boolean;
  readonly isInGarden: boolean;
  readonly isByTree: boolean;
  readonly isAmongButterflies: boolean;
  readonly isInWoods: boolean;
}

export function songFor(ship: SongName | null, mind: OnHisMind, giantSong: SongName, isInFormation: boolean, where: Whereabouts, here: Standpoint): SongName {
  const { cave } = where;
  if (where.isInLaboratory) return 'laboratory';
  if (ship) return ship;
  const isUnderground = cave !== null && cave.inward > LISTENING.caveFrom;
  const calls: readonly (readonly [boolean, SongName])[] = [
    [mind.wendigo > 0, 'wendigo'],
    [mind.giant > 0, giantSong],
    [isUnderground, cave ? caveSong(cave) : here.ground],
    [mind.sunrise > 0, 'sunrise'],
    [here.isByTree, 'tree'],
    [mind.medusas > 0, 'medusas'],
    [mind.nightwings > 0, 'butterflies'],
    [where.airspeed !== null, 'sky'],
    [mind.ships > 0, isInFormation ? 'formation' : 'ships'],
    [where.isRowing, 'boat'],
    [where.isGathering, 'gathering'],
    [here.isInSanctuary, 'sanctuary'],
    [mind.sun > 0, 'sun'],
    [here.isInGarden, 'garden'],
    [where.isOnWater, 'water'],
    [here.isAmongButterflies, 'butterflies'],
    [here.isInWoods, 'valley'],
  ];
  return calls.find(([isCalled]) => isCalled)?.[1] ?? here.ground;
}

interface OldGround {
  readonly ownSong: OwnSong | null;
  readonly song: SongName;
  readonly ground: SongName;
  readonly hasRisen: boolean;
  readonly sunHeight: number;
  readonly fromMount: number;
  readonly fromDarkPole: number;
  readonly fromTree: number;
  readonly fromSanctuary: number;
}

const GROUND_PIECES: Partial<Readonly<Record<SongName, OldPiece>>> = { stone: 'flute', dunes: 'gymnopedie', snow: 'footsteps' };

const HOLD_THE_STAGE: ReadonlySet<SongName> = new Set(['laboratory', 'wendigo', 'giant', 'giant-butterflies', 'giant-medusas', 'giant-flock', 'sunrise', 'sky', 'boat']);

export function oldPieceFor({ ownSong, song, ground, hasRisen, sunHeight, fromMount, fromDarkPole, fromTree, fromSanctuary }: OldGround): OldPiece | null {
  const { onMount, lowSun, darkPole, treeKeeps, sanctuary } = LISTENING.oldPieces;
  if (HOLD_THE_STAGE.has(song)) return null;
  if (ownSong) return ownSong;
  if (hasRisen && fromSanctuary < sanctuary) return 'cathedral';
  if (fromMount < onMount) return sunHeight < lowSun ? 'steppe' : 'chant';
  if (fromDarkPole < darkPole && fromTree > treeKeeps) return 'steppe';
  if (song === 'gathering') return 'endaro';
  return song === ground || song === 'valley' ? (GROUND_PIECES[ground] ?? null) : null;
}

export function templeOpens(temple: Temple | undefined, position: Vec3): number {
  return temple ? smoothstep(TEMPLE.reach, TEMPLE.reach + LISTENING.oldPieces.templeOpensBy, distanceBetween(temple.foot, position)) : 1;
}

export function createListener({ seed, temple, tree, standing, plots, butterflies, sight }: ListenedWorld): Listener {
  const moments = createMoments();
  const programme = createProgramme();
  let here: Standpoint = { ground: 'meadow', isInSanctuary: false, isInGarden: false, isByTree: false, isAmongButterflies: false, isInWoods: false };
  let looksAgainIn = 0;
  let secondsAloft = 0;
  let secondsAboard = 0;
  let mind: OnHisMind = { wendigo: 0, giant: 0, medusas: 0, nightwings: 0, ships: 0, sunrise: 0, sun: 0 };
  let giantSong: SongName = 'giant';
  let dread = 0;
  let duet = 0;
  let turn = 0;
  let wasLeaping = false;
  let lifted: readonly number[] = [];
  let beyondFor: number | null = null;
  let hasStayedBeyond = false;
  let hasLookedThrough = false;
  let wasCameraBehind = false;
  let risenFor = 0;

  const sees = ({ eye, forward }: Looking, at: Vec3, within: number): boolean => {
    const metres = distanceBetween(eye, at);
    return metres < within && dot(forward, scale(sub(at, eye), 1 / Math.max(metres, 1e-6))) > LISTENING.inView && sight.clear(eye, at);
  };

  const seesSun = ({ eye, forward }: Looking, sun: Vec3): boolean => {
    const { inView, above, rayMetres } = LISTENING.sun;
    return dot(forward, sun) > inView && dot(sun, normalize(eye)) > above && sight.clear(eye, [eye[0] + sun[0] * rayMetres, eye[1] + sun[1] * rayMetres, eye[2] + sun[2] * rayMetres]);
  };

  const whaleBeforeSun = ({ eye, forward, whales }: Looking, sun: Vec3): boolean =>
    dot(forward, sun) > LISTENING.whaleBeforeSun.inView && whales.some((whale) => dot(normalize(sub(whale, eye)), sun) > LISTENING.whaleBeforeSun.apart[0]);

  const meetingOf = ({ giants, nightwings, medusas, ship }: Looking): SongName => {
    const { meeting } = LISTENING;
    const meets = (others: readonly Vec3[], within: number): boolean => giants.some((giant) => others.some((other) => distanceBetween(giant, other) < within));
    if (meets(nightwings, meeting.nightwings)) return 'giant-butterflies';
    if (meets(medusas, meeting.medusas)) return 'giant-medusas';
    return ship && meets([ship], meeting.ships) ? 'giant-flock' : 'giant';
  };

  const nearestOf = (from: Vec3, places: readonly Vec3[]): readonly Vec3[] => places.length === 0 ? [] : [places.reduce((best, next) => (distanceBetween(next, from) < distanceBetween(best, from) ? next : best))];

  const looksFor = (looking: Looking, sun: Vec3, hours: Hours): readonly (readonly [Seen, number, () => boolean])[] => {
    const { wendigo, giant, medusas, nightwings, ships, whaleBeforeSun: whale, sun: gazing } = LISTENING;
    const any = (places: readonly Vec3[], within: number): boolean => nearestOf(looking.eye, places).some((at) => sees(looking, at, within));
    return [
      ['wendigo', wendigo.remembered, () => looking.wendigo !== null && sees(looking, looking.wendigo, wendigo.within)],
      ['giant', giant.remembered, () => any(looking.giants, giant.within)],
      ['medusas', medusas.remembered, () => any(looking.medusas, medusas.within)],
      ['nightwings', nightwings.remembered, () => any(looking.nightwings, nightwings.within)],
      ['ships', ships.remembered, () => looking.ship !== null && sees(looking, looking.ship, ships.within)],
      ['sunrise', whale.remembered, () => hours.dawn + hours.dusk > 0.35 && whaleBeforeSun(looking, sun)],
      ['sun', gazing.remembered, () => seesSun(looking, sun)],
    ];
  };

  const notice = (looking: Looking, sun: Vec3, hours: Hours, seconds: number): void => {
    turn = (turn + 1) % SEEN.length;
    const [seen, remembered, isSeen] = looksFor(looking, sun, hours)[turn]!;
    const wasOnHisMind = mind[seen] > 0;
    const isThere = isSeen();
    mind = Object.fromEntries(SEEN.map((each) => [each, each === seen && isThere ? remembered : Math.max(0, mind[each] - seconds)])) as OnHisMind;
    if (seen === 'giant' && isThere) {
      const song = meetingOf(looking);
      if (song !== 'giant' && song !== giantSong) moments.begin('giantMeets');
      giantSong = song === 'giant' && wasOnHisMind ? giantSong : song;
    }
    if (!isThere || wasOnHisMind) return;
    if (seen === 'giant') moments.begin('giantSeen');
    if (seen === 'wendigo') moments.begin('wendigoSeen');
  };

  const lookAround = (position: Vec3, up: Vec3): void => {
    const surface = scale(up, PLANET.radius);
    const garden = gardenSiteNear(surface, seed);
    const { within, trees } = LISTENING.woods;
    const near = plots().filter(({ centre, reach }) => distanceBetween(centre, position) < reach + within);
    const isAmongButterflies = (): boolean => {
      for (let at = 0; at < butterflies.length; at += BUTTERFLY_FLOATS) if (Math.hypot(butterflies[at]! - position[0], butterflies[at + 1]! - position[1], butterflies[at + 2]! - position[2]) < LISTENING.butterfliesWithin) return true;
      return false;
    };
    here = {
      ground: groundSong(biomeAt(position, up, seed)),
      isInSanctuary: standing().some(({ sanctuary }) => isNear(sanctuary, up)),
      isInGarden: garden !== null && distanceBetween(garden.centre, surface) < GARDENS.radius,
      isByTree: distanceBetween(tree, position) < LISTENING.tree.from,
      isAmongButterflies: isAmongButterflies(),
      isInWoods: near.flatMap((plot) => plot.trees).filter((each) => distanceBetween(scale(each.up, length(position)), position) < within).length >= trees,
    };
  };

  const happen = ({ happened, risen, passages, isCameraBehind }: Around, voyage: ShipVoyage, isLiftingOff: boolean, seconds: number): void => {
    const risesNow = risen.some((share, index) => (lifted[index] ?? 0) === 0 && share > 0);
    const begins: readonly (readonly [boolean, MomentName])[] = [
      [happened.includes('blast'), 'collision'],
      [happened.includes('whole'), 'shipIsWhole'],
      [happened.includes('turned'), 'wendigoTurns'],
      [isLiftingOff, 'takesOff'],
      [voyage.isLeaping && !wasLeaping, 'leaps'],
      [risesNow, 'sanctuaryRises'],
    ];
    begins.filter(([isBeginning]) => isBeginning).forEach(([, name]) => moments.begin(name));
    risenFor = Math.max(0, risenFor - seconds);
    if (risesNow) risenFor = PROGRAMME.settlesSeconds + OLD_PIECES.cathedral.seconds;
    [lifted, wasLeaping] = [risen, voyage.isLeaping];
    if (passages > 0 && !hasStayedBeyond) beyondFor = passages % 2 === 1 ? (beyondFor ?? 0) + seconds : null;
    if (beyondFor !== null && beyondFor >= LISTENING.beyondSeconds && !hasStayedBeyond) {
      hasStayedBeyond = true;
      moments.begin('staysBeyond');
    }
    if (wasCameraBehind && !isCameraBehind && !hasLookedThrough) {
      hasLookedThrough = true;
      moments.begin('looksThrough');
    }
    wasCameraBehind = isCameraBehind;
  };

  const nearness = ({ from, whole, power }: { readonly from: number; readonly whole: number; readonly power: number }, metres: number): number => power * (1 - smoothstep(whole, from, metres));

  return {
    step: (where, looking, around, seconds) => {
      const { position, voyage, airspeed, speed, cave } = where;
      const up = normalize(position);
      const hours = hoursOver(around.sun, up);
      const isUp = voyage.mode === 'lifting' || voyage.mode === 'flying';
      const isLiftingOff = isUp && secondsAloft === 0;
      secondsAloft = isUp ? secondsAloft + seconds : 0;
      secondsAboard = voyage.mode === 'afoot' ? 0 : secondsAboard + seconds;
      const ship = shipSong(voyage, secondsAloft);
      if (!ship) notice(looking, around.sun, hours, seconds);
      looksAgainIn -= seconds;
      if (looksAgainIn <= 0) {
        looksAgainIn = LISTENING.looksAroundEvery;
        lookAround(position, up);
      }
      happen(around, voyage, isLiftingOff, seconds);

      const { nearest, within, leastDread } = LISTENING.wendigo;
      const closeToWendigo = looking.wendigo ? 1 - unit((distanceBetween(looking.wendigo, looking.eye) - nearest) / (within - nearest)) : 0;
      const feared = !ship && mind.wendigo > 0 ? leastDread + (1 - leastDread) * closeToWendigo : 0;
      dread = feared + (dread - feared) * Math.exp(-seconds / LISTENING.dreadFollows);

      const hush = cave && !ship ? smoothstep(LISTENING.gallery[0], LISTENING.gallery[1], cave.square) : 0;
      const { near, far, comesSeconds, goesSeconds } = LISTENING.duet;
      const sung = around.meeting && !ship && !where.isInLaboratory ? (1 - hush) * (1 - smoothstep(near, far, distanceBetween(around.meeting.big, position))) : 0;
      duet = sung + (duet - sung) * Math.exp(-seconds / (sung > duet ? comesSeconds : goesSeconds));

      const isUnderground = cave !== null && cave.inward > LISTENING.caveFrom;
      const fromSanctuaries = standing().map(({ sanctuary }) => distanceBetween(scale(sanctuary.up, length(position)), position));
      const treesNear = fromSanctuaries.map((metres) => nearness(LISTENING.sanctuaryTree, metres));
      const lasting = ship ? 0 : isUnderground ? cavePower(cave) * (1 - hush) : Math.max(nearness(LISTENING.tree, distanceBetween(tree, position)), mind.sunrise > 0 ? 1 : 0, ...treesNear);
      const { silentFor, risesFor } = LISTENING.boarding;
      const boarding = ship ? 1 - smoothstep(silentFor, silentFor + risesFor, secondsAboard) : 0;
      const pace = ship ? unit(voyage.speed / LISTENING.shipSpeed) : airspeed !== null ? airspeed / LISTENING.glideSpeed : Math.abs(speed) / LISTENING.runSpeed;
      const isOutside = !ship && !isUnderground;
      const song = songFor(ship, mind, giantSong, !LOOSE_SHAPES.has(looking.formation), where, here);
      const opens = templeOpens(temple, position);
      const oldGround: OldGround = { ownSong: isUnderground ? 'caves' : where.ownSong, song, ground: here.ground, hasRisen: risenFor > 0, sunHeight: sunOver(around.sun, up).elevation, fromMount: metresFromMount(seed, up), fromDarkPole: PLANET.radius * Math.acos(unit(-dot(up, SKY_FRAME.axis))), fromTree: distanceBetween(tree, position), fromSanctuary: Math.min(...fromSanctuaries.filter((_, index) => around.risen[index]! > 0)) };
      const piece = programme.step(!ship && opens > 0 ? oldPieceFor(oldGround) : null, seconds);
      return {
        song,
        piece,
        pieceLevel: opens * (1 - hush),
        pace,
        tempo: tempoFor(voyage, pace),
        breathsPerMinute: ship ? MOOD.calmBreaths : around.breathsPerMinute,
        lungs: around.lungs,
        enclosed: 1 - around.openness,
        whales: ship ? 0 : around.whales,
        giants: ship ? 0 : looking.giants.reduce((most, giant) => Math.max(most, 1 - smoothstep(LISTENING.giants.near, LISTENING.giants.far, distanceBetween(giant, position))), 0),
        dread,
        power: moments.step(lasting, hush > 0.5, seconds),
        gaze: isOutside && mind.sun > 0 ? 1 : 0,
        wind: isOutside ? smoothstep(LISTENING.wind[0], LISTENING.wind[1], around.wind) : 0,
        hours,
        rise: ship || isUnderground ? 0 : smoothstep(LISTENING.rise[0], LISTENING.rise[1], distanceBetween(looking.eye, position)),
        hush,
        silence: Math.max(hush, boarding, ship ? 0 : templeSilence(temple, position)),
        duet,
      };
    },
  };
}
