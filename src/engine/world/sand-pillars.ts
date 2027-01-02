/** @central Where the stone pillars of the open sand stand, laid once for a planet: the card draws this list (`pillarRows`), and hands and feet meet the same one. A row holds how high a shaft stands, below nought when it is broken. What else a pillar is, its turn and where its drums fell, follows from its cell by the same numbers on the card (`looksOf`, `drumRolls`). */
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { tangentBasis } from './garden-sites.ts';
import { gardenAt } from './garden.ts';
import { bladeDirection, layoutOf, ownsBlade } from './grass-field.ts';
import { IN_THE_MIDDLE, type LatticeCell, type LaidList, laidRows, type LaidRow, nearOf, type Outline, type StandingSolid, type StandingSolids, topAmong } from './laid-list.ts';
import { biomeOnGround } from './ground-kind.ts';
import { gradientNoise3, hash3 } from './noise.ts';
import { type Planet, seaRadiusOf, surfaceRadius } from './planet.ts';
import { inPillarField, LANDMARK_GROUND, LANDMARKS, PILLARS, type SandSolidKind } from './sand-landmarks.ts';
import { PLANET } from './terrain-params.ts';
import { FULL_TURN } from './turns.ts';

export interface SandPillar {
  readonly cell: LatticeCell;
  readonly height: number;
  readonly isBroken: boolean;
  readonly stones: readonly StandingSolid<SandSolidKind>[];
}

export interface SandPillars extends StandingSolids {
  readonly all: readonly SandPillar[];
}

export const PILLAR_SALTS = { stands: 81, looks: 84, height: 85, drums: 86 } as const;
export const DRUMS = { count: 2, apart: 2.1, strays: 2, lies: 1.1 } as const;


const MOST = 0xffff;
const FACES = 6;
const layout = layoutOf(LANDMARKS, PLANET.radius);
const unitOf = (hash: number): number => (hash & MOST) / MOST;
const mix = (from: number, to: number, share: number): number => from + (to - from) * share;
const rolled = ([x, y, face]: LatticeCell, seed: number, salt: number): number => hash3(x, y, face, seed + salt + LANDMARKS.salt);
const levelWay = ([east, north]: readonly [Vec3, Vec3], turn: number): Vec3 => add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn)));

function isFlatRound(planet: Planet, up: Vec3, root: Vec3): boolean {
  const [east, north] = tangentBasis(up);
  const groundBeside = (way: Vec3): Vec3 => {
    const direction = normalize(add(root, scale(way, PILLARS.slopeProbe)));
    return scale(direction, surfaceRadius(planet, direction));
  };
  const along = (way: Vec3): Vec3 => sub(groundBeside(way), groundBeside(scale(way, -1)));
  return Math.abs(dot(normalize(cross(along(east), along(north))), up)) >= LANDMARK_GROUND.flattestUp;
}

function heightIn(cell: LatticeCell, up: Vec3, seed: number): Pick<SandPillar, 'height' | 'isBroken'> {
  const spread = 3 / PILLARS.fieldMetres * PLANET.radius;
  const whole = mix(PILLARS.heightMin, PILLARS.heightMax, gradientNoise3(up[0] * spread, up[1] * spread, up[2] * spread, seed + PILLAR_SALTS.height) * 0.5 + 0.5);
  const isBroken = unitOf(rolled(cell, seed, PILLAR_SALTS.looks) >>> 16) < PILLARS.brokenShare;
  const kept = mix(PILLARS.brokenKeeps * 0.5, PILLARS.brokenKeeps * 1.5, unitOf(rolled(cell, seed, PILLAR_SALTS.stands) >>> 16));
  return { isBroken, height: isBroken ? whole * kept : whole };
}

function standing(kind: SandSolidKind, foot: Vec3, up: Vec3, turn: number, long = 1): StandingSolid<SandSolidKind> {
  const ahead = levelWay(tangentBasis(up), turn);
  return { kind, foot, up, ahead, aside: cross(up, ahead), long };
}

