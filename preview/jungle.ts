/** @central A small stage for the jungle alone: a patch of its real hills with the trees, plants and lawn drawn by the very programs of the world, under a plain sky and without the rest of the planet. It exists so that a tree can be judged in seconds. */
import { createCloudNoise } from '../src/engine/gpu/cloud-noise.ts';
import { createCaptureTexture, readTexture } from '../src/engine/gpu/capture.ts';
import { compiled, renderPipeline } from '../src/engine/gpu/late-pipeline.ts';
import { createGpuContext } from '../src/engine/gpu/context.ts';
import { FRAME } from '../src/engine/gpu/frame-layout.ts';
import { createJungleDrawer, createJunglePipelines } from '../src/engine/gpu/jungle-drawer.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from '../src/engine/gpu/scene-targets.ts';
import { ROOTS_COMMON_WGSL, ROOTS_FRAME, ROOTS_GRASS_WGSL, ROOTS_LOOK } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { aheadPlane, sidePlanes } from '../src/engine/math/frustum.ts';
import { invert, lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { add, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { growJunglePatiently } from '../src/engine/mesh/roots/jungle-grown.ts';
import { type Jungle, sowJunglePatiently } from '../src/engine/mesh/roots/jungle-sown.ts';
import { ROOT_TUFT_FLOATS, sowTile } from '../src/engine/mesh/roots/root-tufts.ts';
import { groundRound, JUNGLE, JUNGLE_LAND, type JungleKind } from '../src/engine/world/roots/jungle.ts';
import { plainAt } from '../src/engine/world/roots/gorge.ts';
import { ROOT_SPACE, rootSpace } from '../src/engine/world/roots/root-space.ts';

const STAGE = { from: [150, -10], cells: 90, metres: 2.5, sun: [0.5, 0.62, -0.6], sunlight: [3.4, 2.9, 2.2], sky: [0.3, 0.36, 0.5], seconds: 12, spread: 0.9, near: 0.05, lawn: 34 } as const;

const GROUND_WGSL = `
${ROOTS_COMMON_WGSL}
struct GroundOut { @builtin(position) clip: vec4f, @location(0) local: vec3f, @location(1) normal: vec3f }
@vertex fn groundVertex(@location(0) at: vec3f, @location(1) normal: vec3f) -> GroundOut {
  return GroundOut(frame.viewProjection * vec4f(rootsWorld(at), 1.0), at, normal);
}
@fragment fn groundFragment(in: GroundOut) -> @location(0) vec4f {
  let n = normalize(in.normal);
  let speckle = grainAt(in.local * 0.9) * 0.5 + grainAt(in.local.zxy * 2.7 + 0.2) * 0.5;
  let lit = litByMist(n, 1.0) + vec3f(0.42, 0.31, 0.24) * n.y * roots.across.w + litFromAbove(n, in.local, 1.0);
  return vec4f(turfAt(in.local, 1.0, speckle) * lit * 1.15, 1.0);
}
`;

const FINISH_WGSL = `
@group(0) @binding(0) var color: texture_2d<f32>;
@group(0) @binding(1) var depth: texture_depth_2d;
@vertex fn cover(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  return vec4f(f32(index & 1u) * 4.0 - 1.0, f32(index >> 1u) * 4.0 - 1.0, 0.0, 1.0);
}
@fragment fn finish(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let spot = vec2i(at.xy);
  let deep = textureLoad(depth, spot, 0);
  let sky = mix(vec3f(0.85, 0.82, 0.74), vec3f(0.3, 0.45, 0.72), clamp(1.0 - at.y / f32(textureDimensions(color).y) * 1.3, 0.0, 1.0));
  let metres = ${STAGE.near} / max(deep, 1e-6);
  let mist = select(1.0 - exp(-max(metres - 14.0, 0.0) / 260.0), 1.0, deep == 0.0);
  let seen = mix(textureLoad(color, spot, 0).rgb, sky, mist);
  let toned = (seen * (2.51 * seen + 0.03)) / (seen * (2.43 * seen + 0.59) + 0.14);
  return vec4f(pow(clamp(toned, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)), 1.0);
}
`;

function growHills() {
  const { from: [fromX, fromZ], cells, metres } = STAGE;
  const corners = new Float32Array(cells * cells * 3);
  const normals = new Float32Array(cells * cells * 3);
  const triangles: number[] = [];
  for (let row = 0; row < cells; row++) for (let column = 0; column < cells; column++) {
    const at = row * cells + column;
    const [x, z] = [fromX + column * metres, fromZ + row * metres];
    corners.set([x, plainAt(x, z), z], at * 3);
    normals.set(normalize([plainAt(x - 1, z) - plainAt(x + 1, z), 2, plainAt(x, z - 1) - plainAt(x, z + 1)]), at * 3);
    if (row && column) triangles.push(at, at - 1, at - cells, at - 1, at - cells - 1, at - cells);
  }
  return { corners, normals, triangles: Uint32Array.from(triangles) };
}

const lineUp = (kind: JungleKind, forms: number): Jungle => {
  const [x0, z0] = [200, 90];
  const rows = Array.from({ length: forms }, (_, form) => {
    const [x, z] = [x0 + form * 70, z0];
    return [x, plainAt(x, z), z, 0.4, 1, 0.35, 0.2, JUNGLE[kind].seen, 0, 0, 0, JUNGLE[kind].yields ? 1 : -1, ...groundRound([x, plainAt(x, z), z], JUNGLE_LAND.rootsReach, (east, _, north) => plainAt(east, north))];
  });
  return { rows: Float32Array.from(rows.flat()), trunks: new Float32Array(0), runs: rows.map((row, form) => ({ kind, form, centre: [row[0]!, row[1]!, row[2]!], radius: 130, first: form, count: 1 })) };
};

export interface Shot {
  readonly eye: readonly [x: number, over: number, z: number];
  readonly target: readonly [x: number, over: number, z: number];
  readonly alone?: { readonly kind: JungleKind; readonly forms: number };
  readonly hidesGrass?: boolean;
  readonly being?: readonly [x: number, z: number];
}

async function openStage() {
  const { device } = await createGpuContext(document.createElement('canvas'));
  device.addEventListener('uncapturederror', ({ error }) => console.log(`Invalid: ${error.message}`));
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const layout = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} },
    { binding: 1, visibility: VERTEX | FRAGMENT, buffer: {} },
    { binding: 2, visibility: VERTEX | FRAGMENT, texture: { viewDimension: '3d' } },
    { binding: 3, visibility: VERTEX | FRAGMENT, sampler: {} },
    { binding: 4, visibility: FRAGMENT, texture: {} },
    { binding: 5, visibility: VERTEX, texture: { sampleType: 'unfilterable-float' } },
    { binding: 6, visibility: VERTEX | FRAGMENT, texture: {} },
  ] });
  const tuftLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: VERTEX, buffer: { type: 'read-only-storage' } }] });
  const uniform = (floats: number): GPUBuffer => device.createBuffer({ size: floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const [frame, roots] = [uniform(FRAME.floats), uniform(ROOTS_FRAME.floats)];
  const blank = (format: GPUTextureFormat, size: number): GPUTextureView => device.createTexture({ size: [size, size], format, usage: GPUTextureUsage.TEXTURE_BINDING }).createView();
  const repeating = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  const own = device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: frame } }, { binding: 1, resource: { buffer: roots } }, { binding: 2, resource: createCloudNoise(device, 7).shape.createView() }, { binding: 3, resource: repeating }, { binding: 4, resource: blank('r8unorm', 1) }, { binding: 5, resource: blank('rg32float', 64) }, { binding: 6, resource: blank('rgba8unorm', 1) }] });
  const depthStencil: GPUDepthStencilState = { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' };
  const drawnBy = (label: string, code: string, [vertexMain, fragmentMain]: readonly [string, string], buffers: GPUVertexBufferLayout[], groups: GPUBindGroupLayout[]) => {
    const module = device.createShaderModule({ label, code });
    return renderPipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: groups }), vertex: { module, entryPoint: vertexMain, buffers }, fragment: { module, entryPoint: fragmentMain, targets: [{ format: SCENE_FORMAT }] }, primitive: { topology: 'triangle-list' }, depthStencil });
  };
  const ground = drawnBy('ground', GROUND_WGSL, ['groundVertex', 'groundFragment'], [0, 1].map((shaderLocation): GPUVertexBufferLayout => ({ arrayStride: 12, attributes: [{ shaderLocation, offset: 0, format: 'float32x3' }] })), [layout]);
  const grass = drawnBy('grass', ROOTS_GRASS_WGSL, ['grassVertex', 'grassFragment'], [], [layout, tuftLayout]);
  const plants = createJunglePipelines(device, layout);
  const finishModule = device.createShaderModule({ code: FINISH_WGSL });
  const finish = renderPipeline(device, { label: 'finish', layout: 'auto', vertex: { module: finishModule, entryPoint: 'cover' }, fragment: { module: finishModule, entryPoint: 'finish', targets: [{ format: 'rgba8unorm' }] } });
  await compiled(device);
  const filled = (data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ size: Math.max(32, data.byteLength), usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const space = rootSpace({ foot: [0, 600, 0], inward: [0, 0, 1] });
  const hills = growHills();
  const [corners, normals, triangles] = [filled(hills.corners, GPUBufferUsage.VERTEX), filled(hills.normals, GPUBufferUsage.VERTEX), filled(hills.triangles, GPUBufferUsage.INDEX)];
  const jungle = hurried(sowJunglePatiently(hills, []));
  const grown = hurried(growJunglePatiently());
  const drawerOf = (sown: Jungle) => createJungleDrawer(device, plants, space, sown, grown);
  const wild = drawerOf(jungle);
  const lawnRound = ([x, , z]: Vec3): Float32Array<ArrayBuffer> => {
    const near = Array.from({ length: hills.triangles.length / 3 }, (_, index) => index * 3).filter((at) => Math.hypot(hills.corners[hills.triangles[at]! * 3]! - x, hills.corners[hills.triangles[at]! * 3 + 2]! - z) < STAGE.lawn);
    return Float32Array.from(near.flatMap((first) => [...sowTile({ ...hills, levelAt: () => 1, rooms: [], clue: [0, 0, 0], grassUntil: Infinity }, { first, count: 3 })]));
  };
  const standing = ([x, over, z]: Shot['eye']): Vec3 => [x, plainAt(x, z) + over, z];
  const write = (struct: typeof FRAME, buffer: GPUBuffer, values: Readonly<Record<string, readonly number[]>>): void => {
    const data = new Float32Array(struct.floats);
    Object.entries(values).forEach(([name, value]) => data.set(value, struct.offsets[name]));
    device.queue.writeBuffer(buffer, 0, data);
  };
  const shoot = async (shot: Shot, width: number, height: number) => {
    const { eye, target, alone, hidesGrass, being } = shot;
    const [from, to] = [standing(eye), standing(target)];
    const world = space.worldOf(from);
    const view = multiply(perspectiveReversedInfinite(STAGE.spread, width / height, STAGE.near), lookAt(world, space.worldOf(to), normalize(world)));
    const sun = normalize(STAGE.sun);
    const turned = normalize(add(add(scale(space.across, sun[0]), scale(space.up, sun[1])), scale(space.inward, sun[2])));
    write(FRAME, frame, { viewProjection: [...view], inverseViewProjection: [...invert(view)], camera: [...world, STAGE.seconds], sun: [...turned, 1], windCentre: [...space.up, 0], windEast: [...space.across, 0], clip: [0, 0, 0, 1], screen: [width, height, 0, 0] });
    write(ROOTS_FRAME, roots, { up: [...space.up, ROOT_SPACE.radius], across: [...space.across, 1], inward: [...space.inward, 1], eye: [...from, 0], being: being ? [...standing([being[0], 0, being[1]]), 0] : [0, -900, 0, 0], sunWay: [...sun, 0], sunAcross: [...normalize([sun[2], 0, -sun[0]]), 0], sunlight: [...STAGE.sunlight, 1], skyFill: [...STAGE.sky, 0] });
    const target2d = (format: GPUTextureFormat): GPUTexture => device.createTexture({ size: [width, height], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    const [color, depth, output] = [target2d(SCENE_FORMAT), target2d(DEPTH_FORMAT), createCaptureTexture(device, 'rgba8unorm', width, height)];
    const work = device.createCommandEncoder();
    const pass = work.beginRenderPass({ colorAttachments: [{ view: color.createView(), loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    pass.setBindGroup(0, own);
    pass.setPipeline(ground.now);
    pass.setVertexBuffer(0, corners);
    pass.setVertexBuffer(1, normals);
    pass.setIndexBuffer(triangles, 'uint32');
    pass.drawIndexed(hills.triangles.length);
    const drawn = (alone ? drawerOf(lineUp(alone.kind, alone.forms)) : wild).draw(pass, from, [...sidePlanes(view), aheadPlane(view)]);
    if (!hidesGrass) {
      const tufts = lawnRound(from);
      pass.setPipeline(grass.now);
      pass.setBindGroup(1, device.createBindGroup({ layout: tuftLayout, entries: [{ binding: 0, resource: { buffer: filled(tufts, GPUBufferUsage.STORAGE) } }] }));
      pass.draw(ROOTS_LOOK.grass.blades * 6, tufts.length / ROOT_TUFT_FLOATS);
    }
    pass.end();
    const last = work.beginRenderPass({ colorAttachments: [{ view: output.createView(), loadOp: 'clear', storeOp: 'store' }] });
    last.setPipeline(finish.now);
    last.setBindGroup(0, device.createBindGroup({ layout: finish.now.getBindGroupLayout(0), entries: [{ binding: 0, resource: color.createView() }, { binding: 1, resource: depth.createView() }] }));
    last.draw(3);
    last.end();
    device.queue.submit([work.finish()]);
    const { rgba } = await readTexture(device, output);
    const paper = Object.assign(document.createElement('canvas'), { width, height });
    paper.getContext('2d')!.putImageData(new ImageData(rgba, width, height), 0, 0);
    return { picture: paper.toDataURL('image/png'), drawn };
  };
  return { shoot };
}

try {
  Object.assign(window, { jungle: await openStage() });
  document.body.dataset.state = 'ready';
} catch (problem) {
  console.log(problem instanceof Error ? problem.stack : problem);
  document.body.dataset.state = 'failed';
}
