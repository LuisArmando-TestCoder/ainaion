/** @central The stones on the open land that a clue is written on. A stone is as large as its text, stands where nothing else does, beside the way of whoever arrives and turned towards them. `stoneBeside` finds that place, `createStoneSolid` is what stops a being. CLUE_STONE holds every size. */
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { CLUE_MESSAGES, type ClueName } from '../script/clue-messages.ts';
import { PLANET } from '../terrain-params.ts';
import { ringAround } from '../rings.ts';
import { fittedTo, type FlatText } from './flat-writing.ts';

export const CLUE_STONE = { letter: 0.2, widest: 2.35, margin: 0.3, foot: 0.85, thick: 0.34, sinks: 0.25, solid: 0.12, ahead: 9, aside: 3.4, needs: 1.7, likes: [10, 7, 4.5], readsFrom: 2.6, ringMetres: 1.5, rings: 24 } as const;

export const BY_NIGHT: ReadonlySet<ClueName> = new Set(['starGone']);

export interface ClueStone {
  readonly clue: ClueName;
  readonly root: Vec3;
  readonly up: Vec3;
  readonly across: Vec3;
  readonly out: Vec3;
}

export interface StoneSize {
  readonly text: FlatText;
  readonly half: number;
  readonly tall: number;
}

export interface Arrival {
  readonly at: Vec3;
  readonly toward: Vec3;
}

const sizes = new Map<ClueName, StoneSize>();

export function stoneSize(clue: ClueName): StoneSize {
  const known = sizes.get(clue);
  if (known) return known;
  const { letter, widest, margin, foot } = CLUE_STONE;
  const text = fittedTo(CLUE_MESSAGES[clue], letter, widest);
  const size = { text, half: text.wide / 2 + margin, tall: foot + text.tall + margin };
  sizes.set(clue, size);
  return size;
}

export function stoneAt(clue: ClueName, ground: Vec3, reader: Vec3): ClueStone {
  const up = normalize(ground);
  const out = normalize(tangentPart(sub(reader, ground), up));
  return { clue, root: sub(ground, scale(up, CLUE_STONE.sinks)), up, across: cross(up, out), out };
}

const onward = (from: Vec3, along: Vec3, metres: number): Vec3 => normalize(add(from, scale(along, metres / PLANET.radius)));

export function stoneBeside(clue: ClueName, { at, toward }: Arrival, isFree: (direction: Vec3, metres: number) => boolean, radiusAt: (direction: Vec3) => number): ClueStone | undefined {
  const { ahead, aside, needs, likes, readsFrom, rings, ringMetres } = CLUE_STONE;
  const up = normalize(at);
  const along = normalize(tangentPart(toward, up));
  const wanted = onward(onward(up, along, ahead), cross(along, up), aside);
  const isOpenBefore = (direction: Vec3): boolean => isFree(onward(direction, normalize(tangentPart(sub(up, direction), direction)), readsFrom), needs / 2);
  const isRoom = (metres: number) => (direction: Vec3): boolean => dot(direction, up) < Math.cos(needs / PLANET.radius) && isFree(direction, metres) && isOpenBefore(direction);
  const tries = [[wanted], ...Array.from({ length: rings }, (_, ring) => ringAround(wanted, (ring + 1) * ringMetres))].flat();
  const place = [...likes, needs].reduce<Vec3 | undefined>((found, metres) => found ?? tries.find(isRoom(metres)), undefined);
  return place && stoneAt(clue, scale(place, radiusAt(place)), scale(up, radiusAt(up)));
}

export function createStoneSolid(stones: readonly ClueStone[]): (direction: Vec3) => number {
  const { solid, thick, sinks } = CLUE_STONE;
  const standing = stones.map((stone) => {
    const { half, tall } = stoneSize(stone.clue);
    return { ...stone, base: length(stone.root), half: half + solid, top: length(stone.root) + sinks + tall, near: Math.cos((half + 1) / PLANET.radius) };
  });
  return (direction) => {
    const stone = standing.find(({ up, near }) => dot(direction, up) > near);
    if (!stone) return -Infinity;
    const isUnder = Math.abs(dot(direction, stone.across)) * stone.base < stone.half && Math.abs(dot(direction, stone.out)) * stone.base < thick / 2 + solid;
    return isUnder ? stone.top : -Infinity;
  };
}
