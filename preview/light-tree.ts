/** @central A small stage for the tree of light alone: its islet and the light of its own crown, drawn by the very programs of the world and without the caves round it. It exists so that the tree can be judged in seconds. */
import { compiled } from '../src/engine/gpu/late-pipeline.ts';
import { createLightTreeDrawer } from '../src/engine/gpu/light-tree-drawer.ts';
import { FINISH } from '../src/engine/gpu/shaders/finish.wgsl.ts';
import { ROOTS_COMMON_WGSL } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { growLightTree } from '../src/engine/mesh/roots/light-tree-body.ts';
import { FAR_LAKE } from '../src/engine/world/roots/cave-rivers.ts';
import { farFloor } from '../src/engine/world/roots/far-cave.ts';
import { LIGHT_TREE } from '../src/engine/world/roots/light-tree.ts';
import { type Air, openRootsStage, presentStage } from './roots-stage.ts';

const ISLET = { cells: 120, metres: 0.7 } as const;
const CAVE_AIR: Air = { low: [0.012, 0.05, 0.075], high: [0.004, 0.016, 0.03], clearTo: 10, thins: 130, day: 0, exposure: FINISH.exposure };

const GROUND_WGSL = `
${ROOTS_COMMON_WGSL}
struct GroundOut { @builtin(position) clip: vec4f, @location(0) local: vec3f, @location(1) normal: vec3f }
@vertex fn groundVertex(@location(0) at: vec3f, @location(1) normal: vec3f) -> GroundOut {
  return GroundOut(frame.viewProjection * vec4f(rootsWorld(at), 1.0), at, normal);
}
@fragment fn groundFragment(in: GroundOut) -> @location(0) vec4f {
  let speckle = grainAt(in.local * 0.9) * 0.5 + grainAt(in.local.zxy * 2.7 + 0.2) * 0.5;
  let isWet = step(in.local.y, ${(FAR_LAKE.level + 0.02).toFixed(3)});
  let paint = mix(vec3f(0.03, 0.075, 0.025), vec3f(0.01, 0.02, 0.025), isWet) * (0.4 + 1.2 * speckle);
  return vec4f(paint * farLit(in.local, normalize(in.normal), 1.0, UNSHADED), 1.0);
}
`;

const heightAt = (x: number, z: number): number => Math.max(farFloor(x, z), FAR_LAKE.level);
const fromTree = ([x, over, z]: Vec3): Vec3 => [LIGHT_TREE.at[0] + x, heightAt(LIGHT_TREE.at[0] + x, LIGHT_TREE.at[1] + z) + over, LIGHT_TREE.at[1] + z];

function growIslet() {
  const { cells, metres } = ISLET;
  const corners = new Float32Array(cells * cells * 3);
  const normals = new Float32Array(cells * cells * 3);
  const triangles: number[] = [];
  for (let row = 0; row < cells; row++) for (let column = 0; column < cells; column++) {
    const at = row * cells + column;
    const [x, z] = [LIGHT_TREE.at[0] + (column - cells / 2) * metres, LIGHT_TREE.at[1] + (row - cells / 2) * metres];
    corners.set([x, heightAt(x, z), z], at * 3);
    normals.set(normalize([heightAt(x - 0.5, z) - heightAt(x + 0.5, z), 1, heightAt(x, z - 0.5) - heightAt(x, z + 0.5)]), at * 3);
    if (row && column) triangles.push(at, at - 1, at - cells, at - 1, at - cells - 1, at - cells);
  }
  return { corners, normals, triangles: Uint32Array.from(triangles) };
}

export interface Shot {
  readonly eye: Vec3;
  readonly target: Vec3;
}

await presentStage('lightTree', async () => {
  const { device, layout, space, drawnBy, filled, shoot } = await openRootsStage(CAVE_AIR);
  const ground = drawnBy('islet', GROUND_WGSL, ['groundVertex', 'groundFragment'], [0, 1].map((shaderLocation): GPUVertexBufferLayout => ({ arrayStride: 12, attributes: [{ shaderLocation, offset: 0, format: 'float32x3' }] })), [layout]);
  const tree = createLightTreeDrawer(device, layout, space);
  await compiled(device);
  const islet = growIslet();
  const [corners, normals, triangles] = [filled(islet.corners, GPUBufferUsage.VERTEX), filled(islet.normals, GPUBufferUsage.VERTEX), filled(islet.triangles, GPUBufferUsage.INDEX)];
  tree.fill(growLightTree());
  return {
    shoot: ({ eye, target }: Shot, width: number, height: number) => shoot({ from: fromTree(eye), to: fromTree(target), width, height }, ({ pass, from, planes }) => {
      pass.setPipeline(ground.now);
      pass.setVertexBuffer(0, corners);
      pass.setVertexBuffer(1, normals);
      pass.setIndexBuffer(triangles, 'uint32');
      pass.drawIndexed(islet.triangles.length);
      return tree.draw(pass, from, planes);
    }),
  };
});
