/** @central Carving on the wall in the room with the window: while he works, the chisel cuts where he looks, if that place is within his arm's reach, and every little way it knocks. What he has made is kept in this browser when he stops, and is there again when he comes back. */
import type { Vec3 } from '../engine/math/index.ts';
import { aimedAt, type Carving, CARVING, isOnPanel, type Spot } from '../engine/world/index.ts';

export const CARVING_PLAY = { reach: 2, eyes: 1.6, longestCut: 0.4, knocksEvery: 0.05, keepsAfter: 0.8, knock: 0.35 } as const;

export interface CarvingHands {
  readonly eye: Spot;
  readonly look: Spot;
  readonly works: boolean;
}

export interface CarvingKeep {
  readonly read: () => Uint8Array | undefined;
  readonly write: (cells: Uint8Array) => void;
}

export interface CarvingPlay {
  readonly step: (hands: CarvingHands | undefined, seconds: number) => number;
}

export function openCarvingKeep(seed: number, store: () => Storage = () => localStorage): CarvingKeep {
  const name = `ainaion-carving-${seed}`;
  return {
    read: () => {
      try {
        const kept = store().getItem(name);
        return kept === null ? undefined : Uint8Array.from(atob(kept), (letter) => letter.charCodeAt(0));
      } catch {
        return undefined;
      }
    },
    write: (cells) => {
      try {
        store().setItem(name, btoa(Array.from(cells, (depth) => String.fromCharCode(depth)).join('')));
      } catch {
        return;
      }
    },
  };
}

export function createCarvingPlay(carving: Carving, keep: CarvingKeep): CarvingPlay {
  const kept = keep.read();
  if (kept) carving.restore(kept);
  let written = carving.revision();
  let last: readonly [number, number] | undefined;
  let sinceCut = 0;
  let sinceKnock = 0;
  return {
    step: (hands, seconds) => {
      const aim = hands?.works ? aimedAt(carving.wall, hands.eye, hands.look) : undefined;
      const at = aim && aim.metres < CARVING_PLAY.reach && isOnPanel(aim.at) ? aim.at : undefined;
      carving.hold(at);
      sinceCut += seconds;
      if (!at) {
        last = undefined;
        if (carving.revision() !== written && sinceCut > CARVING_PLAY.keepsAfter) {
          written = carving.revision();
          keep.write(carving.cells);
        }
        return 0;
      }
      const from = last && Math.hypot(at[0] - last[0], at[1] - last[1]) < CARVING_PLAY.longestCut ? last : at;
      const before = carving.revision();
      carving.cut(from, at);
      last = at;
      if (carving.revision() === before) return 0;
      sinceCut = 0;
      sinceKnock += Math.max(Math.hypot(at[0] - from[0], at[1] - from[1]), CARVING.gouge.wide * 0.2);
      if (sinceKnock < CARVING_PLAY.knocksEvery) return 0;
      sinceKnock = 0;
      return CARVING_PLAY.knock;
    },
  };
}

export const eyesOver = (feet: Spot): Spot => [feet[0], feet[1] + CARVING_PLAY.eyes, feet[2]];

export const wayBetween = (from: Vec3, to: Vec3): Spot => {
  const metres = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  return [(to[0] - from[0]) / metres, (to[1] - from[1]) / metres, (to[2] - from[2]) / metres];
};
