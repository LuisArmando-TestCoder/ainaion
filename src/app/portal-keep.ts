/** @central Keeps the power to make portals between visits, in this browser only, with the last entrance and the way chosen last. That anything is kept at all means the power was given. When the browser refuses, the power still lasts as long as the page. */
import type { Vec3 } from '../engine/math/index.ts';
import { PORTAL, type Portal } from '../engine/world/index.ts';
import { isWay, type Way } from './ways.ts';

export interface KeptPortals {
  readonly entrance: Portal | undefined;
  readonly way: Way | undefined;
}

export interface PortalKeep {
  readonly read: () => KeptPortals | undefined;
  readonly write: (kept: KeptPortals) => void;
}

const isPoint = (value: unknown): value is Vec3 => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

function portalFrom(kept: Partial<Portal> | null | undefined): Portal | undefined {
  const { origin, right, up, normal } = kept ?? {};
  return isPoint(origin) && isPoint(right) && isPoint(up) && isPoint(normal) ? { origin, right, up, normal, width: PORTAL.width, height: PORTAL.height } : undefined;
}

export function openPortalKeep(seed: number, store: () => Storage = () => localStorage): PortalKeep {
  const name = `ainaion-portals-${seed}`;
  return {
    read: () => {
      try {
        const kept = JSON.parse(store().getItem(name) ?? 'null') as { entrance?: Partial<Portal>; way?: string } | null;
        return kept ? { entrance: portalFrom(kept.entrance), way: isWay(kept.way) ? kept.way : undefined } : undefined;
      } catch {
        return undefined;
      }
    },
    write: ({ entrance, way }) => {
      try {
        store().setItem(name, JSON.stringify({ entrance, way }));
      } catch {
        return;
      }
    },
  };
}
