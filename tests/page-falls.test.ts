/** @central Holds how a loose page of the book comes into the world: only where someone looks, from above the picture, as softly as a leaf, down onto whatever ground is there, where it slides as far as the slope and the ground let it. And it holds that a page can always be had, whether it met water, a hole or nobody's eyes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lensOf } from '../src/app/portal-views.ts';
import { add, distanceBetween, dot, length, normalize, rotateByQuaternion, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createPageGathering, createRigidBodies, type Ground, PAGE_FALL, PAGE_GATHERING, type PageGathering } from '../src/engine/physics/index.ts';
import { diceOf, entryOver, GRASS, type PageView, PURE, seenBy } from '../src/engine/world/index.ts';

const RADIUS = 420;
const STEP = 1 / 60;
const FEET: Vec3 = [0, RADIUS, 0];
const HIP = { at: [0, RADIUS + 1, 0], turn: [0, 0, 0, 1], size: 0.17 } as const;
const PLACE = { chapter: 'o', at: FEET, isFree: () => true } as const;

const looking = (way: Vec3, feet: Vec3 = FEET): PageView => {
  const up = normalize(feet);
  const target = add(feet, scale(up, 1.3));
  const eye = add(target, add(scale(normalize(way), -4.5), scale(up, 1.2)));
  return { eye, toward: sub(target, eye), sees: seenBy(lensOf({ eye, target, up, fieldOfView: 0.9 }, 16 / 9)), isClear: () => true };
};
const AHEAD = looking([1, 0, 0]);
const BEHIND = looking([-1, 0, 0]);
const FLAT: Ground = { under: () => ({ radius: RADIUS }), mixAt: () => PURE.grass };
const sloping = (degrees: number, kind: keyof typeof PURE): Ground => ({
  under: (way) => ({ radius: RADIUS - Math.tan((degrees * Math.PI) / 180) * normalize(way)[0] * RADIUS }),
  mixAt: () => PURE[kind],
});

interface Life {
  readonly pages: PageGathering;
  readonly live: (view: PageView, seconds: number, look?: () => void, being?: Vec3) => void;
  readonly at: () => Vec3 | undefined;
}

function lifeOn(ground: Ground, seed = 1, wind: Vec3 = [0, 0, 0]): Life {
  const pages = createPageGathering({ groundUnder: () => ground, windAt: () => wind, chance: diceOf(seed, 3) });
  const rigid = createRigidBodies();
  pages.company.enter(rigid);
  pages.lay(PLACE);
  return {
    pages,
    at: () => pages.lying()[0]?.at,
    live: (view, seconds, look = () => undefined, being = FEET) => {
      for (let spent = 0; spent < seconds; spent += STEP) {
        pages.company.act({ at: being, isLimp: false }, STEP);
        pages.company.follow(rigid.step(ground, STEP));
        pages.step(being, HIP, view, STEP);
        look();
      }
    },
  };
}
const over = (at: Vec3, ground: Ground): number => length(at) - ground.under(at).radius - (ground.mixAt?.(at).grass ?? 0) * PAGE_FALL.bladesHold;

test('a page starts above the picture, comes into it from above and falls as softly as a leaf', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const { pages, live, at } = lifeOn(FLAT, seed);
    const heights: number[] = [];
    let entered = false;
    live(AHEAD, 14, () => {
      const here = at();
      if (!here) return;
      if (heights.length === 0) {
        assert.ok(!AHEAD.sees(here, PAGE_GATHERING.size), 'it begins in plain sight');
        assert.ok(dot(sub(here, FEET), AHEAD.toward) > 0, 'it begins behind the one who looks');
      }
      heights.push(over(here, FLAT));
      entered ||= AHEAD.sees(here, 0);
    });
    assert.ok(entered && pages.lying()[0]!.isStill, `seed ${seed}: it never came to rest in the picture`);
    const airborne = heights.filter((height) => height > 0.4);
    const pace = (airborne[0]! - airborne.at(-1)!) / (airborne.length * STEP);
    assert.ok(pace > 0.6 && pace < 1.8, `seed ${seed}: it falls ${pace} m a second`);
    assert.ok(Math.abs(heights.at(-1)!) < 0.1, `seed ${seed}: it lies ${heights.at(-1)} m over the ground`);
    assert.ok(distanceBetween(pages.lying()[0]!.at, FEET) < 11);
  }
});

test('nothing falls where nobody looks, and a page that is left hanging falls anew before the next look', () => {
  const { pages, live, at } = lifeOn(FLAT);
  live({ ...AHEAD, sees: () => false }, 5);
  assert.equal(at(), undefined);
  live(AHEAD, 2.6);
  const left = at()!;
  live(BEHIND, 1);
  assert.ok(distanceBetween(at()!, left) < 0.05, 'it went on falling unseen');
  live({ ...BEHIND, isClear: () => false }, 2);
  assert.deepEqual([pages.lying().length, pages.waiting().length], [0, 1]);
  live(BEHIND, 14);
  assert.ok(pages.lying()[0]!.isStill && at()![0] < 0, 'it did not come down where the being looks now');
});

test('a page slides down a slope as far as its ground lets it: far on snow, not at all on gentle grass', () => {
  const slid = (degrees: number, kind: keyof typeof PURE): number => {
    const ground = sloping(degrees, kind);
    const { live, at } = lifeOn(ground);
    let landed: Vec3 | undefined;
    live({ ...AHEAD, sees: (middle, reach) => AHEAD.sees(middle, reach) || landed !== undefined }, 12, () => {
      const here = at();
      if (here && over(here, ground) < 0.12) landed ??= here;
    });
    assert.ok(landed && over(at()!, ground) > -0.03, `it went into the ${kind}`);
    return distanceBetween(landed, at()!);
  };
  const [grass, snow] = [slid(12, 'grass'), slid(18, 'snow')];
  assert.ok(grass < 0.8, `on grass it slid ${grass} m`);
  assert.ok(snow > 2 && snow > 3 * grass, `on snow it slid only ${snow} m`);
});

test('a page lies as the ground lies', () => {
  const ground = sloping(14, 'grass');
  const { pages, live } = lifeOn(ground);
  live(AHEAD, 14);
  const { turn } = pages.shown(FEET, 1)[0]!;
  const lean = Math.acos(Math.abs(dot(rotateByQuaternion(turn, [0, 0, 1]), normalize(pages.lying()[0]!.at))));
  assert.ok(Math.abs((lean * 180) / Math.PI - 14) < 5, `it leans ${(lean * 180) / Math.PI} degrees on a slope of 14`);
});

test('a page that comes down in a meadow lies on the blades, where it is seen, and on bare ground it lies flat', () => {
  const heights = ([FLAT, sloping(0, 'rock')] as const).map((ground) => {
    const { live, at } = lifeOn(ground);
    live(AHEAD, 14);
    return length(at()!) - RADIUS;
  });
  assert.ok(heights[0]! > (GRASS.bladeMin + GRASS.bladeMax) / 2 && heights[0]! < GRASS.bladeMax && Math.abs(heights[1]!) < 0.03, `${heights}`);
});

test('a page that meets water stays on top, runs with it, and can be taken there', () => {
  const sea = RADIUS - 0.5;
  let shore = 50;
  const wet: Ground = { under: (way) => ({ radius: normalize(way)[0] * RADIUS > shore ? RADIUS - 3 : RADIUS }), flowAt: (at) => (at[0] > shore ? { radius: sea, runs: [0, 0, 0.5] } : undefined), mixAt: () => PURE.sand };
  const { pages, live, at } = lifeOn(wet, 1);
  live(AHEAD, 3);
  shore = 2;
  live({ ...AHEAD, sees: () => true }, 14);
  assert.ok( length(at()!) > sea - 0.1, 'it sank');
  assert.ok(at()![2] > 3, 'the water does not carry it along');
  assert.equal(pages.near(at()!), 'o');
});

test('a page out of reach or left far behind waits again once nobody looks', () => {
  let deep = 0;
  const pit = lifeOn({ under: (way) => ({ radius: RADIUS - (normalize(way)[0] * RADIUS > 3 ? deep : 0) }), mixAt: () => PURE.rock });
  pit.live(AHEAD, 1);
  deep = 5;
  pit.live({ ...AHEAD, sees: () => true }, 14);
  assert.ok(pit.pages.lying()[0]!.isStill, 'it vanished from the hole before the eyes of whoever looks');
  pit.live({ ...AHEAD, sees: () => false }, 3, () => undefined, [-3, RADIUS, 0]);
  assert.deepEqual([pit.pages.lying().length, pit.pages.waiting().length], [0, 1]);
  const far = lifeOn(FLAT);
  far.live(AHEAD, 14);
  far.live(AHEAD, 3, () => undefined, [0, RADIUS * Math.cos(0.2), RADIUS * Math.sin(0.2)]);
  assert.equal(far.pages.lying().length, 1, 'it vanished before the eyes of whoever looks');
  far.live({ ...AHEAD, sees: () => false }, 3, () => undefined, [0, RADIUS * Math.cos(0.2), RADIUS * Math.sin(0.2)]);
  assert.deepEqual([far.pages.lying().length, far.pages.waiting().length], [0, 1]);
});

test('a page that falls gives way to whoever stands under it', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const { live, at } = lifeOn(FLAT, seed);
    live(AHEAD, 1.5);
    const below = scale(normalize(at()!), RADIUS);
    live(AHEAD, 10, () => {
      const here = at()!;
      const [metres, height] = [length(tangentPart(sub(here, below), [0, 1, 0])), over(here, FLAT)];
      if (height > 0.1 && height < 1.6) assert.ok(metres > 0.3, `seed ${seed}: ${metres} m from the middle of the body`);
    }, below);
  }
});

test('a page never jumps, in the wind neither, and time can be turned back', () => {
  const { pages, live, at } = lifeOn(FLAT, 2, [4, 0, 2]);
  live(AHEAD, 1);
  let before = at()!;
  live(AHEAD, 1);
  const restore = pages.keep();
  const kept = at()!;
  before = kept;
  live(AHEAD, 10, () => {
    assert.ok(distanceBetween(at()!, before) < 0.09, `it jumps ${distanceBetween(at()!, before)} m`);
    before = at()!;
  });
  restore();
  assert.ok(distanceBetween(at()!, kept) < 1e-9);
});

test('where the picture ends at the side there is no way in from above', () => {
  const ground = scale(normalize([9, RADIUS, 0]), RADIUS);
  assert.ok(entryOver(ground, AHEAD));
  const cutOff: PageView = { ...AHEAD, sees: (middle, reach) => middle[2] + length(middle) - RADIUS < 4 + reach };
  assert.equal(entryOver(scale(normalize([9, RADIUS, 1.5]), RADIUS), cutOff), undefined);
});