function drumsOf(cell: LatticeCell, root: Vec3, up: Vec3, turn: number, seed: number): readonly StandingSolid<SandSolidKind>[] {
  return Array.from({ length: DRUMS.count }, (_, nth) => {
    const [first, second] = [0, 1].map((more) => rolled(cell, seed, PILLAR_SALTS.drums + nth * 2 + more)) as [number, number];
    const toward = turn + nth * DRUMS.apart + unitOf(first) * DRUMS.strays;
    const away = scale(levelWay(tangentBasis(up), toward), mix(PILLARS.drumAwayMin, PILLARS.drumAwayMax, unitOf(second)));
    const long = mix(PILLARS.drumLengthMin, PILLARS.drumLengthMax, unitOf(first >>> 16));
    return standing('fallen drum', add(root, add(away, scale(up, PILLARS.radius * PILLARS.drumLies))), up, toward + DRUMS.lies + unitOf(second >>> 16), long);
  });
}

function pillarIn(planet: Planet, cell: LatticeCell, pathMetres: (direction: Vec3) => number): readonly SandPillar[] {
  const { seed } = planet;
  const up = bladeDirection(cell[2], cell[0], cell[1], 0.5, 0.5, layout) as Vec3;
  if (!ownsBlade(cell[2], up) || !inPillarField(up, seed) || unitOf(rolled(cell, seed, PILLAR_SALTS.stands)) > PILLARS.standingShare) return [];
  if (gardenAt(scale(up, PLANET.radius), seed).ground !== 'outside' || pathMetres(up) < PILLARS.fromPathMetres) return [];
  const radius = surfaceRadius(planet, up);
  const root = scale(up, radius);
  if (radius < seaRadiusOf(planet) + LANDMARK_GROUND.aboveSea || biomeOnGround(planet, up).sand < LANDMARK_GROUND.sandAtLeast || !isFlatRound(planet, up, root)) return [];
  const { height, isBroken } = heightIn(cell, up, seed);
  const turn = unitOf(rolled(cell, seed, PILLAR_SALTS.looks)) * FULL_TURN;
  const beside = isBroken ? drumsOf(cell, root, up, turn, seed) : [standing('pillar capital', add(root, scale(up, height)), up, turn)];
  return [{ cell, height, isBroken, stones: [standing('pillar shaft', root, up, turn, height), standing('pillar base', root, up, turn), ...beside] }];
}

function outlinesOf({ kind, long }: StandingSolid<SandSolidKind>): readonly Outline[] {
  const { radius, baseWide, baseHeight, capitalHeight, drumLies } = PILLARS;
  const round = (reach: number, tall: number): readonly Outline[] => [{ at: [0, 0], half: [reach, reach], isRound: true, tall }];
  if (kind === 'pillar base') return round(radius * baseWide, baseHeight - 0.1);
  if (kind === 'pillar shaft') return round(radius, long);
  return kind === 'fallen drum' ? [{ at: [0, 0], half: [long / 2, radius], isRound: false, tall: radius * drumLies }] : round(radius, capitalHeight);
}

export function laySandPillars(planet: Planet, pathMetres: (direction: Vec3) => number): SandPillars {
  const across = Array.from({ length: Math.ceil(2 / layout.cellUv / PILLARS.gridCells) }, (_, index) => index * PILLARS.gridCells);
  const all = Array.from({ length: FACES }, (_, face) => across.flatMap((x) => across.flatMap((y) => pillarIn(planet, [x, y, face], pathMetres)))).flat();
  const near = nearOf(all.flatMap(({ stones }) => stones), ({ kind, long }) => (kind === 'fallen drum' ? long : PILLARS.radius * PILLARS.baseWide));
  return { all, near, topAt: topAmong(near, outlinesOf) };
}

export const pillarRows = ({ all }: Pick<SandPillars, 'all'>): LaidList => laidRows(all.map(({ cell, height, isBroken }): LaidRow => ({ cell, kind: 0, part: IN_THE_MIDDLE, measure: isBroken ? -height : height })));
