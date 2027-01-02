/** @central A small stage for the windows in the walls of the rift and the hotel among them: one stretch of wall in its real stone, drawn by the very programs of the world under its haze, without the rest of the planet. It exists so that a window or a room can be judged in seconds. */
import { createCaptureTexture, readTexture } from '../src/engine/gpu/capture.ts';
import { createCloudNoise } from '../src/engine/gpu/cloud-noise.ts';
import { gritSampler } from '../src/engine/gpu/grit-bake.ts';
import { createGpuContext } from '../src/engine/gpu/context.ts';
import { FRAME } from '../src/engine/gpu/frame-layout.ts';
import { compiled, renderPipeline } from '../src/engine/gpu/late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from '../src/engine/gpu/scene-targets.ts';
import { RIFT_HAZE_WGSL } from '../src/engine/gpu/shaders/rift-haze.wgsl.ts';
import { PIERCED_WGSL, ROOTS_COMMON_WGSL, ROOTS_FRAME } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { SCREEN_WGSL } from '../src/engine/gpu/shaders/screen.wgsl.ts';
import { TREE_SHADE_LENSES } from '../src/engine/gpu/shaders/tree-shade.wgsl.ts';
import { createHotelDrawer, createHotelPipeline, hotelWindowRows } from '../src/engine/gpu/hotel-drawer.ts';
import { createWallWindowDrawer, createWallWindowPipelines } from '../src/engine/gpu/wall-window-drawer.ts';
import { aheadPlane, sidePlanes } from '../src/engine/math/frustum.ts';
import { invert, lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { surfaceNet } from '../src/engine/mesh/cave/surface-net.ts';
import { cutWindows, WALL_WINDOW_FLOATS } from '../src/engine/mesh/roots/wall-windows.ts';
import { ROOT_SPACE, rootSpace } from '../src/engine/world/roots/root-space.ts';
import { shapeRoots } from '../src/engine/world/roots/root-shape.ts';
import { type Hotel, HOTELS, type HotelSpot, worldOfHotel } from '../src/engine/world/hotel/index.ts';
import { villagePlaces } from '../src/engine/world/roots/wall-villages.ts';

const STAGE = { voxel: 1.75, cells: [40, 28, 60], seconds: 12, near: 0.05, exposure: 0.42, sunWay: [0.3, 0.6, 0.5] } as const;

const WALL_WGSL = `
${ROOTS_COMMON_WGSL}
${PIERCED_WGSL}
struct WallOut { @builtin(position) clip: vec4f, @location(0) local: vec3f, @location(1) normal: vec3f }
@vertex fn wallVertex(@location(0) at: vec3f, @location(1) normal: vec3f) -> WallOut {
  return WallOut(frame.viewProjection * vec4f(rootsWorld(at), 1.0), at, normal);
}
@fragment fn wallFragment(in: WallOut) -> @location(0) vec4f {
  if (isPierced(in.local)) {
    discard;
  }
  return vec4f(vec3f(0.11, 0.09, 0.075) * (0.5 + grainAt(in.local * vec3f(0.9, 0.15, 0.9))) * litByMist(normalize(in.normal), 0.8), 1.0);
}
`;

const HAZE_WGSL = `
${ROOTS_COMMON_WGSL}
@group(1) @binding(0) var sceneColor: texture_2d<f32>;
@group(1) @binding(1) var sceneDepth: texture_depth_2d;
${SCREEN_WGSL}
${RIFT_HAZE_WGSL}
@fragment fn hazeFragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let ndc = vec2f(at.x / frame.screen.x * 2.0 - 1.0, 1.0 - at.y / frame.screen.y * 2.0);
  let depth = textureLoad(sceneDepth, vec2i(at.xy), 0);
  let met = rootsWay(unproject(ndc, max(depth, 1e-6)) - frame.camera.xyz);
  let passes = select(0.0, exp(-hazeBefore(roots.eye.xyz + met)), depth > 0.0);
  return vec4f(mix(mistToward(normalize(met)) * 0.35, textureLoad(sceneColor, vec2i(at.xy), 0).rgb, passes), 1.0);
}
`;

const FINISH_WGSL = `
@group(0) @binding(0) var color: texture_2d<f32>;
@vertex fn cover(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  return vec4f(f32(index & 1u) * 4.0 - 1.0, f32(index >> 1u) * 4.0 - 1.0, 0.0, 1.0);
}
@fragment fn finish(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let seen = textureLoad(color, vec2i(at.xy), 0).rgb * ${STAGE.exposure};
  let toned = (seen * (2.51 * seen + 0.03)) / (seen * (2.43 * seen + 0.59) + 0.14);
  return vec4f(pow(clamp(toned, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)), 1.0);
}
`;

export interface HotelShot {
  readonly eye: HotelSpot;
  readonly toward: HotelSpot;
  readonly spread: number;
}

export interface Shot {
  readonly window?: number;
  readonly aside: number;
  readonly over: number;
  readonly before: number;
  readonly spread: number;
}

const LIES_IN = 170;

function holdWindows({ windows, inRift }: Hotel, { from, to }: { readonly from: Vec3; readonly to: Vec3 }): void {
  const outside = windows.filter(({ at }) => inRift(at).some((metres, axis) => metres < from[axis]! + STAGE.voxel || metres > to[axis]! - STAGE.voxel));
  if (outside.length > 0) throw new Error(`the stage ends before the windows of ${outside.map(({ cell }) => cell).join(', ')}`);
}

interface WallPlace {
  readonly side: number;
  readonly y: number;
  readonly z: number;
  readonly hotel?: Hotel;
}

const wallWith = (hotel: Hotel): WallPlace => ({ side: hotel.site.side, y: hotel.site.sill[1] + 6, z: hotel.site.sill[2] + 2, hotel });

function wallOf(place: WallPlace) {
  const { side, y, z, hotel } = place;
  const { stone } = shapeRoots();
  const { voxel, cells: [across, tall, away] } = STAGE;
  const from = [side < 0 ? -LIES_IN : LIES_IN - across * voxel, y - (tall * voxel) / 2, z - (away * voxel) / 2] as const;
  const values = new Float32Array(across * tall * away);
  for (let k = 0; k < away; k++) for (let j = 0; j < tall; j++) for (let i = 0; i < across; i++) values[i + (j + k * tall) * across] = stone(from[0] + i * voxel, from[1] + j * voxel, from[2] + k * voxel);
  if (hotel) holdWindows(hotel, { from, to: [from[0] + across * voxel, from[1] + tall * voxel, from[2] + away * voxel] });
  const net = surfaceNet({ across, tall, away, values });
  return { ...net, corners: net.corners.map((cell, at) => from[at % 3]! + cell * voxel) };
}

interface Looking {
  readonly world: Vec3;
  readonly at: Vec3;
  readonly spread: number;
}

async function openStage() {
  const { device } = await createGpuContext(document.createElement('canvas'));
  device.addEventListener('uncapturederror', ({ error }) => console.log(`Invalid: ${error.message}`));
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const visibility = VERTEX | FRAGMENT;
  const layout = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility, buffer: {} },
    { binding: 1, visibility, buffer: {} },
    { binding: 2, visibility, texture: { viewDimension: '3d' } },
    { binding: 3, visibility, sampler: {} },
    { binding: 4, visibility, texture: { viewDimension: '3d' } },
    { binding: 7, visibility, texture: { viewDimension: '3d' } },
    { binding: 11, visibility, buffer: {} },
    { binding: 12, visibility, texture: { sampleType: 'depth', viewDimension: '2d-array' } },
    { binding: 13, visibility, sampler: { type: 'comparison' } },
  ] });
  const screenLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: FRAGMENT, texture: {} }, { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'depth' } }] });
  const uniform = (floats: number): GPUBuffer => device.createBuffer({ size: floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const [frame, roots, lens] = [uniform(FRAME.floats), uniform(ROOTS_FRAME.floats), uniform(TREE_SHADE_LENSES.floats)];
  const noise = createCloudNoise(device, 7);
  const unshaded = device.createTexture({ size: [1, 1, 2], format: DEPTH_FORMAT, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
  const own = device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: frame } }, { binding: 1, resource: { buffer: roots } }, { binding: 2, resource: noise.shape.createView() }, { binding: 3, resource: gritSampler(device) }, { binding: 4, resource: noise.lumps.createView() }, { binding: 7, resource: noise.grit.createView() }, { binding: 11, resource: { buffer: lens } }, { binding: 12, resource: unshaded.createView({ dimension: '2d-array' }) }, { binding: 13, resource: device.createSampler({ compare: 'greater' }) }] });
  const wallModule = device.createShaderModule({ label: 'wall', code: WALL_WGSL });
  const wall = renderPipeline(device, {
    label: 'wall',
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module: wallModule, entryPoint: 'wallVertex', buffers: [0, 1].map((shaderLocation): GPUVertexBufferLayout => ({ arrayStride: 12, attributes: [{ shaderLocation, offset: 0, format: 'float32x3' }] })) },
    fragment: { module: wallModule, entryPoint: 'wallFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const hazeModule = device.createShaderModule({ label: 'haze', code: HAZE_WGSL });
  const haze = renderPipeline(device, { label: 'haze', layout: device.createPipelineLayout({ bindGroupLayouts: [layout, screenLayout] }), vertex: { module: hazeModule, entryPoint: 'vertexMain' }, fragment: { module: hazeModule, entryPoint: 'hazeFragment', targets: [{ format: SCENE_FORMAT }] } });
  const finishModule = device.createShaderModule({ label: 'finish', code: FINISH_WGSL });
  const finish = renderPipeline(device, { label: 'finish', layout: 'auto', vertex: { module: finishModule, entryPoint: 'cover' }, fragment: { module: finishModule, entryPoint: 'finish', targets: [{ format: 'rgba8unorm' }] } });
  const pipelines = createWallWindowPipelines(device, layout, screenLayout);
  const hotelPipeline = createHotelPipeline(device, layout);
  await compiled(device);
  const filled = (data: Float32Array | Uint32Array, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data as Float32Array<ArrayBuffer>);
    return buffer;
  };
  const space = rootSpace({ foot: [0, 600, 0], inward: [0, 0, 1] });
  const write = (struct: typeof FRAME, buffer: GPUBuffer, values: Readonly<Record<string, readonly number[]>>): void => {
    const data = new Float32Array(struct.floats);
    Object.entries(values).forEach(([name, value]) => data.set(value, struct.offsets[name]));
    device.queue.writeBuffer(buffer, 0, data);
  };
  const raise = (place: WallPlace) => {
    const skin = wallOf(place);
    const rows = cutWindows(skin);
    const drawer = createWallWindowDrawer(device, pipelines, space, rows, HOTELS.map((each) => hotelWindowRows(each, space)));
    const hotel = createHotelDrawer(device, hotelPipeline, space, Infinity);
    const [corners, normals, triangles] = [filled(skin.corners, GPUBufferUsage.VERTEX), filled(skin.normals, GPUBufferUsage.VERTEX), filled(skin.triangles, GPUBufferUsage.INDEX)];
    const inHotel = ({ eye, toward, spread }: HotelShot): Looking => {
      const frame = place.hotel!.frameIn(space);
      return { world: worldOfHotel(frame, eye), at: worldOfHotel(frame, toward), spread };
    };
    const beforeWindow = ({ window: which = 0, aside, over, before, spread }: Shot): Looking => {
      const [x, y, z, , outX, outZ, size, face] = [...rows.subarray(which * WALL_WINDOW_FLOATS, (which + 1) * WALL_WINDOW_FLOATS)] as [number, number, number, number, number, number, number, number];
      const middle: Vec3 = [x + outX * face, y + 0.6 * size, z + outZ * face];
      const eye: Vec3 = [middle[0] + outX * before - outZ * aside, middle[1] + over, middle[2] + outZ * before + outX * aside];
      return { world: space.worldOf(eye), at: space.worldOf(middle), spread };
    };
    return async (shot: Shot | HotelShot, width: number, height: number): Promise<string> => {
      const { world, at, spread } = 'toward' in shot ? inHotel(shot) : beforeWindow(shot);
      const eye = space.localOf(world);
      const view = multiply(perspectiveReversedInfinite(spread, width / height, STAGE.near), lookAt(world, at, normalize(world)));
      const planes = [...sidePlanes(view), aheadPlane(view)];
      write(FRAME, frame, { viewProjection: [...view], inverseViewProjection: [...invert(view)], camera: [...world, STAGE.seconds], clip: [0, 0, 0, 1], screen: [width, height, 0, 0] });
      const cells = hotel.look(world, planes, world);
      write(ROOTS_FRAME, roots, { pierced: hotel.pierced(), up: [...space.up, ROOT_SPACE.radius], across: [...space.across, 0.8], inward: [...space.inward, 1], eye: [...eye, 0], sunWay: [...normalize(STAGE.sunWay), 0], sunAcross: [1, 0, 0, 0] });
      const target = (format: GPUTextureFormat): GPUTexture => device.createTexture({ size: [width, height], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
      const [color, hazed, depth, output] = [target(SCENE_FORMAT), target(SCENE_FORMAT), target(DEPTH_FORMAT), createCaptureTexture(device, 'rgba8unorm', width, height)];
      const work = device.createCommandEncoder();
      const solids = work.beginRenderPass({ colorAttachments: [{ view: color.createView(), loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
      solids.setBindGroup(0, own);
      solids.setPipeline(wall.now);
      solids.setVertexBuffer(0, corners);
      solids.setVertexBuffer(1, normals);
      solids.setIndexBuffer(triangles, 'uint32');
      solids.drawIndexed(skin.triangles.length);
      drawer.draw(solids, eye, planes);
      console.log(`${[...cells].join(', ')}: ${hotel.draw(solids)} triangles`);
      solids.end();
      const air = work.beginRenderPass({ colorAttachments: [{ view: hazed.createView(), loadOp: 'clear', storeOp: 'store' }] });
      air.setBindGroup(0, own);
      air.setBindGroup(1, device.createBindGroup({ layout: screenLayout, entries: [{ binding: 0, resource: color.createView() }, { binding: 1, resource: depth.createView() }] }));
      air.setPipeline(haze.now);
      air.draw(3);
      drawer.drawShine(air, eye, planes);
      air.end();
      const last = work.beginRenderPass({ colorAttachments: [{ view: output.createView(), loadOp: 'clear', storeOp: 'store' }] });
      last.setPipeline(finish.now);
      last.setBindGroup(0, device.createBindGroup({ layout: finish.now.getBindGroupLayout(0), entries: [{ binding: 0, resource: hazed.createView() }] }));
      last.draw(3);
      last.end();
      device.queue.submit([work.finish()]);
      const { rgba } = await readTexture(device, output);
      const paper = Object.assign(document.createElement('canvas'), { width, height });
      paper.getContext('2d')!.putImageData(new ImageData(rgba, width, height), 0, 0);
      return paper.toDataURL('image/png');
    };
  };
  return { raise };
}

try {
  const { raise } = await openStage();
  const chosen = HOTELS.find(({ name }) => name === new URLSearchParams(location.search).get('hotel'));
  const shoot = raise(chosen ? wallWith(chosen) : villagePlaces()[0]!);
  Object.assign(window, { windows: { shoot } });
  document.body.dataset.state = 'ready';
} catch (problem) {
  console.log(problem instanceof Error ? problem.stack : problem);
  document.body.dataset.state = 'failed';
}
