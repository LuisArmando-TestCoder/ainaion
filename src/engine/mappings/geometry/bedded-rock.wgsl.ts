/** @central The layered shape of rock that was laid down in beds and then hollowed, as one WGSL formula that a mesh is pushed by and a pixel takes its slope from, so the painted and the real relief are one. From coarse to fine: the `mass` swells, the thick `beds` bend with it and stand out as ledges, thin `courses` step within them and upright `blocks` part them, and water has worn round `lumps` into it all. All but the mass and the lumps belong to what stands `steep`; what is level stays flat to walk on, and `wall` tells which is which. Heights are metres, `recess` draws the whole into the plain body, and every layer melts away before it grows smaller than a pixel or than the corners of a mesh stand apart, whichever is asked for as `pixel`; a step softens to the width of one. Whoever wears it brings its own `BeddedRock` and a baked block of grit with its sampler. */
import { f } from '../../math/wgsl-values.ts';

interface Swelling {
  readonly metres: number;
  readonly wall: number;
  readonly floor: number;
}

export interface BeddedRock {
  readonly level: readonly [from: number, to: number];
  readonly mass: Swelling;
  readonly beds: { readonly tall: number; readonly long: number; readonly bends: number; readonly ledges: number; readonly crisp: number };
  readonly courses: { readonly tall: number; readonly long: number; readonly stands: number; readonly crisp: number };
  readonly blocks: { readonly across: number; readonly tall: number; readonly stands: number; readonly crisp: number };
  readonly lumps: Swelling;
  readonly recess: number;
}

export const beddedRockWgsl = (B: BeddedRock, { grit, sampler }: { readonly grit: string; readonly sampler: string }): string => `
const ASLANT = mat3x3f(vec3f(0.8, 0.36, -0.48), vec3f(-0.6, 0.48, -0.64), vec3f(0.0, 0.8, 0.6));

fn gritAt(p: vec3f, often: vec3f, pixel: f32) -> vec4f {
  let texels = pixel * 64.0 * max(often.x, max(often.y, often.z));
  let shown = 1.0 - smoothstep(12.0, 40.0, texels);
  if (shown <= 0.0) {
    return vec4f(0.0);
  }
  let found = textureSampleLevel(${grit}, ${sampler}, p * often, log2(max(texels, 1e-3))) * shown;
  return vec4f(found.xyz * often, found.w);
}

fn gritAslant(p: vec3f, often: f32, pixel: f32) -> vec4f {
  let found = gritAt(ASLANT * p, vec3f(often), pixel);
  return vec4f(found.xyz * ASLANT, found.w);
}

struct Relief {
  leans: vec3f,
  high: f32,
  mass: vec4f,
  bed: f32,
  course: f32,
  lump: f32,
  wall: f32,
}

fn stepped(found: vec4f, crisp: f32, pixel: f32) -> vec4f {
  let soft = crisp * crisp + dot(found.xyz, found.xyz) * pixel * pixel;
  let round = 1.0 / sqrt(found.w * found.w + soft);
  return vec4f(found.xyz * (round * round * round * soft), found.w * round);
}

fn broadRelief(p: vec3f, smoothed: vec3f, pixel: f32) -> Relief {
  let wall = 1.0 - smoothstep(${B.level.map(f).join(', ')}, smoothed.y);
  let mass = gritAslant(p, ${f(1 / B.mass.metres)}, pixel);
  let lump = gritAslant(p.zxy, ${f(1 / B.lumps.metres)}, pixel);
  let massy = mix(${f(B.mass.floor)}, ${f(B.mass.wall)}, wall);
  let lumpy = mix(${f(B.lumps.floor)}, ${f(B.lumps.wall)}, wall);
  let broad = massy * mass + lumpy * vec4f(lump.yzx, lump.w);
  if (wall <= 0.0) {
    return Relief(broad.xyz, broad.w, mass, 0.0, 0.0, lump.w, 0.0);
  }
  let bent = p + vec3f(0.0, mass.w * ${f(B.beds.bends)}, 0.0);
  let bed = stepped(gritAt(bent, vec3f(${f(1 / B.beds.long)}, ${f(1 / B.beds.tall)}, ${f(1 / B.beds.long)}), pixel), ${f(B.beds.crisp)}, pixel);
  let course = stepped(gritAt(bent.zyx, vec3f(${f(1 / B.courses.long)}, ${f(1 / B.courses.tall)}, ${f(1 / B.courses.long)}), pixel).zyxw, ${f(B.courses.crisp)}, pixel);
  let block = stepped(gritAt(bent.xzy, vec3f(${f(1 / B.blocks.across)}, ${f(1 / B.blocks.across)}, ${f(1 / B.blocks.tall)}), pixel).xzyw, ${f(B.blocks.crisp)}, pixel);
  let courses = ${f(B.courses.stands)} * (1.0 + mass.w);
  let blocks = ${f(B.blocks.stands)} * (1.0 + 0.6 * course.w);
  let laid = ${f(B.beds.ledges)} * bed + courses * course + blocks * block + vec4f(0.0, 0.0, 0.0, -${f(B.recess)});
  return Relief(broad.xyz + wall * (laid.xyz + mass.xyz * laid.y * ${f(B.beds.bends)}), broad.w + wall * laid.w, mass, bed.w, course.w, lump.w, wall);
}
`;
