/** @central Lets a thread grow the woods of Voluna (`wood-thread.ts`), so they keep up with any traveller however slow the pictures are. The thread builds its planet as soon as the page knows where the rift opens, and then grows the plots in the order they are asked for. Where a browser refuses the thread, every question is turned down and the page grows the woods itself. */
import type { PlotAsk, RiftSite, WoodPlot } from '../../engine/world/index.ts';
import { createAskedThread } from '../asked-thread.ts';
import woodThread from './wood-thread.ts?thread';
import type { WoodAsk } from './wood-thread.ts';

export function askVolunaWoods(site: RiftSite, seed: number, signal: AbortSignal): (ask: PlotAsk) => Promise<WoodPlot> {
  const ask = createAskedThread<WoodAsk>(woodThread, signal);
  const isBuilt = ask<boolean>({ site, seed });
  return (plot) => isBuilt.then(() => ask<WoodPlot>(plot));
}
