/** @central Where the ground of the first planet shows its coloured beds: on its ranges, and on the great mountain, where they lie level. */
import type { Stripes } from './planet-recipe.ts';

export const SIERRA_AND_MOUNT: Stripes = {
  share: 'sierraOn',
  slants: 'sierraSlants',
  wgsl: `
fn sierraOn(direction: vec3f) -> f32 {
  if (mountNear(direction)) {
    return max(bareAt(direction), mountBareAt(direction));
  }
  if (!sierraNear(direction)) {
    return 0.0;
  }
  return bareAt(direction);
}

fn sierraSlants(direction: vec3f) -> f32 {
  return select(1.0, 0.0, mountNear(direction));
}
`,
};
