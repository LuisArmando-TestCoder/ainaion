/** @central Reads the swinging leg out of the model's own walk and run clips: for a place in the swing and an effort between walking and running, how far along the step the foot is (0 leaving the ground, 1 landing) and how high it is lifted, in leg lengths. */
import { GAIT_CLIP_SWINGS } from './gait-clips.ts';

type Clip = keyof typeof GAIT_CLIP_SWINGS;
type Path = 'forward' | 'lift';

export interface ClipSwingPoint {
  readonly along: number;
  readonly lift: number;
}

function sampled(clip: Clip, path: Path, swing: number): number {
  const samples: readonly number[] = GAIT_CLIP_SWINGS[clip][path];
  const at = Math.min(1, Math.max(0, swing)) * (samples.length - 1);
  const before = Math.min(Math.floor(at), samples.length - 2);
  return samples[before]! + (samples[before + 1]! - samples[before]!) * (at - before);
}

export function clipSwingAt(swing: number, running: number): ClipSwingPoint {
  const run = Math.min(1, Math.max(0, running));
  const between = (path: Path): number => sampled('walk', path, swing) * (1 - run) + sampled('run', path, swing) * run;
  return { along: between('forward'), lift: between('lift') };
}
