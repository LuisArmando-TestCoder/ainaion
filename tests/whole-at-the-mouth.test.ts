/** @central Nobody loses a part of himself at a wormhole. He walks into the ball, in at a slant and closely past it on either side, slowly and fast, and he jumps and slides through it, while the camera follows. In every picture every part of his body has to be drawn where it stands: outside, or beyond through a mouth that shows the other world straight. Only what the ball really stands before may be hidden. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFollowCamera } from '../src/app/follow-camera.ts';
import { createPortalTravel } from '../src/app/portal-travel.ts';
import { MOUTH_VIEW } from '../src/app/mouth-views.ts';
import { lensOf, withPortals } from '../src/app/portal-views.ts';
import type { BodyPose } from '../src/engine/body/anatomy.ts';
import type { FigureShot, FrameView } from '../src/engine/gpu/view.ts';
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import type { WalkerState } from '../src/engine/physics/index.ts';
import { footOf, type Plane, projected } from '../src/engine/world/portal.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';
import type { Sight } from '../src/engine/world/voxel-sight.ts';
import { mouthOn, WORMHOLE } from '../src/engine/world/wormhole.ts';

const STEP = 1 / 60;
const BODIES = {
  walks: { tall: [0.05, 0.4, 0.8, 1.2, 1.75], wide: [-0.4, 0, 0.4], stride: [-0.6, -0.3, 0, 0.3, 0.6] },
  jumps: { tall: [0.05, 0.4, 0.8, 1.2, 1.75], wide: [-0.6, 0, 0.6], stride: [-0.7, -0.35, 0, 0.35, 0.7] },
  slides: { tall: [0.05, 0.3, 0.6, 0.95], wide: [-0.5, 0, 0.5], stride: [-1, -0.5, 0, 0.5, 1] },
} as const;
const JUMP = { high: 1.1, long: 4.5 } as const;
const near = mouthOn([0, PLANET.radius, 0], [0, PLANET.radius, 10]);
const far = mouthOn([PLANET.radius, 0, 0], [PLANET.radius, 7, 7]);
const pair = { near, far };
const openAir = { clear: () => true, clearShare: () => 1 } as unknown as Sight;

interface Walk {
  readonly pace: number;
  readonly aside: number;
  readonly goesThrough: boolean;
  readonly way?: keyof typeof BODIES;
}

interface Shot {
  readonly view: FrameView;
  readonly parts: readonly Vec3[];
  readonly isBeyond: boolean;
  readonly metres: number;
}

const THROUGH: readonly Walk[] = [1.6, 5, 11].flatMap((pace) => [0, 0.7, -0.9].map((aside) => ({ pace, aside, goesThrough: true })));
const JUMPS: readonly Walk[] = [3.2, 6, 9].flatMap((pace) => [0, 0.6].map((aside) => ({ pace, aside, goesThrough: true, way: 'jumps' as const })));
const SLIDES: readonly Walk[] = [3, 6, 9].flatMap((pace) => [0, -0.6].map((aside) => ({ pace, aside, goesThrough: true, way: 'slides' as const })));
const BESIDE: readonly Walk[] = [1.6, 7].flatMap((pace) => [2, -2.2, 2.6].map((aside) => ({ pace, aside, goesThrough: false })));

const bodyAt = (feet: Vec3, heading: Vec3, way: keyof typeof BODIES): readonly Vec3[] => {
  const up = normalize(feet);
  const right = cross(heading, up);
  const body = BODIES[way];
  return body.tall.flatMap((tall) => body.wide.flatMap((wide) => body.stride.map((ahead) => add(feet, add(scale(up, tall), add(scale(right, wide), scale(heading, ahead)))))));
};

function liftAt(way: keyof typeof BODIES, walked: number, until: number): number {
  const along = (walked - until) / JUMP.long + 0.5;
  return way === 'jumps' && along > 0 && along < 1 ? 4 * JUMP.high * along * (1 - along) : 0;
}

function filmed({ pace, aside, way = 'walks' }: Walk): readonly Shot[] {
  const camera = createFollowCamera(openAir, 1);
  let heading = scale(near.normal, -1);
  let position = scale(normalize(add(footOf(near), add(scale(near.right, aside), scale(near.normal, 7 + pace)))), PLANET.radius);
  const travel = createPortalTravel(() => pair, { being: [({ point, direction }) => { [position, heading] = [point(position), direction(heading)]; }], camera: [camera.carry] });
  const shots: Shot[] = [];
  for (let walked = 0; walked < 14 + pace; walked += pace * STEP) {
    const before = position;
    position = scale(normalize(add(position, scale(heading, pace * STEP))), PLANET.radius + liftAt(way, walked, 7 + pace - WORMHOLE.radius));
    travel.beingMoved(before, position);
    const followed = travel.followed({ position, forward: heading, speed: pace, grounded: liftAt(way, walked, 7 + pace - WORMHOLE.radius) === 0, fallSpeed: 0, phase: 0 } as unknown as WalkerState, heading);
    camera.update(followed.walker, { heading: followed.heading, yaw: 0, pitch: 0, zoom: 1, resting: false }, STEP);
    camera.aim(travel.squeezedEye(camera.pose(), STEP));
    travel.cameraMoved(camera.pose().eye, followed.walker.position);
    if (walked < pace) continue;
    const pose = camera.pose();
    const plain = { ...lensOf(pose, 1.6), portals: [near, far], walker: position, centre: position } as unknown as FrameView;
    const view = withPortals(plain, { camera: pose, body: {} as BodyPose, aspect: 1.6, blend: 1, span: STEP, detail: 1, lag: travel.lag(), emergingFrom: travel.emergingFrom(), ownBodyShown: 1 }, { pair, arches: [near, far], sight: openAir });
    shots.push({ view, parts: bodyAt(position, heading, way), isBeyond: travel.lag() !== null, metres: Math.min(distanceBetween(position, footOf(near)), distanceBetween(position, footOf(far))) });
  }
  return shots;
}

const isKept = (clip: Plane, [x, y, z]: Vec3): boolean => clip[0] * x + clip[1] * y + clip[2] * z + clip[3] >= 0;

interface Chord {
  readonly surface: number;
  readonly deepest: number;
}

function chordThrough(ball: { readonly middle: Vec3; readonly radius: number }, eye: Vec3, at: Vec3): Chord | null {
  const toward = normalize(sub(at, eye));
  const offset = sub(ball.middle, eye);
  const middle = dot(offset, toward);
  const deep = ball.radius ** 2 - (dot(offset, offset) - middle ** 2);
  return deep <= 0 || middle <= 0 ? null : { surface: middle - Math.sqrt(deep), deepest: Math.min(middle + Math.sqrt(deep), dot(offset, offset) / middle) };
}

type Fate = 'drawn' | 'behind the ball' | 'gone';

const pixelOf = (lens: ArrayLike<number>, at: Vec3): readonly [number, number] => {
  const [x, y, w] = projected(lens, at);
  return [x / w, y / w];
};

function fateOf({ view, isBeyond }: Shot, part: Vec3): Fate {
  const figure: FigureShot = view.figure!;
  const mouth = view.window?.mouth;
  if (!mouth) return isKept(figure.clip, part) ? 'drawn' : 'gone';
  const [x, y, z] = figure.ball ?? [0, 0, 0, 0];
  const chord = chordThrough({ middle: [x, y, z], radius: mouth.radius }, figure.camera, part);
  const away = distanceBetween(part, figure.camera);
  const isBefore = !chord || away <= chord.surface || (figure.ball !== undefined && away < chord.deepest);
  if ((isKept(figure.clip, part) && isBefore) || (figure.ball !== undefined && !chord)) return 'drawn';
  const beyond = view.window.beyond;
  const isStraight = mouth.straight.share > 0.99;
  if (isStraight && chord && beyond.figure && isKept(beyond.figure.clip, part) && isKept(beyond.clip, part)) {
    const [here, there] = [pixelOf(figure.viewProjection, part), pixelOf(beyond.figure.viewProjection, part)];
    const isOnScreen = Math.max(...here.map(Math.abs)) <= 1;
    const isAligned = [0, 1].every((axis) => Math.abs(there[axis]! * MOUTH_VIEW.spareStraight - here[axis]!) < 0.02);
    if (!isOnScreen || isAligned) return 'drawn';
  }
  return isBeyond ? 'gone' : 'behind the ball';
}

const nameOf = ({ pace, aside, way = 'walks' }: Walk): string => `he ${way} at ${pace} m/s, ${aside} m aside`;

test('walking into a ball, every part of him stays in the picture until the camera has followed', () => {
  for (const walk of THROUGH) {
    const shots = filmed(walk);
    assert.ok(shots.some(({ isBeyond }) => isBeyond) && !shots.at(-1)!.isBeyond, `${nameOf(walk)} he never went through`);
    for (const shot of shots) {
      const lost = shot.parts.filter((part) => fateOf(shot, part) !== 'drawn').length;
      assert.equal(lost, 0, `${nameOf(walk)}: ${lost} of ${shot.parts.length} parts are gone ${shot.metres.toFixed(2)} m from the ball's foot, ${shot.isBeyond ? 'beyond' : 'before'} it`);
    }
  }
});

test('jumping and sliding into a ball, every part of him stays in the picture as well', () => {
  for (const walk of [...JUMPS, ...SLIDES]) {
    const shots = filmed(walk);
    assert.ok(shots.some(({ isBeyond }) => isBeyond) && !shots.at(-1)!.isBeyond, `${nameOf(walk)} but never went through`);
    for (const shot of shots) {
      const lost = shot.parts.filter((part) => fateOf(shot, part) !== 'drawn').length;
      assert.equal(lost, 0, `${nameOf(walk)}: ${lost} of ${shot.parts.length} parts are gone ${shot.metres.toFixed(2)} m from the ball's foot, ${shot.isBeyond ? 'beyond' : 'before'} it`);
    }
  }
});

test('passing beside a ball he is never cut, only hidden where it stands before him', () => {
  for (const walk of BESIDE) {
    for (const shot of filmed(walk)) {
      assert.ok(!shot.isBeyond, `${nameOf(walk)} he fell in`);
      const gone = shot.parts.filter((part) => fateOf(shot, part) === 'gone').length;
      assert.equal(gone, 0, `${nameOf(walk)}: ${gone} parts are gone ${shot.metres.toFixed(2)} m from the ball's foot`);
      const ahead = sub(near.origin, shot.view.camera);
      const hidden = shot.parts.filter((part) => fateOf(shot, part) === 'behind the ball' && distanceBetween(part, near.origin) < WORMHOLE.radius && dot(sub(part, shot.view.camera), ahead) < dot(ahead, ahead) * 0.985).length;
      assert.equal(hidden, 0, `${nameOf(walk)}: ${hidden} parts reaching into the near half of the ball are hidden`);
    }
  }
});

test('the ball straightens without a leap as he comes near, and is bent again when he has gone', () => {
  for (const walk of [...THROUGH, ...JUMPS, ...SLIDES, ...BESIDE]) {
    const seen = filmed(walk).map(({ view }) => view.window);
    const shareOf = (at: number): number => seen[at]!.mouth!.straight.share;
    assert.equal(shareOf(0), 0, nameOf(walk));
    seen.slice(1).forEach((window, at) => {
      if (!window || window.portal !== seen[at]?.portal) return;
      const leap = Math.abs(shareOf(at + 1) - shareOf(at));
      assert.ok(leap < 0.08 + 2 * walk.pace * STEP, `${nameOf(walk)}: from ${shareOf(at).toFixed(2)} to ${shareOf(at + 1).toFixed(2)} in one picture`);
    });
  }
});
