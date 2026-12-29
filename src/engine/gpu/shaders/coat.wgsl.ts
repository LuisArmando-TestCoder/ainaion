/** @central The brea that still clings to whoever rises out of it, running off from the head down. `coatOver` answers how much of a spot of the resting body is still black while the share `coated` goes from 1 to 0. */
export const COAT_LOOK = { runsMetres: 0.55, edge: 0.03 } as const;

const f = (value: number): string => value.toFixed(3);

export const coatWgsl = (tallest: number): string => `
fn coatOver(rest: vec3f, coated: f32) -> f32 {
  let running = gradientNoise3(rest * vec3f(9.0, 2.2, 9.0), 131u) * ${f(COAT_LOOK.runsMetres)};
  let coatedTo = coated * ${f(tallest + 2 * COAT_LOOK.runsMetres)} - ${f(COAT_LOOK.runsMetres)};
  return smoothstep(-${f(COAT_LOOK.edge)}, ${f(COAT_LOOK.edge)}, coatedTo + running - rest.y);
}
`;
