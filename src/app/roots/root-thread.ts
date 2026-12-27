/** @central The thread that works out the land of stone roots: it does so once, the moment it is started, and hands everything over without copying. */
import { hurried } from '../../engine/math/index.ts';
import { loadRootsPatiently, rootBuffersOf } from '../../engine/mesh/index.ts';

const thread = globalThis as unknown as { postMessage: (load: unknown, handed: readonly ArrayBuffer[]) => void };
const load = hurried(loadRootsPatiently());
thread.postMessage(load, rootBuffersOf(load));
