/** @central The thread that grows the woods of Voluna. It is told once where the rift opens, builds the planet and its woods exactly as the page does, and from then on grows any plot it is asked for. It remembers what it grew, so a plot costs little when those beside it were asked for before. */
import { hurried } from '../../engine/math/index.ts';
import { buildPlanet, createWoods, type PlanetWoods, type PlotAsk, type RiftSite, rootSpace, volunaAt } from '../../engine/world/index.ts';
import { volunaWoodGrounds } from './voluna-grounds.ts';

export type WoodAsk = PlotAsk | { readonly site: RiftSite; readonly seed: number };

const thread = globalThis as unknown as { onmessage: (event: MessageEvent<WoodAsk>) => void; postMessage: (answer: unknown) => void };
let woods: PlanetWoods | undefined;

thread.onmessage = ({ data: ask }) => {
  if ('site' in ask) {
    const voluna = buildPlanet(ask.seed, volunaAt(rootSpace(ask.site)));
    const { chalet, trails } = voluna.recipe;
    if (chalet) hurried(chalet.layPatiently(ask.seed));
    if (trails) hurried(trails.layPatiently(ask.seed));
    woods = createWoods(voluna, volunaWoodGrounds(voluna, ask.seed));
    thread.postMessage(true);
    return;
  }
  thread.postMessage(woods!.plotAt(woods!.plotUnder(ask.up), ask.storey));
};
