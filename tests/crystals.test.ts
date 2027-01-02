/** @central Crystals follow the laws of their matter: glass-clear quartz bends light as it was measured, faces meet at the angles of Steno however tall the crystal, and what is drawn of them depends on the whole picture, on how large they look and on whether anything hides them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCrystalDrawer, type CrystalDrawer } from '../src/engine/gpu/crystal-drawer.ts';
import { createHiddenMemory, HIDDEN_MEMORY } from '../src/engine/gpu/hidden-memory.ts';
import { compiled } from '../src/engine/gpu/late-pipeline.ts';
import type { SceneTargets } from '../src/engine/gpu/scene-targets.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { distanceBetween, dot, type Vec3 } from '../src/engine/math/vec3.ts';
import { crystalField, crystalHabits, type CrystalField } from '../src/engine/mesh/crystal/crystal-field.ts';
import { type Crystal, standsClear } from '../src/engine/world/crystal/crystal-cluster.ts';
import { awayAt, CRYSTAL_HABIT, ROOT_FACE } from '../src/engine/world/crystal/crystal-habit.ts';
import { CRYSTAL_LEVELS, levelFor } from '../src/engine/world/crystal/crystal-levels.ts';
import { cauchyOf, CRYSTAL_MATTERS, CRYSTAL_SORTS, indexAt } from '../src/engine/world/crystal/crystal-matter.ts';
import { inPicture } from '../src/engine/world/in-view.ts';
import { crystalClusters, crystals, CRYSTALS, lightTreeWood } from '../src/engine/world/roots/light-tree.ts';

const MEASURED_QUARTZ = [[0.4, 1.558], [0.436, 1.552], [0.532, 1.547], [0.59, 1.544], [0.633, 1.543], [0.694, 1.541]] as const;
const HABITS = crystalHabits();
const NOTHING = (): unknown => new Proxy(() => undefined, { get: (_, name) => (name === 'then' ? undefined : NOTHING()), apply: () => NOTHING() });
const SCENE = { color: { width: 4, height: 4, createView: NOTHING }, depth: { createView: NOTHING } } as unknown as SceneTargets;
const EYE: Vec3 = [0, 0, 0];
const settled = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const degrees = (one: Vec3, other: Vec3): number => (Math.acos(dot(one, other)) * 180) / Math.PI;

function card(pixels: () => bigint): GPUDevice {
  Object.assign(globalThis, { GPUBufferUsage: { QUERY_RESOLVE: 512, STORAGE: 128, COPY_SRC: 4, COPY_DST: 8, MAP_READ: 1 }, GPUMapMode: { READ: 1 }, GPUShaderStage: { VERTEX: 1, FRAGMENT: 2 }, GPUTextureUsage: { TEXTURE_BINDING: 4, COPY_DST: 2 } });
  const made = new Proxy({}, { get: (_, name) => (name === 'createBuffer' ? ({ size }: GPUBufferDescriptor) => ({ mapAsync: async () => undefined, unmap: () => undefined, destroy: () => undefined, getMappedRange: () => new BigUint64Array(size / 8).fill(pixels()).buffer }) : name === 'createRenderPipelineAsync' ? async ({ label }: { label: string }) => label : NOTHING()) });
  return made as unknown as GPUDevice;
}

interface Drawn {
  readonly levels: readonly string[];
  readonly copies: number;
  readonly triangles: number;
}

async function drawerOf(field: CrystalField, pixels = (): bigint => 1n): Promise<{ readonly drawer: CrystalDrawer; readonly draw: (viewProjection: ArrayLike<number>) => Drawn }> {
  const device = card(pixels);
  const drawer = createCrystalDrawer(device, { label: 'crystals', code: '', layout: {} as GPUBindGroupLayout, worldOf: (spot) => spot });
  await compiled(device);
  drawer.fill(field);
  const draw = (viewProjection: ArrayLike<number>): Drawn => {
    const levels: string[] = [];
    let copies = 0;
    const pass = new Proxy({}, { get: (_, name) => (name === 'setPipeline' ? (level: string) => levels.push(level.split(' ')[1]!) : NOTHING()) }) as GPURenderPassEncoder;
    const encoder = new Proxy({}, { get: (_, name) => (name === 'copyTextureToTexture' ? () => (copies += 1) : name === 'beginRenderPass' ? () => pass : NOTHING()) }) as GPUCommandEncoder;
    const small = drawer.drawSmall(pass, { eye: EYE, viewProjection, sees: inPicture({ viewProjection }) });
    const triangles = small + drawer.drawLarge(encoder, SCENE, undefined, {} as GPUBindGroup);
    return { levels, copies, triangles };
  };
  return { drawer, draw };
}

const lookingTo = (target: Vec3): ReturnType<typeof multiply> => multiply(perspectiveReversedInfinite(1, 1.7, 0.1), lookAt(EYE, target, [0, 1, 0]));
const oneAt = (foot: Vec3): CrystalField => crystalField([{ crystals: [{ foot, toward: [0, 1, 0], tall: 1, girth: 0.2 }], sort: 'quartz', room: 0, light: [0, 0, 0] }]);

test('quartz bends each colour as it was measured in a laboratory', () => {
  const quartz = cauchyOf(CRYSTAL_MATTERS.quartz);
  for (const [wave, index] of MEASURED_QUARTZ) assert.ok(Math.abs(indexAt(quartz, wave) - index) < 2e-3, `${wave}: ${indexAt(quartz, wave)}`);
});

test('every sort bends blue more than red and swallows no more light than there is', () => {
  for (const sort of CRYSTAL_SORTS) {
    const { bends, takes } = CRYSTAL_MATTERS[sort];
    assert.ok(bends.blue > bends.red && bends.red > 1, sort);
    assert.ok(takes.every((share) => share >= 0), sort);
  }
});

test('the faces of every crystal meet at the same angles, however unevenly each has grown', () => {
  const { sides, point: { leans } } = CRYSTAL_HABIT;
  for (const { faces } of HABITS) for (let side = 0; side < sides; side++) {
    assert.ok(Math.abs(degrees(faces[side]!.normal, faces[(side + 1) % sides]!.normal) - 360 / sides) < 1e-6);
    assert.ok(Math.abs(degrees(faces[side]!.normal, faces[side + sides]!.normal) - (90 - leans)) < 1e-6);
  }
});

test('a crystal of any length is closed, stays inside its own faces and turns them all outward', () => {
  for (const { faces, corners } of HABITS) for (const long of [CRYSTAL_HABIT.shortest, 6, 24]) {
    const placed = corners.map(({ at: [x, y, z], rides }): Vec3 => [x, rides ? y + long : y, z]);
    for (const at of placed) for (const face of faces) assert.ok(dot(face.normal, at) < awayAt(face, long) + 1e-4);
    let volume = 0;
    for (let corner = 0; corner < placed.length; corner += 3) {
      const [[ax, ay, az], b, c] = placed.slice(corner, corner + 3) as [Vec3, Vec3, Vec3];
      const [px, py, pz] = [b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0]];
      const part = (ax * px + ay * py + az * pz) / 6;
      assert.ok(part >= -1e-6 || corners[corner]!.face === ROOT_FACE, `a face looks inward at length ${long}`);
      volume += part;
    }
    assert.ok(volume > long && volume < 4 * long, `volume ${volume} at length ${long}`);
  }
});

test('the ball a cluster is looked for by holds every corner of its crystals', () => {
  const clusters = crystalClusters();
  const { runs } = crystalField(clusters);
  const widest = Math.max(...HABITS.flatMap(({ corners }) => corners.map(({ at: [x, , z] }) => Math.hypot(x, z))));
  clusters.forEach(({ crystals }, which) => {
    const { middle, reach } = runs[which]!;
    for (const { foot, toward, tall, girth } of crystals) for (const up of [0, tall / Math.hypot(...toward)]) {
      const end: Vec3 = [foot[0] + toward[0] * up, foot[1] + toward[1] * up, foot[2] + toward[2] * up];
      assert.ok(distanceBetween(end, middle) + girth * Math.max(1, widest) <= reach + 1e-6 + girth * 0.2, `cluster ${which}`);
    }
  });
});

test('no crystal grows into the wood of the tree of light, and every cluster still finds a place', () => {
  const leaning: Crystal = { foot: [0, 0, 0], toward: [1, 1, 0], tall: 4, girth: 0.2 };
  assert.deepEqual([[2, 0], [-1, 0], [2, 0.6]].map(([x, z]) => standsClear(leaning, [{ x: x!, z: z!, girth: 0.3 }])), [false, true, true]);
  const wood = lightTreeWood();
  assert.ok(crystals().every((crystal) => standsClear(crystal, wood)));
  assert.equal(crystalClusters().length, CRYSTALS.clusters);
  assert.ok(crystalClusters().every(({ crystals: grown }) => grown.length >= CRYSTALS.each[0]));
});

test('a crystal is worked at harder the larger it looks, and a hidden one never vanishes', () => {
  const steps = Array.from({ length: 200 }, (_, step) => 0.001 * 1.05 ** step);
  const ranks = steps.map((large) => [undefined, 'plain', 'clear', 'spectral'].indexOf(levelFor(large, false)));
  assert.ok(ranks.every((rank, step) => step === 0 || rank >= ranks[step - 1]!));
  assert.deepEqual([ranks[0], ranks.at(-1)], [0, 3]);
  for (const large of steps) assert.equal(levelFor(large, true), large < CRYSTAL_LEVELS.gone ? undefined : 'plain');
});

test('a crystal is drawn wherever in the picture it stands, not only in the middle, and nowhere else', async () => {
  const { draw } = await drawerOf(oneAt([0, -0.5, -3]));
  for (const aside of [0, 1, 2, -2, 2.4, -2.4]) assert.ok(draw(lookingTo([aside, 0, -3])).triangles > 0, `looking ${aside} m past it`);
  for (const away of [[0, 0, 3], [9, 0, 0], [-9, 0, 1], [0, 9, 1]] as const) assert.deepEqual(draw(lookingTo(away)), { levels: [], copies: 0, triangles: 0 });
});

test('the picture is copied for a crystal close by and never for one that looks small', async () => {
  const near = await drawerOf(oneAt([0, -0.5, -2]));
  assert.deepEqual([near.draw(lookingTo([0, 0, -1]))].map(({ levels, copies }) => [levels, copies]), [[['spectral'], 2]]);
  const far = await drawerOf(oneAt([0, -0.5, -40]));
  assert.deepEqual([far.draw(lookingTo([0, 0, -1]))].map(({ levels, copies }) => [levels, copies]), [[['plain'], 0]]);
});

test('a crystal behind a wall is drawn plainly without a copy, and wakes when it shows again', async () => {
  let pixels = 0n;
  const { draw } = await drawerOf(oneAt([0, -0.5, -2]), () => pixels);
  const look = async (): Promise<string> => {
    const { levels, copies, triangles } = draw(lookingTo([0, 0, -1]));
    assert.ok(triangles > 0);
    await settled();
    return `${levels.join()} ${copies}`;
  };
  const pictures: string[] = [];
  for (let picture = 0; picture < 12; picture++) pictures.push(await look());
  assert.deepEqual([pictures[0], pictures.at(-1)], ['spectral 2', 'plain 0']);
  pixels = 1n;
  const after: string[] = [];
  for (let picture = 0; picture < 4; picture++) after.push(await look());
  assert.equal(after.at(-1), 'spectral 2');
});

test('what was not counted a moment ago is never taken for hidden', async () => {
  const memory = createHiddenMemory(card(() => 0n), 1);
  const encoder = NOTHING() as GPUCommandEncoder;
  const picture = async (counted: readonly number[]): Promise<boolean> => {
    memory.begin();
    await settled();
    const isHidden = memory.isHidden(0);
    memory.gather(encoder, counted);
    return isHidden;
  };
  for (let shown = 0; shown < 4; shown++) await picture([0]);
  assert.equal(await picture([0]), true);
  await picture([]);
  assert.equal(await picture([]), false);
  for (let shown = 0; shown <= HIDDEN_MEMORY.trusts; shown++) await picture([]);
  assert.equal(await picture([0]), false);
});
