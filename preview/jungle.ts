/** @central A small stage for the jungle alone: a patch of its real hills with the trees, plants and lawn drawn by the very programs of the world, under a plain sky and without the rest of the planet. It exists so that a tree can be judged in seconds. */
import { compiled } from '../src/engine/gpu/late-pipeline.ts';
import { createJungleDrawer, createJunglePipelines } from '../src/engine/gpu/jungle-drawer.ts';
import { ROOTS_COMMON_WGSL, ROOTS_GRASS_WGSL, ROOTS_LOOK } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { smoothstep } from '../src/engine/math/smoothstep.ts';
import { normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { growJunglePatiently } from '../src/engine/mesh/roots/jungle-grown.ts';
import { type Jungle, sowJunglePatiently } from '../src/engine/mesh/roots/jungle-sown.ts';
import { ROOT_TUFT_FLOATS, sowTile } from '../src/engine/mesh/roots/root-tufts.ts';
import { joinedLays, layRound } from '../src/engine/world/roots/ground-lay.ts';
import { JUNGLE, type JungleKind } from '../src/engine/world/roots/jungle.ts';
import { plainAt } from '../src/engine/world/roots/gorge.ts';
import { OPEN_AIR, openRootsStage, presentStage } from './roots-stage.ts';

const HILLS = { from: [150, -10], cells: 90, metres: 2.5, lawn: 34, scarp: { from: 338, metres: 5, falls: 16 } } as const;

const landAt = (x: number, z: number): number => plainAt(x, z) - HILLS.scarp.falls * smoothstep(HILLS.scarp.from, HILLS.scarp.from + HILLS.scarp.metres, x);

const GROUND_WGSL = `
${ROOTS_COMMON_WGSL}
struct GroundOut { @builtin(position) clip: vec4f, @location(0) local: vec3f, @location(1) normal: vec3f }
@vertex fn groundVertex(@location(0) at: vec3f, @location(1) normal: vec3f) -> GroundOut {
  return GroundOut(frame.viewProjection * vec4f(rootsWorld(at), 1.0), at, normal);
}
@fragment fn groundFragment(in: GroundOut) -> @location(0) vec4f {
  let n = normalize(in.normal);
  let speckle = grainAt(in.local * 0.9) * 0.5 + grainAt(in.local.zxy * 2.7 + 0.2) * 0.5;
  let lit = litByMist(n, 1.0) + vec3f(0.42, 0.31, 0.24) * n.y * roots.across.w + litFromAbove(n, in.local, 1.0, 1.0);
  return vec4f(turfAt(in.local, 1.0, speckle) * lit * 1.15, 1.0);
}
`;

function growHills() {
  const { from: [fromX, fromZ], cells, metres } = HILLS;
  const corners = new Float32Array(cells * cells * 3);
  const normals = new Float32Array(cells * cells * 3);
  const triangles: number[] = [];
  for (let row = 0; row < cells; row++) for (let column = 0; column < cells; column++) {
    const at = row * cells + column;
    const [x, z] = [fromX + column * metres, fromZ + row * metres];
    corners.set([x, landAt(x, z), z], at * 3);
    normals.set(normalize([landAt(x - 1, z) - landAt(x + 1, z), 2, landAt(x, z - 1) - landAt(x, z + 1)]), at * 3);
    if (row && column) triangles.push(at, at - 1, at - cells, at - 1, at - cells - 1, at - cells);
  }
  return { corners, normals, triangles: Uint32Array.from(triangles) };
}

const lineUp = ({ kind, forms, at: [x0, z0] = [200, 90] }: NonNullable<Shot['alone']>): Jungle => {
  const rows = Array.from({ length: forms }, (_, form) => {
    const [x, z] = [x0 + form * 70, z0];
    return [x, landAt(x, z), z, 0.4, 1, 0.35, 0.2, JUNGLE[kind].seen, 0, 0, 0, JUNGLE[kind].yields ? 1 : -1, form, 20, 0, 0];
  });
  return { rows: Float32Array.from(rows.flat()), trunks: new Float32Array(0), lays: joinedLays(rows.map(([x, y, z]) => layRound([x!, y!, z!], 1, (east, _, north) => landAt(east, north)))), runs: rows.map((row, form) => ({ kind, form, centre: [row[0]!, row[1]!, row[2]!], radius: 130, first: form, count: 1 })) };
};

export interface Shot {
  readonly eye: readonly [x: number, over: number, z: number];
  readonly target: readonly [x: number, over: number, z: number];
  readonly alone?: { readonly kind: JungleKind; readonly forms: number; readonly at?: readonly [x: number, z: number] };
  readonly hidesGrass?: boolean;
  readonly being?: readonly [x: number, z: number];
}

async function openStage() {
  const { device, layout, space, drawnBy, filled, shoot: shootStage } = await openRootsStage(OPEN_AIR);
  const tuftLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const ground = drawnBy('ground', GROUND_WGSL, ['groundVertex', 'groundFragment'], [0, 1].map((shaderLocation): GPUVertexBufferLayout => ({ arrayStride: 12, attributes: [{ shaderLocation, offset: 0, format: 'float32x3' }] })), [layout]);
  const grass = drawnBy('grass', ROOTS_GRASS_WGSL, ['grassVertex', 'grassFragment'], [], [layout, tuftLayout]);
  const plants = createJunglePipelines(device, layout);
  await compiled(device);
  const hills = growHills();
  const [corners, normals, triangles] = [filled(hills.corners, GPUBufferUsage.VERTEX), filled(hills.normals, GPUBufferUsage.VERTEX), filled(hills.triangles, GPUBufferUsage.INDEX)];
  const jungle = hurried(sowJunglePatiently(hills, []));
  const grown = hurried(growJunglePatiently());
  const drawerOf = (sown: Jungle) => createJungleDrawer(device, plants, space, sown, grown);
  const wild = drawerOf(jungle);
  const lawnRound = ([x, , z]: Vec3): Float32Array<ArrayBuffer> => {
    const near = Array.from({ length: hills.triangles.length / 3 }, (_, index) => index * 3).filter((at) => Math.hypot(hills.corners[hills.triangles[at]! * 3]! - x, hills.corners[hills.triangles[at]! * 3 + 2]! - z) < HILLS.lawn);
    return Float32Array.from(near.flatMap((first) => [...sowTile({ ...hills, levelAt: () => 1, clue: [0, 0, 0], grassUntil: Infinity }, { first, count: 3 })]));
  };
  const standing = ([x, over, z]: Shot['eye']): Vec3 => [x, landAt(x, z) + over, z];
  const shoot = ({ eye, target, alone, hidesGrass, being }: Shot, width: number, height: number) =>
    shootStage({ from: standing(eye), to: standing(target), being: being && standing([being[0], 0, being[1]]), width, height }, ({ pass, from, planes }) => {
      pass.setPipeline(ground.now);
      pass.setVertexBuffer(0, corners);
      pass.setVertexBuffer(1, normals);
      pass.setIndexBuffer(triangles, 'uint32');
      pass.drawIndexed(hills.triangles.length);
      const drawn = (alone ? drawerOf(lineUp(alone)) : wild).draw(pass, from, planes);
      if (hidesGrass) return drawn;
      const tufts = lawnRound(from);
      pass.setPipeline(grass.now);
      pass.setBindGroup(1, device.createBindGroup({ layout: tuftLayout, entries: [{ binding: 0, resource: { buffer: filled(tufts, GPUBufferUsage.STORAGE) } }] }));
      pass.draw(ROOTS_LOOK.grass.blades * 6, tufts.length / ROOT_TUFT_FLOATS);
      return drawn;
    });
  return { shoot };
}

await presentStage('jungle', openStage);
