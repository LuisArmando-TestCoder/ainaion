/** @central Draws the white room and the being in its own colours: on its own while the world loads, and then as a veil over the finished world until the last tile has turned. It has four samples a pixel, because the finish that smooths the world never touches it. */
import type { Mat4 } from '../math/mat4.ts';
import type { Vec3 } from '../math/vec3.ts';
import { GATHERED_AFTER } from '../world/figure-gathering.ts';
import { figureVertexBuffers, type FigureShape } from './figure-shape.ts';
import { createFullscreenPass } from './fullscreen.ts';
import { isReady, partOf, renderPipeline, type Late } from './late-pipeline.ts';
import { DEPTH_FORMAT } from './scene-targets.ts';
import { MOST_ROOM_SHADOWS, ROOM, ROOM_OVER_WGSL, WHITE_ROOM_BOX_WGSL, whiteRoomFigureWgsl } from './shaders/white-room.wgsl.ts';

export interface RoomShadow {
  readonly at: Vec3;
  readonly radius: number;
}

export interface RoomShot {
  readonly viewProjection: Mat4;
  readonly inverseViewProjection: Mat4;
  readonly camera: Vec3;
  readonly feet: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly walked: readonly [number, number];
  readonly openedAt: readonly [number, number];
  readonly shadows: readonly RoomShadow[];
  readonly seconds: number;
  readonly gathering: number;
  readonly opening: number;
  readonly darkMetres: number;
  readonly pulse: number;
}

export interface WhiteRoomPass {
  readonly isReady: () => boolean;
  readonly welcome: (being: FigureShape) => void;
  readonly canShowBeing: () => boolean;
  readonly draw: (encoder: GPUCommandEncoder, output: GPUTexture, shot: RoomShot, being?: GPUTexture) => void;
  readonly close: () => void;
}

interface Targets {
  readonly smooth: GPUTexture;
  readonly depth: GPUTexture;
  readonly picture: GPUTexture;
}

interface Being {
  readonly shape: FigureShape;
  readonly body: Late<GPURenderPipeline>;
  readonly motes: Late<GPURenderPipeline>;
}

const SAMPLES = 4;
const ROOM_FORMAT: GPUTextureFormat = 'rgba8unorm';
const WALLS = 'white room';
const BEING = 'white room being';
const OVER: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };

