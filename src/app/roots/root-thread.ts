/** @central The thread that works out the land of stone roots, the moment it is started, and hands everything over without copying. It calls helpers, which are the same thread under another name and do one chore after another. Where a browser gives it no helpers it does all the work itself. */
import { hurried } from '../../engine/math/index.ts';
import { loadRootsPatiently, loadRootsTogether, rootBuffersOf, type RootChore, type RootHand, type RootLoad, rootWorker } from '../../engine/mesh/index.ts';

interface Thread {
  readonly name: string;
  readonly location: { readonly href: string };
  readonly navigator: { readonly hardwareConcurrency?: number };
  readonly postMessage: (answer: unknown, handed?: readonly ArrayBuffer[]) => void;
  onmessage: ((event: MessageEvent<RootChore>) => void) | null;
}

const HELPER = 'a helper for the roots';
const HELPERS = { most: 4, ofCores: 0.5 } as const;
const thread = globalThis as unknown as Thread;

function helpAlong(): void {
  const work = rootWorker();
  thread.onmessage = ({ data }) => thread.postMessage(hurried(work(data)));
}

interface Expected {
  readonly resolve: (answer: unknown) => void;
  readonly reject: (reason: unknown) => void;
}

function handOf(helper: Worker): RootHand {
  const awaited: Expected[] = [];
  helper.onmessage = ({ data }: MessageEvent<unknown>) => awaited.shift()?.resolve(data);
  helper.onerror = (reason) => awaited.splice(0).forEach(({ reject }) => reject(reason));
  return (chore) =>
    new Promise((resolve, reject) => {
      awaited.push({ resolve, reject });
      helper.postMessage(chore);
    });
}

async function grownWithHelp(): Promise<RootLoad> {
  const wanted = Math.min(HELPERS.most, Math.floor((thread.navigator.hardwareConcurrency ?? 1) * HELPERS.ofCores));
  if (wanted < 2) return hurried(loadRootsPatiently());
  const helpers: Worker[] = [];
  try {
    while (helpers.length < wanted) helpers.push(new Worker(thread.location.href, { name: HELPER }));
    return await loadRootsTogether(helpers.map(handOf));
  } catch {
    return hurried(loadRootsPatiently());
  } finally {
    for (const helper of helpers) helper.terminate();
  }
}

if (thread.name === HELPER) helpAlong();
else void grownWithHelp().then((load) => thread.postMessage(load, rootBuffersOf(load)));
