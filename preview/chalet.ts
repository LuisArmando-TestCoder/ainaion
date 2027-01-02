/** @central A small stage for the chalet: the house with everything in it, drawn by the very programs of the world, on a plain bank before plain water under a plain sky. It exists so that a wall, a chair or the light in a room can be judged in seconds, and it proves that the chalet needs no planet. */
import { createCaptureTexture, readTexture } from '../src/engine/gpu/capture.ts';
import { createChaletPass, createChaletShelf } from '../src/engine/gpu/chalet-pass.ts';
import { createGpuContext } from '../src/engine/gpu/context.ts';
import { bakeGrit, bakeLumps } from '../src/engine/gpu/grit-bake.ts';
import { compiled, renderPipeline } from '../src/engine/gpu/late-pipeline.ts';
import { drawWorks } from '../src/engine/gpu/mountain-works-pass.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from '../src/engine/gpu/scene-targets.ts';
import { ROCK_PLACEMENT_WGSL } from '../src/engine/gpu/shaders/rock.wgsl.ts';
import { invert, lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { add, cross, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { builtChalet, CHALET, type ChaletWish } from '../src/engine/world/chalet/index.ts';
import { GRADIENT_NOISE_WGSL } from '../src/engine/world/world.wgsl.ts';

const STAGE = { radius: 4000, seconds: 12, near: 0.05, shade: { texels: 3072, half: 24 }, floats: 60 } as const;

const SCENE_WGSL = `
struct Scene { toClip: mat4x4f, fromClip: mat4x4f, toShade: mat4x4f, camera: vec4f, sun: vec4f, day: vec4f }
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var shadeMap: texture_depth_2d;
@group(0) @binding(2) var shadeSampler: sampler_comparison;
${GRADIENT_NOISE_WGSL}
fn skyToward(world: vec3f, way: vec3f) -> vec3f {
  let turn = atan2(way.z, way.x);
  let ridge = 0.2 + 0.1 * gradientNoise3(vec3f(turn * 3.0, 0.0, 1.0), 1u) + 0.035 * gradientNoise3(vec3f(turn * 11.0, 0.0, 2.0), 2u);
  let day = scene.day.x;
  let glow = pow(max(dot(way, scene.sun.xyz), 0.0), 6.0);
  let sky = mix(vec3f(0.44, 0.52, 0.62), vec3f(0.15, 0.25, 0.48), smoothstep(0.0, 0.7, way.y)) * day + vec3f(0.9, 0.42, 0.16) * glow * scene.day.y + vec3f(0.004, 0.006, 0.014);
  let snow = smoothstep(0.11, 0.05, ridge - way.y) * smoothstep(-0.2, 0.3, gradientNoise3(vec3f(turn * 24.0, way.y * 40.0, 3.0), 3u));
  let hill = mix(vec3f(0.1, 0.13, 0.12), vec3f(0.5, 0.52, 0.56), snow) * (0.75 * day + 0.01);
  return select(sky, hill, way.y < ridge);
}
fn openSky(world: vec3f) -> vec3f { return vec3f(0.3, 0.36, 0.5) * scene.day.x + vec3f(0.004, 0.006, 0.012); }
fn sunColour() -> vec3f { return vec3f(1.0, 0.86, 0.68) * scene.sun.w; }
fn sunlitGround(world: vec3f) -> vec3f { return vec3f(0.1, 0.13, 0.05) * sunColour() * max(scene.sun.y, 0.0) + openSky(world) * 0.24; }
`;

const OUTDOORS_WGSL = `
${SCENE_WGSL}
fn inkedNow() -> f32 { return 0.0; }
fn clipOf(world: vec3f) -> vec4f { return scene.toClip * vec4f(world, 1.0); }
fn eyeAt() -> vec3f { return scene.camera.xyz; }
fn secondsNow() -> f32 { return scene.camera.w; }
fn isCut(world: vec3f) -> bool { return false; }
fn sunWay(world: vec3f) -> vec3f { return scene.sun.xyz; }
fn sunlightOn(world: vec3f, face: vec3f) -> vec3f {
  let at = (scene.toShade * vec4f(world + face * 0.03, 1.0)).xyz;
  return sunColour() * textureSampleCompareLevel(shadeMap, shadeSampler, at.xy * vec2f(0.5, -0.5) + 0.5, at.z);
}
`;

const LAND_WGSL = `
${OUTDOORS_WGSL}
struct Cover { @builtin(position) at: vec4f, @location(0) ndc: vec2f }
@vertex fn cover(@builtin(vertex_index) index: u32) -> Cover {
  let ndc = vec2f(f32(index & 1u) * 4.0 - 1.0, f32(index >> 1u) * 4.0 - 1.0);
  return Cover(vec4f(ndc, 0.0, 1.0), ndc);
}
@fragment fn land(in: Cover) -> @location(0) vec4f {
  let far = scene.fromClip * vec4f(in.ndc, 0.5, 1.0);
  let way = normalize(far.xyz / far.w - scene.camera.xyz);
  let ground = scene.day.z;
  let reach = (ground - scene.camera.y) / way.y;
  if (reach < 0.0 || reach > 1500.0) { return vec4f(skyToward(vec3f(0.0), way), 1.0); }
  let met = scene.camera.xyz + way * reach;
  if (met.x > 17.0) {
    let n = normalize(vec3f(0.02 * gradientNoise3(vec3f(met.xz * 1.5, 0.0), 5u), 1.0, 0.02 * gradientNoise3(vec3f(met.xz * 1.5, 4.0), 6u)));
    return vec4f(mix(vec3f(0.01, 0.02, 0.025), skyToward(met, reflect(way, n)), 0.05 + 0.95 * pow(1.0 - max(-way.y, 0.0), 5.0)), 1.0);
  }
  let blades = 0.7 + 0.5 * gradientNoise3(vec3f(met.xz * 7.0, 0.0), 7u);
  return vec4f(vec3f(0.07, 0.11, 0.03) * blades * (openSky(met) + sunlightOn(met, vec3f(0.0, 1.0, 0.0)) * max(scene.sun.y, 0.0)), 1.0);
}
`;

const SHADE_WGSL = `
${SCENE_WGSL}
${ROCK_PLACEMENT_WGSL}
@group(1) @binding(0) var<storage, read> works: array<RockInstance>;
@vertex fn shadeVertex(@location(0) at: vec3f, @builtin(instance_index) index: u32) -> @builtin(position) vec4f {
  let work = works[index];
  return scene.toShade * vec4f(work.foot.xyz + rockTurned(work, at), 1.0);
}
`;

const FINISH_WGSL = `
@group(0) @binding(0) var color: texture_2d<f32>;
@group(0) @binding(1) var<uniform> exposure: vec4f;
@vertex fn cover(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  return vec4f(f32(index & 1u) * 4.0 - 1.0, f32(index >> 1u) * 4.0 - 1.0, 0.0, 1.0);
}
@fragment fn finish(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let seen = (textureLoad(color, vec2i(at.xy) * 2, 0) + textureLoad(color, vec2i(at.xy) * 2 + vec2i(1, 0), 0) + textureLoad(color, vec2i(at.xy) * 2 + vec2i(0, 1), 0) + textureLoad(color, vec2i(at.xy) * 2 + 1, 0)).rgb * 0.25 * exposure.x;
  let toned = (seen * (2.51 * seen + 0.03)) / (seen * (2.43 * seen + 0.59) + 0.14);
  return vec4f(pow(clamp(toned, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)), 1.0);
}
`;

export interface Hour {
  readonly sun: Vec3;
  readonly strength: number;
  readonly day: number;
  readonly glow: number;
  readonly exposure: number;
}

export interface Shot {
  readonly eye: Vec3;
  readonly toward: Vec3;
  readonly spread: number;
}

function sunLens(middle: Vec3, sun: Vec3): Float32Array {
  const { half } = STAGE.shade;
  const right = normalize(cross([0, 1, 0], sun));
  const over = cross(sun, right);
  const row = (axis: Vec3, size: number, shift: number): readonly number[] => [axis[0] / size, axis[1] / size, axis[2] / size, shift - (axis[0] * middle[0] + axis[1] * middle[1] + axis[2] * middle[2]) / size];
  const [x, y, z] = [row(right, half, 0), row(over, half, 0), row(sun, 4 * half, 0.5)];
  return new Float32Array([0, 1, 2, 3].flatMap((column) => [x[column]!, y[column]!, z[column]!, column === 3 ? 1 : 0]));
}

async function openStage(wish: ChaletWish) {
  const { device } = await createGpuContext(document.createElement('canvas'));
  device.addEventListener('uncapturederror', ({ error }) => console.log(`Invalid: ${error.message}`));
  const chalet = builtChalet({ up: [0, 1, 0], ahead: [1, 0, 0] }, { radius: STAGE.radius, heightAt: ([x]) => Math.min(0, (12 - x * STAGE.radius) * 0.35) }, wish);
  const shelf = createChaletShelf(device, chalet);
  const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility, buffer: {} }, { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }, { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'comparison' } }] });
  const uniform = (floats: number): GPUBuffer => device.createBuffer({ size: floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const [scene, exposure] = [uniform(STAGE.floats), uniform(4)];
  const shade = device.createTexture({ size: [STAGE.shade.texels, STAGE.shade.texels], format: DEPTH_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const group = device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: scene } }, { binding: 1, resource: shade.createView() }, { binding: 2, resource: device.createSampler({ compare: 'greater-equal', magFilter: 'linear', minFilter: 'linear' }) }] });
  const pass = createChaletPass(device, { layout, group }, { wgsl: OUTDOORS_WGSL, group: 1 }, shelf, { grit: bakeGrit(device), lumps: bakeLumps(device) });
  const [landModule, shadeModule, finishModule] = [LAND_WGSL, SHADE_WGSL, FINISH_WGSL].map((code) => device.createShaderModule({ code })) as [GPUShaderModule, GPUShaderModule, GPUShaderModule];
  const land = renderPipeline(device, { label: 'land', layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), vertex: { module: landModule, entryPoint: 'cover' }, fragment: { module: landModule, entryPoint: 'land', targets: [{ format: SCENE_FORMAT }] }, depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'always' } });
  const sceneOnly = device.createBindGroupLayout({ entries: [{ binding: 0, visibility, buffer: {} }] });
  const placed = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const casting = renderPipeline(device, { label: 'shade', layout: device.createPipelineLayout({ bindGroupLayouts: [sceneOnly, placed] }), vertex: { module: shadeModule, entryPoint: 'shadeVertex', buffers: [shelf.casting.layout] }, depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' } });
  const finish = renderPipeline(device, { label: 'finish', layout: 'auto', vertex: { module: finishModule, entryPoint: 'cover' }, fragment: { module: finishModule, entryPoint: 'finish', targets: [{ format: 'rgba8unorm' }] } });
  await compiled(device);
  while (!pass.bakeSome()) await device.queue.onSubmittedWorkDone();
  const placeOf = ([x, y, z]: Vec3): Vec3 => add(chalet.foot, add(scale(chalet.ahead, x), add(scale(chalet.up, y), scale(chalet.aside, z))));
  return async ({ eye, toward, spread }: Shot, hour: Hour, width: number, height: number): Promise<string> => {
    const [camera, sun] = [placeOf(eye), normalize(hour.sun)];
    const viewProjection = multiply(perspectiveReversedInfinite(spread, width / height, STAGE.near), lookAt(camera, placeOf(toward), chalet.up));
    device.queue.writeBuffer(scene, 0, new Float32Array([...viewProjection, ...invert(viewProjection), ...sunLens(placeOf([2, 3, 0]), sun), ...camera, STAGE.seconds, ...sun, hour.strength, hour.day, hour.glow, STAGE.radius - 0.02, 0]));
    device.queue.writeBuffer(exposure, 0, new Float32Array([hour.exposure, 0, 0, 0]));
    const target = (format: GPUTextureFormat): GPUTexture => device.createTexture({ size: [width * 2, height * 2], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    const [color, depth, output] = [target(SCENE_FORMAT), target(DEPTH_FORMAT), createCaptureTexture(device, 'rgba8unorm', width, height)];
    const work = device.createCommandEncoder();
    const shading = work.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: shade.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    shading.setPipeline(casting.now);
    shading.setBindGroup(0, device.createBindGroup({ layout: sceneOnly, entries: [{ binding: 0, resource: { buffer: scene } }] }));
    shading.setBindGroup(1, device.createBindGroup({ layout: placed, entries: [{ binding: 0, resource: { buffer: shelf.casting.placed } }] }));
    drawWorks(shading, shelf.casting, () => true);
    shading.end();
    const drawing = work.beginRenderPass({ colorAttachments: [{ view: color.createView(), loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    drawing.setPipeline(land.now);
    drawing.setBindGroup(0, group);
    drawing.draw(3);
    const looking = { viewProjection, camera };
    const triangles = pass.draw(drawing, looking) + pass.drawGlass(drawing, looking);
    drawing.end();
    const last = work.beginRenderPass({ colorAttachments: [{ view: output.createView(), loadOp: 'clear', storeOp: 'store' }] });
    last.setPipeline(finish.now);
    last.setBindGroup(0, device.createBindGroup({ layout: finish.now.getBindGroupLayout(0), entries: [{ binding: 0, resource: color.createView() }, { binding: 1, resource: { buffer: exposure } }] }));
    last.draw(3);
    last.end();
    device.queue.submit([work.finish()]);
    const { rgba } = await readTexture(device, output);
    console.log(`${triangles} triangles`);
    const paper = Object.assign(document.createElement('canvas'), { width, height });
    paper.getContext('2d')!.putImageData(new ImageData(rgba, width, height), 0, 0);
    return paper.toDataURL('image/png');
  };
}

try {
  const wish = new URLSearchParams(location.search).get('wish');
  Object.assign(window, { chalet: { shoot: await openStage({ ...CHALET, ...(wish ? (JSON.parse(wish) as Partial<ChaletWish>) : {}) }) } });
  document.body.dataset.state = 'ready';
} catch (problem) {
  console.log(problem instanceof Error ? problem.stack : problem);
  document.body.dataset.state = 'failed';
}
