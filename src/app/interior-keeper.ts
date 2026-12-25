/** @central When the inside of the great ship exists. Every step it is told how much of it anyone could see, and it follows: nothing, the plain room behind the open hatch, or all of it, built a section at a time with what is looked at first. The moment nobody could see it any more, all of it is let go. */
import { type InteriorBuilt, interiorFloats } from '../engine/gpu/index.ts';
import type { Patient, Vec3 } from '../engine/math/index.ts';
import { INTERIOR_SECTIONS, inOrderOfSight, type InteriorSection, interiorShapes, type InteriorShape } from '../engine/world/index.ts';

export type InteriorWanted = 'nothing' | 'shell' | 'whole';
export type InteriorState = 'absent' | 'shell' | 'building' | 'whole';

export interface Sighted {
  readonly wanted: InteriorWanted;
  readonly passes: boolean;
  readonly eye: Vec3;
  readonly looking: Vec3;
}

export interface InteriorKeeper {
  readonly step: (seen: Sighted) => void;
  readonly sections: () => readonly InteriorBuilt[];
  readonly state: () => InteriorState;
}

const ROOMS = INTERIOR_SECTIONS.length - 1;

export function createInteriorKeeper(): InteriorKeeper {
  let built: readonly InteriorBuilt[] = [];
  let wanted: InteriorWanted = 'nothing';
  let work: { readonly name: InteriorSection; readonly steps: Patient<readonly InteriorShape[]> } | null = null;
  const has = (name: InteriorSection): boolean => built.some((section) => section.name === name);
  const nextOf = ({ passes, eye, looking }: Sighted): InteriorSection | undefined => [...(passes ? ['passage' as const] : []), 'shell' as const, ...(wanted === 'whole' ? inOrderOfSight(eye, looking) : [])].find((name) => !has(name));
  return {
    step: (seen) => {
      wanted = seen.wanted;
      const isKept = ({ name }: { readonly name: string }): boolean => wanted !== 'nothing' && (name === 'shell' || (name === 'passage' ? seen.passes : wanted === 'whole'));
      if (!built.every(isKept)) built = built.filter(isKept);
      if (work && !isKept(work)) work = null;
      if (wanted === 'nothing') return;
      const name = work ? work.name : nextOf(seen);
      if (!name) return;
      work ??= { name, steps: interiorShapes(name) };
      const step = work.steps.next();
      if (!step.done) return;
      built = [...built, { name, floats: interiorFloats(step.value) }];
      work = null;
    },
    sections: () => built,
    state: () => {
      const rooms = built.filter(({ name }) => name !== 'passage').length;
      if (built.length === 0) return 'absent';
      return wanted === 'shell' ? 'shell' : rooms < ROOMS ? 'building' : 'whole';
    },
  };
}
