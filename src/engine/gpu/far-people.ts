/** @central Draws the people who are far away: a simple body for each, whose steps are read from the sheet of the players instead of being posed with bones. The body and the sheet come once, when they have been worked out, and until then nobody is far. Whoever stands outside the picture is not drawn. */
import { PLAIN_VERTEX_BYTES, type PeopleMotion } from '../anim/people-motion.ts';
import { add, normalize, scale } from '../math/vec3.ts';
import { seenBy } from '../world/in-view.ts';
import { type Late, renderPipeline } from './late-pipeline.ts';
import { motionLayout, motionsShown } from './motions.ts';
import type { Shown } from './scattered-pass.ts';
import type { FarPerson, FrameView } from './view.ts';

export const FAR_PERSON = { middleAbove: 0.9, reach: 1.5 } as const;

const PLAIN_VERTEX_BUFFER: GPUVertexBufferLayout = { arrayStride: PLAIN_VERTEX_BYTES, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 2, offset: 12, format: 'unorm8x4' }] };

interface Laid {
  readonly steps: PeopleMotion;
  readonly motions: Shown;
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
}

export type FarProgram = Pick<GPURenderPipelineDescriptor, 'depthStencil' | 'primitive'> & { readonly module: GPUShaderModule; readonly fragment: GPUFragmentState; readonly layouts: readonly GPUBindGroupLayout[] };

export interface FarPeople {
  readonly lay: (steps: PeopleMotion) => void;
  readonly drawSeen: (pass: GPURenderPassEncoder, people: readonly FarPerson[], firstRow: number, view: Pick<FrameView, 'viewProjection' | 'camera'>) => void;
}

export function createFarPeople(device: GPUDevice, { module, fragment, layouts, ...rest }: FarProgram): FarPeople {
  const label = 'far people';
  const pipeline: Late<GPURenderPipeline> = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [...layouts, motionLayout(device)] }),
    vertex: { module, entryPoint: 'farVertex', buffers: [PLAIN_VERTEX_BUFFER] },
    fragment,
    ...rest,
  });
  const filled = (data: Uint8Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: GPUBufferUsageFlags): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  let laid: Laid | undefined;
  return {
    lay: (steps) => {
      if (laid?.steps === steps) return;
      laid = { steps, motions: motionsShown(device, steps.sheet), vertices: filled(steps.vertices, GPUBufferUsage.VERTEX), indices: filled(steps.indices, GPUBufferUsage.INDEX) };
    },
    drawSeen: (pass, people, firstRow, view) => {
      if (!laid || people.length === 0) return;
      const { steps, motions, vertices, indices } = laid;
      const sees = seenBy(view);
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(2, motions.group);
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint32');
      people.forEach(({ body, at }, index) => {
        if (!sees(add(at, scale(normalize(at), FAR_PERSON.middleAbove)), FAR_PERSON.reach)) return;
        const { firstCorner, firstIndex, indexCount } = steps.runs[body];
        pass.drawIndexed(indexCount, 1, firstIndex, firstCorner, firstRow + index);
      });
    },
  };
}
