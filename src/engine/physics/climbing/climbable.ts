/** @central What climbing needs to know of a great being, and the giants and the space whales told in those words. `middle` is cheap and is all that is ever asked from afar; the bones and the hide are only worked out for a being that is near. Beings of one kind share one hide, laid bit by bit so that no step waits for it. Any new being that can be climbed is one more list of `Climbable`. */
import type { Giant } from '../../life/giant/pair.ts';
import { GIANT } from '../../life/giant/plan.ts';
import type { GiantAsset } from '../../life/giant/rig.ts';
import { type DualQuaternion, dualQuaternionFromTurn, rotateByQuaternion } from '../../math/dual-quaternion.ts';
import type { Patient } from '../../math/patience.ts';
import { joined, turnToBasis } from '../../math/quaternion.ts';
import type { Temper } from '../../math/throe.ts';
import { add, cross, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { whaleAt, whalePlace } from '../../world/space-whale.ts';
import type { WhaleHerd } from '../../world/whale-herd.ts';
import type { WhaleAsset } from '../../world/whale-rig.ts';
import { swumBones } from '../../world/whale-swim.ts';
import { type Bones, createHidePatiently, type Hide, type HideMaking } from './hide.ts';
import { type Nature, NATURES } from './plan.ts';

export interface HideShelf {
  readonly grow: () => Hide | null;
  readonly finish: () => Hide;
}

export interface Climbable {
  readonly name: string;
  readonly metres: number;
  readonly nature: Nature;
  readonly hide: HideShelf;
  readonly isAwake: () => boolean;
  readonly middle: (seconds: number) => Vec3;
  readonly bones: (seconds: number) => Bones;
  readonly stir: (temper: Temper, seconds: number) => void;
}

export function createHideShelf(making: () => HideMaking): HideShelf {
  let work: Patient<Hide> | null = null;
  let hide: Hide | null = null;
  const grow = (): Hide | null => {
    if (hide) return hide;
    work ??= createHidePatiently(making());
    const { done, value } = work.next();
    if (done) hide = value;
    return hide;
  };
  return {
    grow,
    finish: () => {
      let whole = grow();
      while (!whole) whole = grow();
      return whole;
    },
  };
}

const HANGS_LOOSE = /^strand/;

export function giantsToClimb(asset: GiantAsset, giants: readonly Giant[]): readonly Climbable[] {
  const [finest] = asset.levels;
  const { height: metres } = GIANT;
  const seats = asset.bones.map(({ at }) => scale(at, metres));
  const hide = createHideShelf(() => ({ vertices: asset.vertices, indices: asset.indices.subarray(finest!.first, finest!.first + finest!.count), metres, bones: asset.bones, mayHold: (bone) => !HANGS_LOOSE.test(asset.bones[bone]!.name) }));
  return giants.map((giant, index) => ({
    name: `giant ${index}`,
    metres,
    nature: NATURES.giant,
    hide,
    isAwake: giant.isAwake,
    middle: giant.middle,
    bones: () => {
      const { turns, places } = giant.placed()!;
      return turns.map((turn, bone) => dualQuaternionFromTurn(turn, sub(places[bone]!, rotateByQuaternion(turn, seats[bone]!))));
    },
    stir: giant.stir,
  }));
}

export function whalesToClimb({ bones, vertices, indices }: WhaleAsset, herd: Pick<WhaleHerd, 'whales' | 'stir'>): readonly Climbable[] {
  return herd.whales.map((whale, index) => {
    const metres = whale.lengthMetres;
    return {
      name: `whale ${index}`,
      metres,
      nature: NATURES.whale,
      hide: createHideShelf(() => ({ vertices, indices, metres, bones, mayHold: () => true })),
      isAwake: () => true,
      middle: (seconds) => whalePlace(whale, seconds),
      bones: (seconds) => {
        const { at, heading, back } = whaleAt(whale, seconds);
        const [side, course] = [cross(back, heading), turnToBasis(cross(back, heading), back, heading)];
        const placed = ([x, y, z]: Vec3): Vec3 => add(at, scale(add(add(scale(side, x), scale(back, y)), scale(heading, z)), metres));
        return swumBones(whale, bones, seconds).map((bone, joint): DualQuaternion => dualQuaternionFromTurn(joined(course, bone.turn), placed(sub(bone.at, rotateByQuaternion(bone.turn, bones[joint]!.at)))));
      },
      stir: (temper, seconds) => herd.stir(index, temper, seconds),
    };
  });
}
