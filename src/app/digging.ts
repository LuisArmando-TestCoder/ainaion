/** @central Digging: while the dig key is held the being scoops sand or snow from under its feet. This is the one place that says what can be dug where the being stands, changes the dug volume, tells the line of sight to look again, and hands the renderer the 3D texture bytes and the pit mesh. */
import type { DugView } from '../engine/gpu/index.ts';
import { add, normalize, scale, type Vec3 } from '../engine/math/index.ts';
import { pitMesh, type Earth } from '../engine/mesh/index.ts';
import type { WalkerState } from '../engine/physics/index.ts';
import { biomeOnGround, DIG, DUG_WINDOW_CELLS, type DugVolume, type GroundKind, type Planet, surfaceRadius, type Volume } from '../engine/world/index.ts';

export type Diggable = Extract<GroundKind, 'sand' | 'snow'>;

export interface Digging {
  readonly atHand: (walker: WalkerState) => Diggable | undefined;
  readonly step: (walker: WalkerState, wantsToDig: boolean, seconds: number) => void;
  readonly scooped: () => Diggable | undefined;
  readonly view: () => DugView;
}

const NOTHING_DUG = 0;

export function diggableAt(planet: Planet, direction: Vec3, kind: GroundKind): Diggable | undefined {
  if (kind === 'sand' || kind === 'snow') return kind;
  return kind !== 'rock' && kind !== 'wood' && biomeOnGround(planet, direction).sand >= DIG.sandyFrom ? 'sand' : undefined;
}

export function createDigging(planet: Planet, dug: DugVolume, sight: Volume, kindAt: (direction: Vec3) => GroundKind): Digging {
  const earth: Earth = { surfaceRadius: (direction) => surfaceRadius(planet, direction), snowAt: (direction) => biomeOnGround(planet, direction).snow };
  let sinceScoop = 0;
  let scooped: Diggable | undefined;
  let seen = -1;
  let shown: DugView = { origin: [0, 0, 0], windowCells: NOTHING_DUG, revision: seen, cells: dug.bytes, pit: () => pitMesh(dug, earth) };

  const atHand = (walker: WalkerState): Diggable | undefined => {
    const up = normalize(walker.position);
    const depth = surfaceRadius(planet, up) - Math.hypot(...walker.position);
    return walker.grounded && depth < DIG.deepest ? diggableAt(planet, up, kindAt(up)) : undefined;
  };
  const scoopUnder = (position: Vec3): void => {
    dug.dig(add(position, scale(normalize(position), -DIG.scoopBelowFeet)), DIG.scoop);
  };

  return {
    atHand,
    scooped: () => scooped,
    step: (walker, wantsToDig, seconds) => {
      dug.follow(walker.position);
      sinceScoop += seconds;
      scooped = wantsToDig && sinceScoop >= 1 / DIG.scoopsPerSecond ? atHand(walker) : undefined;
      if (scooped) {
        sinceScoop = 0;
        scoopUnder(walker.position);
      }
      if (dug.revision() === seen) return;
      seen = dug.revision();
      sight.forget();
      shown = { ...shown, origin: dug.window(), windowCells: dug.extent() ? DUG_WINDOW_CELLS : NOTHING_DUG, revision: seen };
    },
    view: () => shown,
  };
}
