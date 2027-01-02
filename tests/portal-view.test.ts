/** @central The view through a portal is the view of someone standing on the other side: only its lens follows the camera, everything scattered grows around one point at the exit, and every shader that draws the world is cut at the exit's plane. A new shader must either cut or be named in COVERS_A_PICTURE. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BodyPose } from '../src/engine/body/anatomy.ts';
import { packPortals, portalsShown } from '../src/engine/gpu/portal-pass.ts';
import { PORTAL_FLOATS, PORTAL_SLOTS } from '../src/engine/gpu/shaders/portal.wgsl.ts';
import type { FrameView } from '../src/engine/gpu/view.ts';
import { cameraBeyond, lensOf, withPortals } from '../src/app/portal-views.ts';
import { add, distanceBetween, dot, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { backOf, clipPlaneOf, PORTAL, portalOn } from '../src/engine/world/portal.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';
import type { Sight } from '../src/engine/world/voxel-sight.ts';
import { SHADERS } from '../verify/shader-sources.ts';

const COVERS_A_PICTURE = ['far clouds alone', 'ground light alone', 'wood mist', 'golden mist', 'fall mist', 'cloudscape sky', 'cloudscape shade', 'cloudscape composite', 'root mist', 'closing root mist', 'glass', 'glass light', 'portal', 'mouth', 'composite', 'salt film', 'hyperdrive', 'hyperdrive sky', 'sky', 'screen cover', 'ship interior laid', 'occlusion', 'occlusion pool', 'settle', 'bloom bright', 'bloom gather', 'bloom spread', 'sun shafts', 'sun shafts pool', 'eye', 'grade', 'telescope', 'lens residue', 'prism lights', 'prism flares', 'prism', 'void mask', 'black being', 'light trails shining', 'light trails fine', 'light trails long', 'halo', 'whale nebula', 'rays over land', 'whale silhouette', 'ship silhouette', 'great ship silhouette', 'giant silhouette', 'boat silhouette', 'glider silhouette', 'airship silhouette', 'sand bed', 'ship drag', 'cloud shade', 'white room', 'white side', 'white side, shown', 'white room being', 'molecule', 'moleculeMirror', 'stained glass', 'gallery works', 'gallery works made smaller', 'gallery views'];
const RAYS_FROM_THE_EXIT = ['wood mist', 'golden mist', 'fall mist', 'cloudscape sky', 'cloudscape composite', 'root mist', 'closing root mist', 'composite', 'salt film', 'sky', 'whale nebula', 'rays over land'];

const near = portalOn([0, PLANET.radius, 0], [0, PLANET.radius, 10]);
const far = portalOn([PLANET.radius, 0, 0], [PLANET.radius, 10, 0]);
const sight = { clear: () => true } as unknown as Sight;
const standing = add(add(near.origin, scale(near.normal, 9)), scale(near.right, 2));

function seenWith(eye: Vec3, walker: Vec3 = standing): FrameView {
  const camera = { eye, target: near.origin, up: near.up, fieldOfView: 1 };
  const view = { ...lensOf(camera, 1.6), portals: [near, far], walker, centre: walker } as unknown as FrameView;
  return withPortals(view, { camera, body: {} as BodyPose, aspect: 1.6, blend: 1, span: 1 / 60, detail: 1, lag: null, emergingFrom: null, ownBodyShown: 1 }, { pair: { near, far }, arches: [near, far], sight, isLand: () => false });
}

const eyeAt = (turn: number, metres: number): Vec3 => add(add(near.origin, scale(near.up, 1)), add(scale(near.normal, Math.cos(turn) * metres), scale(near.right, Math.sin(turn) * metres)));

test('turning the camera moves only the lens of the view beyond: what grows there, where it is cut and who stands in it stay the same', () => {
  const first = seenWith(eyeAt(0, 12)).window!.beyond;
  for (const turn of [-1.1, -0.6, -0.2, 0.3, 0.8, 1.2]) {
    const { beyond } = seenWith(eyeAt(turn, 12)).window!;
    assert.deepEqual([beyond.centre, beyond.clip, beyond.walker, beyond.figure], [first.centre, first.clip, first.walker, first.figure], `changed at ${turn}`);
    const camera = { eye: eyeAt(turn, 12), target: near.origin, up: near.up, fieldOfView: 1 };
    assert.deepEqual(beyond.camera, cameraBeyond(camera, near, far).eye);
  }
});

test('the world beyond grows around the foot of the exit, whatever ground that is', () => {
  const { centre, clip } = seenWith(eyeAt(0.4, 30)).window!.beyond;
  assert.ok(distanceBetween(centre, scale(normalize(far.origin), PLANET.radius)) < PORTAL.sunk + 1e-6);
  assert.deepEqual(clip, clipPlaneOf(far));
});

test('a being halfway through is shown in the window from either face', () => {
  for (const face of [near, backOf(near)]) {
    const feet = add(near.origin, add(scale(near.up, PORTAL.sunk - PORTAL.height / 2), scale(face.normal, 0.3)));
    const shown = seenWith(add(add(near.origin, scale(face.normal, 6)), scale(near.up, 0.5)), feet);
    assert.ok(shown.window?.beyond.figure, `missing from the face looking ${dot(face.normal, near.normal)}`);
  }
});

const isDrawing = (code: string): boolean => code.includes('@fragment');

test('every shader that draws the world is cut at the exit plane', () => {
  const uncut = Object.entries(SHADERS).filter(([name, code]) => isDrawing(code) && !COVERS_A_PICTURE.includes(name) && code.split('cutAway(').length <= 2);
  assert.deepEqual(uncut.map(([name]) => name), [], 'these draw in front of the exit: call cutAway(world)');
});

test('every ray into the sea, the air and the nebulae starts at the exit plane', () => {
  for (const name of RAYS_FROM_THE_EXIT) assert.ok(SHADERS[name]!.split('entryMetres(').length > 2, `${name} starts its rays at the eye`);
});

test('nothing fades with distance from the being: scattered things grow and fade around the same centre', () => {
  for (const [name, code] of Object.entries(SHADERS)) assert.doesNotMatch(code, /smoothstep\([^\n]*frame\.walker/, `${name} fades around frame.walker, use frame.centre`);
});

test('an open portal hides the lines of the portals behind it: portals are drawn farthest first, and the window stays with its own portal', () => {
  const standing = [6, 60, 20].map((metres) => ({ ...near, origin: add(near.origin, [0, 0, metres]) }));
  const packed = packPortals(standing, 0, near.origin, new Float32Array(PORTAL_SLOTS * PORTAL_FLOATS));
  const drawn = standing.map((_, slot) => ({ metres: Math.round(packed[slot * PORTAL_FLOATS + 2]! - near.origin[2]), isOpen: packed[slot * PORTAL_FLOATS + 3] === 1 }));
  assert.deepEqual(drawn, [{ metres: 60, isOpen: false }, { metres: 20, isOpen: false }, { metres: 6, isOpen: true }]);
});

test('only portals that reach into the picture take a place to be drawn, and the open one keeps its own', () => {
  const lens = lensOf({ eye: eyeAt(0, 12), target: near.origin, up: near.up, fieldOfView: 1 }, 1.6);
  const aside = (metres: number): typeof near => ({ ...near, origin: add(near.origin, scale(near.right, metres)) });
  const behind = { ...near, origin: add(near.origin, scale(near.normal, 40)) };
  const atTheEdge = aside(Math.tan(0.5) * 1.6 * 12);
  const shown = portalsShown([behind, aside(60), atTheEdge, near], 3, lens);
  assert.deepEqual(shown, { portals: [atTheEdge, near], open: 1 });
  assert.deepEqual(portalsShown([behind], undefined, lens), { portals: [], open: undefined });
});

test('a being that has faded from its own sight is as it was for everyone else: same pose, same shadow, same place', () => {
  const eye = eyeAt(0.3, 12);
  const camera = { eye, target: near.origin, up: near.up, fieldOfView: 1 };
  const [figureBones, casting] = [new Float32Array(8).fill(3), []];
  const seenBy = (ownBodyShown: number): FrameView => withPortals({ ...lensOf(camera, 1.6), portals: [near, far], walker: standing, centre: standing, figureBones, casting, ownBodyShown } as unknown as FrameView, { camera, body: {} as BodyPose, aspect: 1.6, blend: 1, span: 1 / 60, detail: 1, lag: null, emergingFrom: null, ownBodyShown }, { pair: { near, far }, arches: [near, far], sight, isLand: () => false });
  const [own, others] = [seenBy(0), seenBy(1)];
  const { window: ownWindow, ...ownRest } = own;
  const { window: othersWindow, ...othersRest } = others;
  assert.deepEqual({ ...ownRest, ownBodyShown: 1 }, othersRest);
  assert.deepEqual({ ...ownWindow!.beyond, ownBodyShown: 1 }, othersWindow!.beyond);
});
