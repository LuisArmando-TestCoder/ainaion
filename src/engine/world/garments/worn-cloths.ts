/** @central Keeps one cloth for everybody who wears a poncho and moves them all on together. Whoever asks says who wears one, on which body and what surrounds it, and how much time has passed; the answer is the net of each, in the frame of its wearer. All of it is plain data, so it can be worked out in a thread of its own. A new wearer, or one with another body, gets a cloth that has hung for `settles` seconds; whoever is no longer named loses it. One step covers `longestStep` seconds at most, and nobody counts as nearer to the eye than `nearest` metres. All cloths together may cost `mostWork`, in points times small steps a second, as the cloth engine counts it: while they ask for more, the one that is seen smallest is worked out more coarsely. */
import { BODIES, type BodyName } from '../../body/bodies.ts';
import { GRAVITY } from '../../gravity/pull.ts';
import { type Cloth, type ClothState, type ClothSurroundings, createCloth, sharedPixels } from '../../mappings/cloth/index.ts';
import { collarPlaces } from './collar.ts';
import { PONCHO_WOOL, ponchoCut, sizeFor } from './poncho.ts';
import { ponchoNet } from './poncho-net.ts';

export const WORN_CLOTHS = { settles: 1.5, longestStep: 0.05, nearest: 0.3, mostWork: 900_000 } as const;

export interface ClothWearer {
  readonly who: number;
  readonly body: BodyName;
  readonly around: ClothSurroundings;
}

export interface ClothsAsked {
  readonly passed: number;
  readonly wearers: readonly ClothWearer[];
}

export interface HungNet {
  readonly who: number;
  readonly body: BodyName;
  readonly net: Float32Array<ArrayBuffer>;
}

interface Tailored {
  readonly cloth: Cloth;
  readonly cell: number;
  readonly netOf: ReturnType<typeof ponchoNet>;
}

interface Hanging {
  readonly body: BodyName;
  readonly state: ClothState;
}

function tailoredFor(body: BodyName): Tailored {
  const size = sizeFor(BODIES[body]);
  const cut = ponchoCut(size);
  const cloth = createCloth({ ...cut, pins: collarPlaces(size) }, PONCHO_WOOL, GRAVITY);
  return { cloth, cell: cut.cell, netOf: ponchoNet(cloth.mesh.places, size) };
}

export function createWornCloths(): (asked: ClothsAsked) => readonly HungNet[] {
  const tailored: Partial<Record<BodyName, Tailored>> = {};
  const tailorOf = (body: BodyName): Tailored => (tailored[body] ??= tailoredFor(body));
  let hanging: ReadonlyMap<number, Hanging> = new Map();
  return ({ passed, wearers }) => {
    const pixels = sharedPixels(wearers.map(({ body, around: { pixel } }) => ({ work: tailorOf(body).cloth.work, cell: tailorOf(body).cell, pixel })), WORN_CLOTHS.mostWork);
    const movedOn = wearers.map(({ who, body, around }, index) => {
      const { cloth } = tailorOf(body);
      const seen = { ...around, pixel: pixels[index]! };
      const known = hanging.get(who);
      return { who, body, state: known?.body === body ? cloth.step(known.state, seen, passed) : cloth.settled(seen, WORN_CLOTHS.settles) };
    });
    hanging = new Map(movedOn.map(({ who, ...hung }) => [who, hung]));
    return movedOn.map(({ who, body, state }) => {
      const { cloth, netOf } = tailorOf(body);
      const at = new Float32Array(cloth.mesh.corners * 3);
      cloth.drawn(state, at, new Float32Array(at.length));
      return { who, body, net: netOf(at) };
    });
  };
}
