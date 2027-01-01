/** @central The eye of any being, painted wherever a look meets its ball, so a head needs no mesh of its own for it. `at` is the place on the ball in radii of the eye, ahead and up, counted from the middle of the pupil. From the outside in there is the wet rim of the lids, the white, the dark edge of the iris, its fibres and the pupil; the lids close over it like an almond, and the upper one throws a shadow. Every ring fades by the width of a pixel. `eyeWgsl` writes an `Eye` as one function, which gives how much of the spot is eye, its colour and how wet it is. It needs `stillSeen`. A new eye is a new list and no new code. */
import type { Vec3 } from '../../math/vec3.ts';
import { f, vec3 } from '../../math/wgsl-values.ts';

export interface Eye {
  readonly like: string;
  readonly pupil: number;
  readonly iris: number;
  readonly lids: { readonly upper: number; readonly lower: number; readonly narrows: number; readonly soft: number };
  readonly shadow: number;
  readonly fibres: { readonly many: number; readonly by: number };
  readonly paints: { readonly pupil: Vec3; readonly inner: Vec3; readonly outer: Vec3; readonly edge: Vec3; readonly white: Vec3; readonly rim: Vec3 };
}

const TURNS = [1, 1.618, 2.414] as const;

export const EYE_WGSL = `
struct EyeSeen {
  share: f32,
  tone: vec3f,
  wet: f32,
}
`;

export const eyeWgsl = (name: string, { pupil, iris, lids, shadow, fibres, paints }: Eye): string => `
fn ${name}(at: vec2f, pixel: f32) -> EyeSeen {
  let far = length(at);
  let blur = max(pixel, 0.02);
  let closes = max(1.0 - ${f(lids.narrows)} * at.x * at.x, 0.0);
  let inside = min(${f(lids.upper)} * closes - at.y, at.y + ${f(lids.lower)} * closes);
  let share = smoothstep(-blur, blur, inside + ${f(lids.soft)}) * (1.0 - smoothstep(1.0 - blur, 1.0 + blur, far));
  let opened = smoothstep(0.0, ${f(lids.soft)} + blur, inside);
  let turn = atan2(at.y, at.x) * ${f(fibres.many)};
  let ring = clamp((far - ${f(pupil)}) / ${f(iris - pupil)}, 0.0, 1.0);
  let fibre = (${TURNS.map((by, index) => `sin(round(${f(fibres.many * by)}) * turn / ${f(fibres.many)} + ${f(index * 2)} + ${f(3 + index)} * ring)`).join(' + ')}) * ${f(fibres.by / TURNS.length)} * stillSeen(${f((2 * Math.PI * pupil) / fibres.many)}, pixel);
  let coloured = mix(${vec3(paints.inner)}, ${vec3(paints.outer)}, ring * ring) * (1.0 + fibre);
  let edged = mix(coloured, ${vec3(paints.edge)}, smoothstep(0.72, 1.0, ring));
  let ball = mix(edged, ${vec3(paints.white)}, smoothstep(${f(iris)} - blur, ${f(iris)} + blur, far));
  let seen = mix(${vec3(paints.pupil)}, ball, smoothstep(${f(pupil)} - blur, ${f(pupil)} + blur, far));
  let shaded = seen * (1.0 - ${f(shadow)} * smoothstep(-0.2, ${f(lids.upper)}, at.y));
  return EyeSeen(share, mix(${vec3(paints.rim)}, shaded, opened), opened);
}
`;
