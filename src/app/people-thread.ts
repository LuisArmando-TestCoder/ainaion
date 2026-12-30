/** @central The thread that bakes the steps of far people, once it has been told how the bodies look, and hands them over without copying. */
import { bakedStepsPatiently } from '../engine/anim/index.ts';
import { type BodyName, createWardrobe, type FigureMesh } from '../engine/body/index.ts';
import { hurried } from '../engine/math/index.ts';

const thread = globalThis as unknown as { onmessage: (event: MessageEvent<Readonly<Record<BodyName, FigureMesh>>>) => void; postMessage: (steps: unknown, handed: readonly ArrayBuffer[]) => void };
thread.onmessage = ({ data }) => {
  const steps = hurried(bakedStepsPatiently(data, createWardrobe()));
  thread.postMessage(steps, [steps.sheet.texels.buffer, steps.vertices.buffer, steps.indices.buffer]);
};
