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
import { createHidePatiently, type HideMaking, type SkinHide } from './hide.ts';
import type { Bones, Hide, Touched } from './hold.ts';
import { type Nature, NATURES } from './plan.ts';

export interface HideShelf {
  readonly grow: () => SkinHide | null;
  readonly finish: () => SkinHide;
}

export interface Perch {
  readonly hide: Hide;
  readonly bones: Bones;
  readonly root: Touched;
}

export interface Climbable {
  readonly name: string;
  readonly metres: number;
  readonly nature: Nature;
  readonly hide: { readonly grow: () => Hide | null };
  readonly perch: (seconds: number) => Perch | null;
  readonly isAwake: () => boolean;
  readonly middle: (seconds: number) => Vec3;
  readonly bones: (seconds: number) => Bones;
  readonly stir: (temper: Temper, seconds: number) => void;
}

export function createHideShelf(making: () => HideMaking): HideShelf {
  let work: Patient<SkinHide> | null = null;
  let hide: SkinHide | null = null;
  const grow = (): SkinHide | null => {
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

const perchOn = (shelf: HideShelf, metres: number, { perch }: Nature, bones: (seconds: number) => Bones) => (seconds: number): Perch | null => {
  const hide = shelf.finish();
  const now = bones(seconds);
  const contact = hide.topOver(perch.across * metres, perch.along * metres);
  return contact && { hide, bones: now, root: contact.nowOn(now) };
};

const HANGS_LOOSE = /^strand/;

export function giantsToClimb(asset: GiantAsset, giants: readonly Giant[]): readonly Climbable[] {
  const [finest] = asset.levels;
  const { height: metres } = GIANT;
  const seats = asset.bones.map(({ at }) => scale(at, metres));
  const hide = createHideShelf(() => ({ vertices: asset.vertices, indices: asset.indices.subarray(finest!.first, finest!.first + finest!.count), metres, bones: asset.bones, mayHold: (bone) => !HANGS_LOOSE.test(asset.bones[bone]!.name) }));
  return giants.map((giant, index) => {
    const bones = (): Bones => {
      const { turns, places } = giant.placed()!;
      return turns.map((turn, bone) => dualQuaternionFromTurn(turn, sub(places[bone]!, rotateByQuaternion(turn, seats[bone]!))));
    };
    return {
      name: `giant ${index}`,
      metres,
      nature: NATURES.giant,
      hide,
      isAwake: giant.isAwake,
      middle: giant.middle,
      bones,
      perch: perchOn(hide, metres, NATURES.giant, bones),
      stir: giant.stir,
    };
  });
}

export function whalesToClimb({ bones, vertices, indices }: WhaleAsset, herd: Pick<WhaleHerd, 'whales' | 'stir'>): readonly Climbable[] {
  return herd.whales.map((whale, index) => {
    const metres = whale.lengthMetres;
    const hide = createHideShelf(() => ({ vertices, indices, metres, bones, mayHold: () => true }));
    const bonesAt = (seconds: number): Bones => {
      const { at, heading, back } = whaleAt(whale, seconds);
      const [side, course] = [cross(back, heading), turnToBasis(cross(back, heading), back, heading)];
      const placed = ([x, y, z]: Vec3): Vec3 => add(at, scale(add(add(scale(side, x), scale(back, y)), scale(heading, z)), metres));
      return swumBones(whale, bones, seconds).map((bone, joint): DualQuaternion => dualQuaternionFromTurn(joined(course, bone.turn), placed(sub(bone.at, rotateByQuaternion(bone.turn, bones[joint]!.at)))));
    };
    return {
      name: `whale ${index}`,
      metres,
      nature: NATURES.whale,
      hide,
      isAwake: () => true,
      middle: (seconds) => whalePlace(whale, seconds),
      bones: bonesAt,
      perch: perchOn(hide, metres, NATURES.whale, bonesAt),
      stir: (temper, seconds) => herd.stir(index, temper, seconds),
    };
  });
}
