/** @central Has the steps of far people baked beside the running world, so they are ready after the same short while however slowly the pictures come. */
import { type BakedSteps, bakedStepsPatiently, type PeopleMotion, peopleMotionOf } from '../engine/anim/index.ts';
import { type BodyName, createWardrobe, type FigureMesh } from '../engine/body/index.ts';
import type { Patient } from '../engine/math/index.ts';
import { workedOutBeside } from './beside.ts';
import peopleThread from './people-thread.ts?thread';

type Bodies = Readonly<Record<BodyName, FigureMesh>>;

export async function stepsBeside(meshes: Bodies, inSlices: <Result>(work: Patient<Result>) => Promise<Result>, signal: AbortSignal): Promise<PeopleMotion> {
  return peopleMotionOf(await workedOutBeside<BakedSteps, never, Bodies>(peopleThread, () => bakedStepsPatiently(meshes, createWardrobe()), inSlices, signal, { begin: (say) => say(meshes), take: () => undefined }));
}
