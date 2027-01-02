/** @central Chooses which scattered things are worth drawing for the view at hand. Every instance is held against the sides of the picture: what may show goes into the near list, or into the far list when it looks small, and what may throw a shadow that the picture shows goes into the casting list. Each list keeps one stretch for every mesh, and never writes past its end; `showsWgsl` lets a thing say for itself when it has nothing to show, as a `fn shows(instance: Instance) -> bool` that reads only the frame; the near ones may be shorter, for things that are few close by. */
import { FRAME } from '../frame-layout.ts';
import { IN_PICTURE_WGSL } from './in-picture.wgsl.ts';
import { PASSING_SHADE } from './passing-shade-look.ts';
import { f } from './wgsl-values.ts';

export const SIGHT = { group: 64, shadeFalls: 1.8, lowestSun: 0.06, longestShade: 30 } as const;
const SIGHT_ROLES = ['near', 'far', 'cast'] as const;
export type SightRole = (typeof SIGHT_ROLES)[number];

export interface SightShape {
  readonly radii: readonly number[];
  readonly reaches: readonly number[];
  readonly each: number;
  readonly nearEach?: number;
  readonly vectors: number;
  readonly argsEach: number;
  readonly farFrom?: readonly number[];
  readonly goneFrom?: number;
  readonly casts: boolean;
  readonly followsLens?: boolean;
  readonly showsWgsl?: string;
}

export const rolesOf = ({ farFrom, casts }: Pick<SightShape, 'casts'> & { readonly farFrom?: readonly number[] | undefined }): readonly SightRole[] => SIGHT_ROLES.filter((role) => role === 'near' || (role === 'far' ? farFrom !== undefined : casts));

export function sightWgsl({ radii, reaches, each, nearEach = each, vectors, argsEach, farFrom, goneFrom, casts, followsLens, showsWgsl }: SightShape): string {
  const meshes = radii.length;
  const list = (values: readonly number[]): string => `array<f32, ${meshes}>(${values.map(f).join(', ')})`;
  const instance = Array.from({ length: vectors }, (_, index) => `  part${index}: vec4f,`).join('\n');
  return `
${FRAME.wgsl}
struct Instance {
${instance}
}

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<storage, read> scattered: array<Instance>;
@group(0) @binding(2) var<storage, read> scatteredArgs: array<u32>;
@group(0) @binding(3) var<storage, read_write> chosen: array<Instance>;
@group(0) @binding(4) var<storage, read_write> chosenArgs: array<atomic<u32>>;

const RADII = ${list(radii)};
const REACHES = ${list(reaches)};
${farFrom ? `const FAR_FROM = ${list(farFrom)};` : ''}
const EACH = ${each}u;
const NEAR_EACH = ${nearEach}u;

${IN_PICTURE_WGSL}
${showsWgsl ?? ''}
fn choose(role: u32, mesh: u32, instance: Instance) {
  let stretch = role * ${meshes}u + mesh;
  let count = stretch * ${argsEach}u + 1u;
  let index = atomicAdd(&chosenArgs[count], 1u);
  if (index >= select(EACH, NEAR_EACH, role == 0u)) {
    atomicSub(&chosenArgs[count], 1u);
    return;
  }
  chosen[select(NEAR_EACH * ${meshes}u + (stretch - ${meshes}u) * EACH, stretch * NEAR_EACH, role == 0u) + index] = instance;
}

${casts ? `fn shadeEnd(root: vec3f, radius: f32) -> vec3f {
  let climb = max(dot(normalize(root), frame.sun.xyz), ${f(SIGHT.lowestSun)});
  return root - frame.sun.xyz * min(radius * ${f(SIGHT.shadeFalls)} / climb, ${f(SIGHT.longestShade)});
}
` : ''}
@compute @workgroup_size(${SIGHT.group})
fn sight(@builtin(global_invocation_id) thread: vec3u) {
  let mesh = thread.y;
  if (thread.x >= min(EACH, scatteredArgs[mesh * ${argsEach}u + 1u])) {
    return;
  }
  let instance = scattered[mesh * EACH + thread.x];
  let root = instance.part0.xyz;
  let radius = RADII[mesh];
  if (${followsLens ? 'min(distance(root, frame.centre.xyz), distance(root, frame.camera.xyz))' : 'distance(root, frame.centre.xyz)'} > REACHES[mesh]) {
    return;
  }
${goneFrom === undefined ? '' : `  if (distance(root, frame.camera.xyz) > ${f(goneFrom)} + radius) {
    return;
  }
`}  if (inPicture(root, radius)${showsWgsl === undefined ? '' : ' && shows(instance)'}) {
    let isFar = ${farFrom ? 'distance(root, frame.camera.xyz) > FAR_FROM[mesh]' : 'false'};
    choose(select(0u, 1u, isFar), mesh, instance);
  }
${casts ? `  if (frame.meadowShade.w > 0.0 && distance(root, frame.meadowShade.xyz) < ${f(PASSING_SHADE.meadow.reach * Math.SQRT2)} + radius && passesPicture(root, shadeEnd(root, radius), radius)) {
    choose(${rolesOf({ farFrom, casts }).indexOf('cast')}u, mesh, instance);
  }` : ''}
}
`;
}
