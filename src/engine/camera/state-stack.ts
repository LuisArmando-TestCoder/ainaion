import { CAMERA_PROFILES, mixProfiles, type CameraProfile, type CameraState } from './profiles.ts';

export interface CameraStack {
  readonly push: (state: CameraState) => void;
  readonly pop: (state: CameraState) => void;
  readonly sync: (state: CameraState, active: boolean) => void;
  readonly top: () => CameraState;
  readonly states: () => readonly CameraState[];
  readonly update: (seconds: number) => CameraProfile;
  readonly profile: () => CameraProfile;
  readonly settle: () => CameraProfile;
}

export function createCameraStack(base: CameraState): CameraStack {
  const stack: CameraState[] = [base];
  let blended = CAMERA_PROFILES[base];
  const top = (): CameraState => stack[stack.length - 1]!;
  const push = (state: CameraState): void => {
    if (!stack.includes(state)) stack.push(state);
  };
  const pop = (state: CameraState): void => {
    const index = stack.lastIndexOf(state);
    if (index > 0) stack.splice(index, 1);
  };
  return {
    push,
    pop,
    sync: (state, active) => (active ? push(state) : pop(state)),
    top,
    states: () => [...stack],
    update: (seconds) => {
      const target = CAMERA_PROFILES[top()];
      blended = mixProfiles(blended, target, 1 - Math.exp(-target.blendRate * seconds));
      return blended;
    },
    profile: () => blended,
    settle: () => {
      blended = CAMERA_PROFILES[top()];
      return blended;
    },
  };
}
