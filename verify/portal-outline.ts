/** @central Watches the outline of a portal open and close, drawn by the portal pass itself, and tells how much of it reaches the edge of the box it is drawn in. It also hangs a bright view in the portal, stands it in the white room, and tells how much of the room's paper shows inside the hole. The box is measured by filling it with the same vertices, so it is the real one, whatever the shader makes of it. */
import { compiled } from '../src/engine/gpu/late-pipeline.ts';
import { FRAME } from '../src/engine/gpu/frame-layout.ts';
import { createPortalPass, packPortals } from '../src/engine/gpu/portal-pass.ts';
import { createSceneTargetCache, SCENE_FORMAT } from '../src/engine/gpu/scene-targets.ts';
import { PORTAL_FLOATS, PORTAL_SLOTS, PORTAL_WGSL } from '../src/engine/gpu/shaders/portal.wgsl.ts';
import { createWhiteRoomPass, type RoomShot } from '../src/engine/gpu/white-room-pass.ts';
import { WHITE_SIDE } from '../src/engine/gpu/shaders/white-side.wgsl.ts';
import { invert, lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { add, dot, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { type Portal, portalOn } from '../src/engine/world/portal.ts';
import { RUIN_PORTAL } from '../src/engine/world/ruin-portals.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const PIXELS = 448;
const PIXEL_FLOATS = 4;
const VIEW_PER_HEIGHT = 1;
const STEPS = 32;
const SECONDS = [3, 4, 903.2];
const PAPER = 0.5;
const CHANGED = 0.02;
const LEAST_FLOW = 0.05;
const PEACH = [1.6, 1, 0.8, 1];
const ROOM_PAPER = [WHITE_SIDE.paper, WHITE_SIDE.paper, WHITE_SIDE.paper, WHITE_SIDE.mark];
const NOTHING = [0, 0, 0, 0];
const GREY = [PAPER, PAPER, PAPER, PAPER];
const BOX_WGSL = `${PORTAL_WGSL}
@fragment
fn boxFragment(in: PortalOut) -> @location(0) vec4f {
  let portal = portals[in.which];
  return vec4f(1.0, step(archDistance(in.local, vec2f(portal.halfWidth, portal.halfHeight)), 0.0), 0.0, 1.0);
}`;

export interface OutlineReport {
  readonly portal: string;
  readonly moments: number;
  readonly strongest: number;
  readonly atTheEdge: number;
  readonly edgeAt: number;
  readonly mostLost: number;
  readonly flowing: number;
  readonly paperInside: number;
}

const ground: Vec3 = [0, PLANET.radius, 0];
const standard = portalOn(ground, [0, PLANET.radius, 9]);
const SUBJECTS: Readonly<Record<string, Portal>> = {
  'of light': standard,
  'as tall as a tree': portalOn(ground, [0, PLANET.radius, 9], RUIN_PORTAL),
  'of ink': { ...standard, outline: 'ink' },
};

function facing(portal: Portal): Float32Array<ArrayBuffer> {
  const half = portal.height * VIEW_PER_HEIGHT;
  const [across, over] = [scale(portal.right, 1 / half), scale(portal.up, 1 / half)];
  return new Float32Array([0, 1, 2].flatMap((axis) => [across[axis]!, over[axis]!, 0, 0]).concat([-dot(across, portal.origin), -dot(over, portal.origin), 0.5, 1]));
}

function roomAround(portal: Portal): RoomShot {
  const eye = add(portal.origin, scale(portal.normal, 6));
  const viewProjection = multiply(perspectiveReversedInfinite(1, 1, 0.05), lookAt(eye, portal.origin, portal.up));
  return { viewProjection, inverseViewProjection: invert(viewProjection), camera: eye, feet: ground, right: portal.right, up: portal.up, ahead: portal.normal, walked: [0, 0], shadows: [], seconds: 0 };
}

const wide = (half: number): number => (half & 0x8000 ? -1 : 1) * ((half >> 10) & 31 ? 2 ** (((half >> 10) & 31) - 15) * (1 + (half & 1023) / 1024) : (half & 1023) * 2 ** -24);

async function pixelsOf(device: GPUDevice, draw: (encoder: GPUCommandEncoder) => void, picture: GPUTexture): Promise<Uint16Array> {
  const bytesPerRow = PIXELS * PIXEL_FLOATS * 2;
  const buffer = device.createBuffer({ size: bytesPerRow * PIXELS, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const encoder = device.createCommandEncoder();
  draw(encoder);
  encoder.copyTextureToBuffer({ texture: picture }, { buffer, bytesPerRow }, [PIXELS, PIXELS]);
  device.queue.submit([encoder.finish()]);
  await buffer.mapAsync(GPUMapMode.READ);
  const pixels = new Uint16Array(buffer.getMappedRange().slice(0));
  buffer.destroy();
  return pixels;
}

const lightAt = (pixels: Uint16Array, at: number): number => Math.max(...[0, 1, 2].map((channel) => wide(pixels[at * PIXEL_FLOATS + channel]!)));
const changeAt = (pixels: Uint16Array, at: number): number => Math.max(...[0, 1, 2].map((channel) => Math.abs(wide(pixels[at * PIXEL_FLOATS + channel]!) - PAPER)));

function flowBetween(before: Uint16Array, after: Uint16Array, inside: readonly number[]): number {
  const outlined = inside.filter((at) => changeAt(before, at) > CHANGED);
  return outlined.filter((at) => Math.abs(changeAt(before, at) - changeAt(after, at)) > PAPER / 2).length / Math.max(1, outlined.length);
}

function isAtEdge(box: Uint16Array, at: number): boolean {
  const isIn = (one: number): boolean => box[one * PIXEL_FLOATS] !== 0;
  return isIn(at) && !(isIn(at - 1) && isIn(at + 1) && isIn(at - PIXELS) && isIn(at + PIXELS));
}

export async function measurePortalOutline(): Promise<readonly OutlineReport[]> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const frame = device.createBuffer({ size: FRAME.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const slots = device.createBuffer({ size: PORTAL_SLOTS * PORTAL_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const pass = createPortalPass(device, frame);
  const room = createWhiteRoomPass(device, SCENE_FORMAT);
  await compiled(device);
  const module = device.createShaderModule({ code: BOX_WGSL });
  const boxes = await device.createRenderPipelineAsync({ layout: 'auto', vertex: { module, entryPoint: 'portalVertex' }, fragment: { module, entryPoint: 'boxFragment', targets: [{ format: SCENE_FORMAT }] } });
  const boxGroup = device.createBindGroup({ layout: boxes.getBindGroupLayout(0), entries: [frame, slots].map((buffer, binding) => ({ binding, resource: { buffer } })) });
  const scene = createSceneTargetCache(device)(PIXELS, PIXELS);
  const picture = device.createTexture({ size: [PIXELS, PIXELS], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC | GPUTextureUsage.TEXTURE_BINDING });
  const shown = device.createTexture({ size: [PIXELS, PIXELS], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  const beyond = pass.windowFor(picture, 1);
  const cleared = (encoder: GPUCommandEncoder, target: GPUTexture, colour: number[]): GPURenderPassEncoder =>
    encoder.beginRenderPass({ colorAttachments: [{ view: target.createView(), clearValue: colour, loadOp: 'clear', storeOp: 'store' }] });

  device.queue.writeBuffer(frame, FRAME.offsets['screen']! * 4, new Float32Array([PIXELS, PIXELS, 0, 0]));

  const reports: OutlineReport[] = [];
  for (const [name, subject] of Object.entries(SUBJECTS)) {
    const report = { portal: name, moments: 0, strongest: 0, atTheEdge: 0, edgeAt: 0, mostLost: 0, flowing: 0, paperInside: 0 };
    let boxBefore = 0;
    for (let step = 0; step <= STEPS; step++) {
      const portal = { ...subject, openness: step / STEPS };
      device.queue.writeBuffer(frame, 0, facing(portal));
      device.queue.writeBuffer(slots, 0, packPortals([portal], 0, portal.origin, new Float32Array(PORTAL_SLOTS * PORTAL_FLOATS)) as Float32Array<ArrayBuffer>);
      const box = await pixelsOf(device, (encoder) => {
        const drawn = cleared(encoder, picture, NOTHING);
        drawn.setPipeline(boxes);
        drawn.setBindGroup(0, boxGroup);
        drawn.draw(6);
        drawn.end();
      }, picture);
      const inside = Array.from({ length: PIXELS * PIXELS }, (_, at) => at).filter((at) => box[at * PIXEL_FLOATS] !== 0);
      report.mostLost = Math.max(report.mostLost, boxBefore - inside.length);
      boxBefore = inside.length;
      const edge = inside.filter((at) => isAtEdge(box, at));
      const hole = inside.filter((at) => box[at * PIXEL_FLOATS + 1] !== 0);
      let before: Uint16Array | undefined;
      for (const seconds of SECONDS) {
        device.queue.writeBuffer(frame, FRAME.offsets['camera']! * 4, new Float32Array([...portal.origin, seconds]));
        const pixels = await pixelsOf(device, (encoder) => {
          cleared(encoder, picture, GREY).end();
          encoder.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: scene.depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } }).end();
          pass.draw(encoder, scene, picture, [portal], undefined, portal.origin);
        }, picture);
        const reaches = edge.reduce((most, at) => Math.max(most, changeAt(pixels, at)), 0);
        if (reaches > report.atTheEdge) Object.assign(report, { atTheEdge: reaches, edgeAt: portal.openness });
        report.strongest = inside.reduce((most, at) => Math.max(most, changeAt(pixels, at)), report.strongest);
        report.moments += 1;
        report.flowing = before ? flowBetween(before, pixels, inside) : report.flowing;
        before ??= pixels;
        const inRoom = await pixelsOf(device, (encoder) => {
          cleared(encoder, beyond, PEACH).end();
          cleared(encoder, picture, ROOM_PAPER).end();
          cleared(encoder, shown, NOTHING).end();
          pass.draw(encoder, scene, picture, [portal], 0, portal.origin);
          room.draw(encoder, shown, roomAround(portal), { being: undefined, picture: picture.createView() });
        }, shown);
        report.paperInside = hole.reduce((most, at) => Math.max(most, lightAt(inRoom, at)), report.paperInside);
      }
    }
    reports.push(report);
  }
  return reports;
}

const isWhole = ({ strongest, atTheEdge, mostLost, paperInside }: OutlineReport): boolean => paperInside < CHANGED && strongest >= PAPER * 0.9 && atTheEdge < CHANGED && mostLost <= 0;
const flowsAsItShould = ({ portal, flowing }: OutlineReport): boolean => SUBJECTS[portal]?.outline !== 'ink' || flowing > LEAST_FLOW;

declare global {
  interface Window {
    measurePortalOutline?: () => Promise<readonly (OutlineReport & { readonly isSound: boolean })[]>;
  }
}

window.measurePortalOutline = async () => (await measurePortalOutline()).map((report) => ({ ...report, isSound: isWhole(report) && flowsAsItShould(report) }));