export function createWhiteRoomPass(device: GPUDevice, format: GPUTextureFormat): WhiteRoomPass {
  const data = new Float32Array(ROOM.floats);
  const uniform = device.createBuffer({ label: 'white room', size: data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const nobody = device.createTexture({ label: 'nobody', size: [1, 1], format: 'r8unorm', usage: GPUTextureUsage.TEXTURE_BINDING });
  const both = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  const roomLayout = device.createBindGroupLayout({ label: WALLS, entries: [{ binding: 0, visibility: both, buffer: { type: 'uniform' } }, { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} }] });
  const multisample = { count: SAMPLES };
  const targets = [{ format: ROOM_FORMAT }];
  const [walls, over] = partOf(device, WALLS, () => {
    const module = device.createShaderModule({ label: WALLS, code: WHITE_ROOM_BOX_WGSL });
    const box = renderPipeline(device, {
      label: WALLS,
      layout: device.createPipelineLayout({ bindGroupLayouts: [roomLayout] }),
      vertex: { module, entryPoint: 'vertexMain' },
      fragment: { module, entryPoint: 'fragmentMain', targets },
      primitive: { topology: 'triangle-list' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'always' },
      multisample,
    });
    return [box, createFullscreenPass(device, 'white room over', ROOM_OVER_WGSL, format, ['color'], OVER)] as const;
  });
  let bound: Targets | undefined;
  let being: Being | undefined;

  const letGo = (): void => {
    if (bound) [bound.smooth, bound.depth, bound.picture].forEach((texture) => texture.destroy());
    bound = undefined;
  };
  const targetsFor = ({ width, height }: GPUTexture): Targets => {
    if (bound?.picture.width === width && bound.picture.height === height) return bound;
    letGo();
    const target = (label: string, kind: GPUTextureFormat, sampleCount: number): GPUTexture =>
      device.createTexture({ label, size: [width, height], format: kind, sampleCount, usage: GPUTextureUsage.RENDER_ATTACHMENT | (sampleCount === 1 ? GPUTextureUsage.TEXTURE_BINDING : 0) });
    bound = { smooth: target('white room smooth', ROOM_FORMAT, SAMPLES), depth: target('white room depth', DEPTH_FORMAT, SAMPLES), picture: target('white room picture', ROOM_FORMAT, 1) };
    return bound;
  };

  const describe = (shot: RoomShot, { width, height }: GPUTexture): void => {
    const put = (name: string, values: ArrayLike<number>): void => data.set(values, ROOM.offsets[name]);
    put('viewProjection', shot.viewProjection);
    put('inverseViewProjection', shot.inverseViewProjection);
    put('camera', [...shot.camera, shot.seconds]);
    put('feet', [...shot.feet, shot.opening]);
    put('right', [...shot.right, 0]);
    put('up', [...shot.up, 0]);
    put('ahead', [...shot.ahead, shot.gathering]);
    put('walked', [...shot.walked, ...shot.openedAt]);
    put('screen', [width, height, shot.darkMetres, shot.pulse]);
    Array.from({ length: MOST_ROOM_SHADOWS }, (_, index) => shot.shadows[index]).forEach((shadow, index) => put(`shadow${index}`, shadow ? [...shadow.at, shadow.radius] : [0, 0, 0, 0]));
    device.queue.writeBuffer(uniform, 0, data);
  };

  const canShowBeing = (): boolean => being !== undefined && isReady(device, BEING);

  const drawBeing = (pass: GPURenderPassEncoder, { shape, body, motes }: Being, gathering: number): void => {
    pass.setBindGroup(1, shape.boneGroup);
    pass.setPipeline(body.now);
    shape.draw(pass);
    if (gathering >= GATHERED_AFTER) return;
    pass.setPipeline(motes.now);
    shape.wear(pass);
    pass.draw(4, shape.vertexCount);
  };

  return {
    isReady: () => isReady(device, WALLS),
    canShowBeing,
    close: letGo,
    welcome: (shape) => {
      being = partOf(device, BEING, () => {
        const module = device.createShaderModule({ label: BEING, code: whiteRoomFigureWgsl(shape.boneCount) });
        const layout = device.createPipelineLayout({ bindGroupLayouts: [roomLayout, shape.boneLayout] });
        const drawn = (name: 'body' | 'mote', topology: GPUPrimitiveTopology, stepMode: GPUVertexStepMode): Late<GPURenderPipeline> =>
          renderPipeline(device, {
            label: `white room ${name}`,
            layout,
            vertex: { module, entryPoint: `${name}Vertex`, buffers: figureVertexBuffers(stepMode) },
            fragment: { module, entryPoint: `${name}Fragment`, targets },
            primitive: { topology, cullMode: 'none' },
            depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
            multisample,
          });
        return { shape, body: drawn('body', 'triangle-list', 'vertex'), motes: drawn('mote', 'triangle-strip', 'instance') };
      });
    },
    draw: (encoder, output, shot, marked = nobody) => {
      const { smooth, depth, picture } = targetsFor(output);
      describe(shot, output);
      const pass = encoder.beginRenderPass({
        label: WALLS,
        colorAttachments: [{ view: smooth.createView(), resolveTarget: picture.createView(), loadOp: 'clear', storeOp: 'discard', clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
        depthStencilAttachment: { view: depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'discard' },
      });
      pass.setBindGroup(0, device.createBindGroup({ label: WALLS, layout: roomLayout, entries: [{ binding: 0, resource: { buffer: uniform } }, { binding: 1, resource: marked.createView() }] }));
      pass.setPipeline(walls.now);
      pass.draw(3);
      if (being && canShowBeing() && shot.gathering >= 0) drawBeing(pass, being, shot.gathering);
      pass.end();
      over.run(encoder, over.bind(picture.createView()), output.createView(), shot.opening >= 0 ? 'load' : 'clear');
    },
  };
}
