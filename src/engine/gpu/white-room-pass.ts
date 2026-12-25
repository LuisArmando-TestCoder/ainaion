/** @central Draws the white room and the being in it: on its own while the world loads, and afterwards over the graded picture of whatever else stands in it. */
import type { Mat4 } from '../math/mat4.ts';
import type { Vec3 } from '../math/vec3.ts';
import { FIGURE_VERTEX_BUFFERS, type FigureShape } from './figure-shape.ts';
import { isReady, type Late, partOf, renderPipeline } from './late-pipeline.ts';
import { MOST_ROOM_SHADOWS, ROOM, WHITE_ROOM_BOX_WGSL, whiteRoomFigureWgsl } from './shaders/white-room.wgsl.ts';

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
  readonly shadows: readonly RoomShadow[];
  readonly seconds: number;
}

export interface StandingInRoom {
  readonly being: GPUTexture | undefined;
  readonly picture: GPUTextureView;
}

export interface WhiteRoomPass {
  readonly isReady: () => boolean;
  readonly welcome: (being: FigureShape) => void;
  readonly canShowBeing: () => boolean;
  readonly draw: (encoder: GPUCommandEncoder, output: GPUTexture, shot: RoomShot, standing?: StandingInRoom) => void;
  readonly close: () => void;
}

interface Mask {
  readonly smooth: GPUTexture;
  readonly settled: GPUTexture;
}

interface Being {
  readonly shape: FigureShape;
  readonly pipeline: Late<GPURenderPipeline>;
}

const SAMPLES = 4;
const MASK_FORMAT: GPUTextureFormat = 'r8unorm';
const WALLS = 'white room';
const BEING = 'white room being';
const OVER: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };

export function createWhiteRoomPass(device: GPUDevice, format: GPUTextureFormat): WhiteRoomPass {
  const data = new Float32Array(ROOM.floats);
  const uniform = device.createBuffer({ label: WALLS, size: data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const nobody = device.createTexture({ label: 'nobody', size: [1, 1], format: MASK_FORMAT, usage: GPUTextureUsage.TEXTURE_BINDING });
  const uniformEntry: GPUBindGroupLayoutEntry = { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } };
  const wallsLayout = device.createBindGroupLayout({ label: WALLS, entries: [uniformEntry, { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} }, { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} }] });
  const beingLayout = device.createBindGroupLayout({ label: BEING, entries: [uniformEntry] });
  const beingGroup = device.createBindGroup({ label: BEING, layout: beingLayout, entries: [{ binding: 0, resource: { buffer: uniform } }] });
  const walls = partOf(device, WALLS, () => {
    const module = device.createShaderModule({ label: WALLS, code: WHITE_ROOM_BOX_WGSL });
    return renderPipeline(device, {
      label: WALLS,
      layout: device.createPipelineLayout({ bindGroupLayouts: [wallsLayout] }),
      vertex: { module, entryPoint: 'vertexMain' },
      fragment: { module, entryPoint: 'fragmentMain', targets: [{ format, blend: OVER }] },
      primitive: { topology: 'triangle-list' },
    });
  });
  let mask: Mask | undefined;
  let being: Being | undefined;

  const letGo = (): void => {
    if (mask) [mask.smooth, mask.settled].forEach((texture) => texture.destroy());
    mask = undefined;
  };
  const maskFor = ({ width, height }: GPUTexture): Mask => {
    if (mask?.settled.width === width && mask.settled.height === height) return mask;
    letGo();
    const size = [width, height];
    mask = {
      smooth: device.createTexture({ label: 'being, smooth', size, format: MASK_FORMAT, sampleCount: SAMPLES, usage: GPUTextureUsage.RENDER_ATTACHMENT }),
      settled: device.createTexture({ label: 'being', size, format: MASK_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }),
    };
    return mask;
  };

  const describe = (shot: RoomShot, { width, height }: GPUTexture, isAlone: boolean): void => {
    const put = (name: string, values: ArrayLike<number>): void => data.set(values, ROOM.offsets[name]);
    put('viewProjection', shot.viewProjection);
    put('inverseViewProjection', shot.inverseViewProjection);
    put('camera', [...shot.camera, shot.seconds]);
    put('feet', [...shot.feet, 0]);
    put('right', [...shot.right, 0]);
    put('up', [...shot.up, 0]);
    put('ahead', [...shot.ahead, 0]);
    put('walked', [...shot.walked, 0, 0]);
    put('screen', [width, height, isAlone ? 0 : 1, 0]);
    Array.from({ length: MOST_ROOM_SHADOWS }, (_, index) => shot.shadows[index]).forEach((shadow, index) => put(`shadow${index}`, shadow ? [...shadow.at, shadow.radius] : [0, 0, 0, 0]));
    device.queue.writeBuffer(uniform, 0, data);
  };

  const canShowBeing = (): boolean => being !== undefined && isReady(device, BEING);

  const markBeing = (encoder: GPUCommandEncoder, output: GPUTexture, { shape, pipeline }: Being): GPUTexture => {
    const { smooth, settled } = maskFor(output);
    const pass = encoder.beginRenderPass({ label: BEING, colorAttachments: [{ view: smooth.createView(), resolveTarget: settled.createView(), loadOp: 'clear', storeOp: 'discard', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] });
    pass.setPipeline(pipeline.now);
    pass.setBindGroup(0, beingGroup);
    pass.setBindGroup(1, shape.boneGroup);
    shape.draw(pass);
    pass.end();
    return settled;
  };

  return {
    isReady: () => isReady(device, WALLS),
    canShowBeing,
    close: letGo,
    welcome: (shape) => {
      const module = device.createShaderModule({ label: BEING, code: whiteRoomFigureWgsl(shape.boneCount) });
      const pipeline = partOf(device, BEING, () =>
        renderPipeline(device, {
          label: BEING,
          layout: device.createPipelineLayout({ bindGroupLayouts: [beingLayout, shape.boneLayout] }),
          vertex: { module, entryPoint: 'vertexMain', buffers: [...FIGURE_VERTEX_BUFFERS] },
          fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: MASK_FORMAT }] },
          primitive: { topology: 'triangle-list', cullMode: 'none' },
          multisample: { count: SAMPLES },
        }));
      being = { shape, pipeline };
    },
    draw: (encoder, output, shot, standing) => {
      const isAlone = standing === undefined;
      describe(shot, output, isAlone);
      const own = isAlone && being && canShowBeing() ? markBeing(encoder, output, being) : nobody;
      const pass = encoder.beginRenderPass({ label: WALLS, colorAttachments: [{ view: output.createView(), loadOp: isAlone ? 'clear' : 'load', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }] });
      pass.setPipeline(walls.now);
      pass.setBindGroup(0, device.createBindGroup({ label: WALLS, layout: wallsLayout, entries: [{ binding: 0, resource: { buffer: uniform } }, { binding: 1, resource: (standing?.being ?? own).createView() }, { binding: 2, resource: standing?.picture ?? nobody.createView() }] }));
      pass.draw(3);
      pass.end();
    },
  };
}
