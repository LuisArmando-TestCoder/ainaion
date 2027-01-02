/** @central Measures the gap between what is drawn and what is touched in a furnished house: the middle of the faces of every wall, beam, chair, cushion and pan against the body hands meet. Round each of them, no farther than a hand can tell, there must be both air and wood: a skin. Fitted stone may miss by its joints and timber by its worn edges. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isWithin, type LayeredBody } from '../src/engine/mappings/collision/index.ts';
import { pixelFrom } from '../src/engine/mappings/geometry/index.ts';
import { add, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { facesOf } from '../src/engine/mesh/chalet/chalet-shapes.ts';
import { groundOfFrames } from '../src/engine/world/bridges/index.ts';
import { builtChalet, CHALET_FINISHES, framedChalet, type Solid, troddenOn } from '../src/engine/world/chalet/index.ts';
import { solidBody } from '../src/engine/world/chalet/chalet-body.ts';

const HOUSE = { radius: 2400, each: 9, seenFrom: 1.2, step: 0.001, thinnest: 0.001, allowed: 0.02 } as const;
const WITHIN = { rubble: 0.03, soot: 0.03, timber: 0.022, bark: 0.022, all: 0.01 } as const;
const house = builtChalet({ up: [0, 1, 0], ahead: [1, 0, 0] }, { radius: HOUSE.radius, heightAt: () => 0 });
const trodden = troddenOn(house.house);

const isRough = (made: string): made is keyof typeof WITHIN => made in WITHIN;
const withinOf = ({ finish }: Solid): number => {
  const { made } = CHALET_FINISHES[finish];
  return isRough(made) ? WITHIN[made] : WITHIN.all;
};
const isHair = (solid: Solid): boolean => solid.shape === 'rod' ? solid.thick < HOUSE.thinnest : solid.shape === 'block' && Math.min(...solid.half) < HOUSE.thinnest;

function awayFrom({ outside }: LayeredBody, at: Vec3): Vec3 {
  const risesAlong = (way: Vec3): number => outside(add(at, scale(way, HOUSE.step)), Infinity) - outside(add(at, scale(way, -HOUSE.step)), Infinity);
  return normalize([risesAlong([1, 0, 0]), risesAlong([0, 1, 0]), risesAlong([0, 0, 1])]);
}

function missesOf(solid: Solid): { readonly seen: number; readonly missed: number } {
  const body = solidBody(solid, house.house);
  if (!body || isHair(solid)) return { seen: 0, missed: 0 };
  const within = withinOf(solid);
  let [faces, seen, missed] = [0, 0, 0];
  facesOf(solid, { house: house.house, among: [solid], trodden, own: 0.3, pixel: pixelFrom(HOUSE.seenFrom), emit: (corners) => {
    if (faces++ % HOUSE.each) return;
    const middle = scale(corners.reduce<Vec3>((sum, { at }) => add(sum, at), [0, 0, 0]), 1 / corners.length);
    const steps = Array.from({ length: Math.round(within / HOUSE.step) + 1 }, (_, step) => step * HOUSE.step);
    const sides = new Set([corners[0]!.normal, awayFrom(body, middle)].flatMap((way) => steps.flatMap((step) => [step, -step]).map((step) => isWithin(body, add(middle, scale(way, step))))));
    const isMet = sides.size === 2;
    seen++;
    if (!isMet) missed++;
  } });
  return { seen, missed };
}

test('a hand feels the house where it is seen, every wall, beam and piece of furniture', () => {
  const pieces = new Map<string, { seen: number; missed: number }>();
  house.pieces.forEach(({ name, solids }) => solids.map(missesOf).forEach(({ seen, missed }) => {
    const sum = pieces.get(name) ?? { seen: 0, missed: 0 };
    pieces.set(name, { seen: sum.seen + seen, missed: sum.missed + missed });
  }));
  const off = [...pieces].filter(([, { seen, missed }]) => missed > seen * HOUSE.allowed).map(([name, { seen, missed }]) => `${name}: ${missed} of ${seen}`);
  assert.ok([...pieces.values()].reduce((sum, { seen }) => sum + seen, 0) > 5000);
  assert.deepEqual(off, []);
});

test('no hand goes through a pane of glass', () => {
  const ground = groundOfFrames([framedChalet(house)]);
  const pane = house.pieces.flatMap(({ panes }) => panes).find(({ corners, isInRoom }) => !isInRoom && corners.length === 4)!;
  const [x, y, z] = scale(pane.corners.reduce<Vec3>((sum, corner) => add(sum, corner), [0, 0, 0]), 1 / pane.corners.length);
  assert.ok(ground.touches(add(house.foot, add(scale(house.ahead, x), add(scale(house.up, y), scale(house.aside, z))))));
});
