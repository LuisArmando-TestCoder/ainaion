/** @central What settles on a lens when it passes through things: drops, dust, snow, frost or blades of grass. Any source tells it as a `Meeting`: what it is made of, how much of it the lens met, from 0 to 1, and its colour. `createLens` lets it gather little by little, each kind towards its own fullness and never at once, and lets it go again by itself: drops run off, dust is blown away, snow and frost melt, and water washes the rest off. What is shown follows a smoothstep up to the kind's `most`, so nothing ever snaps in or out. A clean lens answers undefined, and then nobody draws anything. */
import type { Restore } from '../../math/restore.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { mix, type Vec3 } from '../../math/vec3.ts';

export const RESIDUES = ['water', 'dust', 'snow', 'frost', 'blades'] as const;
export type Residue = (typeof RESIDUES)[number];

export interface Meeting {
  readonly of: Residue;
  readonly amount: number;
  readonly colour: Vec3;
}

interface Settles {
  readonly fills: number;
  readonly lasts: number;
  readonly most: number;
}

export const LENS_RESIDUE = {
  kinds: {
    water: { fills: 0.9, lasts: 5, most: 1 },
    dust: { fills: 0.45, lasts: 14, most: 0.9 },
    snow: { fills: 0.6, lasts: 8, most: 0.9 },
    frost: { fills: 0.22, lasts: 16, most: 0.85 },
    blades: { fills: 0.5, lasts: 11, most: 0.9 },
  },
  washes: 1.2,
  clean: 0.004,
} as const satisfies { readonly kinds: Readonly<Record<Residue, Settles>>; readonly washes: number; readonly clean: number };

interface Layer {
  readonly lain: number;
  readonly colour: Vec3;
}
type Layers = Readonly<Record<Residue, Layer>>;

export interface LensShown {
  readonly share: Readonly<Record<Residue, number>>;
  readonly dust: Vec3;
  readonly blades: Vec3;
  readonly seconds: number;
}

export interface Lens {
  readonly step: (meetings: readonly Meeting[], seconds: number) => void;
  readonly shown: (seconds: number) => LensShown | undefined;
  readonly keep: () => Restore;
}

const each = <Value>(valueOf: (kind: Residue) => Value): Readonly<Record<Residue, Value>> => Object.fromEntries(RESIDUES.map((kind) => [kind, valueOf(kind)])) as Record<Residue, Value>;
const CLEAN: Layers = each(() => ({ lain: 0, colour: [0, 0, 0] }));

const metOf = (meetings: readonly Meeting[], kind: Residue): number => Math.min(1, meetings.reduce((sum, { of, amount }) => (of === kind ? sum + amount : sum), 0));

function settled({ lain, colour }: Layer, kind: Residue, meetings: readonly Meeting[], washed: number, seconds: number): Layer {
  const { fills, lasts } = LENS_RESIDUE.kinds[kind];
  const gains = metOf(meetings, kind) * fills;
  const loses = 1 / lasts + washed;
  const rate = gains + loses;
  const next = gains / rate + (lain - gains / rate) * Math.exp(-rate * seconds);
  if (gains === 0 && next < LENS_RESIDUE.clean) return { lain: 0, colour };
  const fresh = meetings.find(({ of }) => of === kind);
  return { lain: next, colour: fresh ? mix(colour, fresh.colour, 1 - Math.exp((-gains * seconds) / Math.max(next, 1e-6))) : colour };
}

export function createLens(): Lens {
  let layers = CLEAN;
  return {
    step: (meetings, seconds) => {
      if (meetings.length === 0 && RESIDUES.every((kind) => layers[kind].lain === 0)) return;
      const washes = metOf(meetings, 'water') * LENS_RESIDUE.washes;
      const before = layers;
      layers = each((kind) => settled(before[kind], kind, meetings, kind === 'water' ? 0 : washes, seconds));
    },
    shown: (seconds) => {
      if (RESIDUES.every((kind) => layers[kind].lain === 0)) return undefined;
      return { share: each((kind) => LENS_RESIDUE.kinds[kind].most * smoothstep(0, 1, layers[kind].lain)), dust: layers.dust.colour, blades: layers.blades.colour, seconds };
    },
    keep: () => {
      const then = layers;
      return () => {
        layers = then;
      };
    },
  };
}
