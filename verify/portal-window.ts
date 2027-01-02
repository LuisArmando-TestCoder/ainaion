/** @central Hangs a view as fine as single pixels in an open portal, with land behind it and a wall before a part of it, and tells how many pixels of the hole do not show their own pixel of that view, how many painted the hidden land, and how many of the wall were painted over. */
import { compiled, renderPipeline } from '../src/engine/gpu/late-pipeline.ts';
import { createFullscreenPass } from '../src/engine/gpu/fullscreen.ts';
import { FRAME } from '../src/engine/gpu/frame-layout.ts';
import { createPortalPass } from '../src/engine/gpu/portal-pass.ts';
import { createSceneTargetCache, DEPTH_FORMAT, SCENE_FORMAT } from '../src/engine/gpu/scene-targets.ts';
import { COVER_WGSL } from '../src/engine/gpu/shaders/screen.wgsl.ts';
import { portalOn } from '../src/engine/world/portal.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';
import { facing, PIXEL_FLOATS, PIXELS, pixelsOf, wide } from './portal-stage.ts';

const LAND = 0.4;
const WALL = 0.8;
const BEYOND = 0.25;
const WALL_PIXELS = PIXELS / 2;
const CLOSE = 1e-3;

const LAND_AND_WALL_WGSL = `
${COVER_WGSL}
struct Painted {
  @location(0) color: vec4f,
  @builtin(frag_depth) depth: f32,
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> Painted {
  return Painted(vec4f(1.0), select(${LAND}, ${WALL}, clip.x < ${WALL_PIXELS}.0));
}
`;

const CHECKERS_WGSL = `
${COVER_WGSL}
@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let pixel = vec2u(clip.xy);
  return vec4f(vec3f(f32((pixel.x + pixel.y) % 2u)), 1.0);
}
`;

const DEPTH_SHOWN_WGSL = `
@group(0) @binding(0) var depths: texture_depth_2d;
${COVER_WGSL}
@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  return vec4f(textureLoad(depths, vec2i(clip.xy), 0), 0.0, 0.0, 1.0);
}
`;

export interface WindowReport {
  readonly hole: number;
  readonly blurred: number;
  readonly paintedBehind: number;
  readonly paintedOver: number;
}

export async function measurePortalWindow(): Promise<WindowReport> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const frame = device.createBuffer({ size: FRAME.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const pass = createPortalPass(device, frame);
  const module = device.createShaderModule({ code: LAND_AND_WALL_WGSL });
  const landAndWall = renderPipeline(device, {
    layout: 'auto',
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const checkers = createFullscreenPass(device, 'checkers', CHECKERS_WGSL, SCENE_FORMAT, []);
  const depthShown = createFullscreenPass(device, 'depth shown', DEPTH_SHOWN_WGSL, SCENE_FORMAT, ['depth']);
  await compiled(device);

  const portal = { ...portalOn([0, PLANET.radius, 0], [0, PLANET.radius, 9]), isPlain: true };
  device.queue.writeBuffer(frame, 0, facing(portal));
  device.queue.writeBuffer(frame, FRAME.offsets['screen']! * 4, new Float32Array([PIXELS, PIXELS, 0, 0]));
  const [scene, beyond] = [createSceneTargetCache(device)(PIXELS, PIXELS), createSceneTargetCache(device)(PIXELS, PIXELS)];
  const picture = device.createTexture({ size: [PIXELS, PIXELS], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  const window = pass.windowFor(picture);
  pass.place([portal], 0, { viewProjection: facing(portal), camera: portal.origin });

  const depths = await pixelsOf(device, (encoder) => {
    encoder.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: beyond.depth.createView(), depthClearValue: BEYOND, depthLoadOp: 'clear', depthStoreOp: 'store' } }).end();
    const painting = encoder.beginRenderPass({
      colorAttachments: [{ view: scene.color.createView(), clearValue: [0, 0, 0, 1], loadOp: 'clear', storeOp: 'store' }],
      depthStencilAttachment: { view: scene.depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' },
    });
    pass.cutHole(painting);
    painting.setPipeline(landAndWall.now);
    painting.draw(3);
    painting.end();
    pass.deepenHole(encoder, scene, beyond);
    depthShown.run(encoder, depthShown.bind(scene.depth.createView()), picture.createView());
  }, picture);
  const seen = await pixelsOf(device, (encoder) => {
    checkers.run(encoder, checkers.bind(), window.createView());
    encoder.beginRenderPass({ colorAttachments: [{ view: picture.createView(), clearValue: [WALL, WALL, WALL, 1], loadOp: 'clear', storeOp: 'store' }] }).end();
    pass.draw(encoder, scene, picture);
  }, picture);

  const redAt = (pixels: Uint16Array, at: number): number => wide(pixels[at * PIXEL_FLOATS]!);
  const isClose = (one: number, other: number): boolean => Math.abs(one - other) < CLOSE;
  const places = Array.from({ length: PIXELS * PIXELS }, (_, at) => ({ at, x: at % PIXELS, y: Math.floor(at / PIXELS) }));
  const hole = places.filter(({ at, x }) => x >= WALL_PIXELS && !isClose(redAt(seen, at), WALL));
  const wall = places.filter(({ x }) => x < WALL_PIXELS);
  return {
    hole: hole.length,
    blurred: hole.filter(({ at, x, y }) => !isClose(redAt(seen, at), (x + y) % 2)).length,
    paintedBehind: hole.filter(({ at }) => !isClose(redAt(depths, at), BEYOND)).length,
    paintedOver: wall.filter(({ at }) => !isClose(redAt(seen, at), WALL)).length,
  };
}

const LEAST_HOLE = 0.05 * PIXELS * PIXELS;

declare global {
  interface Window {
    measurePortalWindow?: () => Promise<WindowReport & { readonly isSound: boolean }>;
  }
}

globalThis.window.measurePortalWindow = async () => {
  const report = await measurePortalWindow();
  return { ...report, isSound: report.hole > LEAST_HOLE && report.blurred + report.paintedBehind + report.paintedOver === 0 };
};
