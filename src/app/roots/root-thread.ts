/** @central The thread that works out the land of stone roots, the moment it is told whether somebody already stands there, and hands everything over without copying. If somebody does, it sends the ground round them ahead as parts, and goes on by where it was last told they are. It calls helpers, which are the same thread under another name and do one chore after another: as many as the machine bears while somebody waits for ground to stand on, and only `besidePlay` once somebody plays beside them. Where a browser gives it no helpers it does all the work itself. */
import { hurried } from '../../engine/math/index.ts';
import { landBuffersOf, loadRootsPatiently, loadRootsTogether, rootBuffersOf, type RootChore, type RootHand, type RootLand, type RootLoad, type RootWatch, rootWorker } from '../../engine/mesh/index.ts';
import type { Spot } from '../../engine/world/index.ts';
import type { PartDone } from '../beside.ts';

export interface Whereabouts {
  readonly eye: Spot | undefined;
}

interface Thread {
  readonly name: string;
  readonly location: { readonly href: string };
  readonly navigator: { readonly hardwareConcurrency?: number };
  readonly postMessage: (answer: unknown, handed?: readonly ArrayBuffer[]) => void;
  onmessage: ((event: MessageEvent) => void) | null;
}

const HELPER = 'a helper for the roots';
const HELPERS = { most: 4, besidePlay: 2, ofCores: 0.5 } as const;
const thread = globalThis as unknown as Thread;

function helpAlong(): void {
  const work = rootWorker();
  thread.onmessage = ({ data }: MessageEvent<RootChore>) => thread.postMessage(hurried(work(data)));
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

async function grownWithHelp(watch: RootWatch | undefined): Promise<RootLoad> {
  const wanted = Math.min(watch ? HELPERS.most : HELPERS.besidePlay, Math.floor((thread.navigator.hardwareConcurrency ?? 1) * HELPERS.ofCores));
  if (wanted < 2) return hurried(loadRootsPatiently(watch));
  const helpers: Worker[] = [];
  try {
    while (helpers.length < wanted) helpers.push(new Worker(thread.location.href, { name: HELPER }));
    return await loadRootsTogether(helpers.map(handOf), watch, { keeps: HELPERS.besidePlay, letGo: (hand) => helpers[hand]!.terminate() });
  } catch {
    return hurried(loadRootsPatiently());
  } finally {
    for (const helper of helpers) helper.terminate();
  }
}

function sendAhead(land: RootLand): void {
  const done: PartDone<RootLand> = { part: land };
  thread.postMessage(done, landBuffersOf(land));
}

function awaitWhereabouts(): void {
  let eye: Spot | undefined;
  let hasBegun = false;
  thread.onmessage = ({ data }: MessageEvent<Whereabouts>) => {
    eye = data.eye ?? eye;
    if (hasBegun) return;
    hasBegun = true;
    void grownWithHelp(eye && { eye: () => eye!, show: sendAhead }).then((load) => thread.postMessage(load, rootBuffersOf(load)));
  };
}

if (thread.name === HELPER) helpAlong();
else awaitWhereabouts();
