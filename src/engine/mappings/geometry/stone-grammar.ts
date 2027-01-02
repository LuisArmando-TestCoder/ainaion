/** @central How stone breaks, as layers on any body of stone. A limb is counted along and round itself; stone has no such frame, so its layers ask for the place in the body (`at`) and for its `course`, which bed of the stone the place lies in. `swells` are what wind and water round off. `breaks` are the faces a blow or frost leaves: each falls its own way, and two of them meet in a crest. `blocks` are what the joints part, each standing out by its own, with a narrow cut between. `beds` are the layers the stone was laid down in, hard ones standing over soft ones with a seam between, so a ledge runs round the whole body. `pits` are bowls that heat or water has eaten, each of its own width, `often` as likely as not. A layer stands out on both sides of nought and heeds those above it as a layer on a limb does. `longer` stretches it upright. `courseAt` bends and tilts the beds; paint that asks for the same course lies on the very ledges the shape has. `keptByCourses` leaves flat what corners that far apart could not carry. */
import { gradientNoise3, hash3 } from '../../math/noise.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { type Relief, type SeenBetween, type Shaped, stackedRelief, type StandingLayer } from './form-grammar.ts';

export interface StoneSwells extends StandingLayer {
  readonly made: 'swells';
  readonly metres: number;
  readonly longer: number;
}

export interface StoneBreaks extends StandingLayer {
  readonly made: 'breaks';
  readonly metres: number;
  readonly longer: number;
}

export interface StoneBlocks extends StandingLayer {
  readonly made: 'blocks';
  readonly metres: number;
  readonly longer: number;
  readonly cut: number;
}

export interface StoneBeds extends StandingLayer {
  readonly made: 'beds';
  readonly perCourse: number;
  readonly soft: number;
  readonly seam: number;
}

export interface StonePits extends StandingLayer {
  readonly made: 'pits';
  readonly metres: number;
  readonly longer: number;
  readonly often: number;
}

export type StoneLayer = StoneSwells | StoneBreaks | StoneBlocks | StoneBeds | StonePits;

export interface Bedding {
  readonly metres: number;
  readonly dips: readonly [number, number];
  readonly bends: number;
  readonly bendMetres: number;
}

export interface StoneForm {
  readonly courses: Bedding;
  readonly sunk: number;
  readonly treads: number;
  readonly layers: readonly StoneLayer[];
}

export interface StoneSpot {
  readonly at: Vec3;
  readonly course: number;
  readonly own: number;
}

const SALT = { swells: 1601, breaks: 1611, blocks: 1621, beds: 1631, bends: 1641, pits: 1651 } as const;
const NOISE_REACHES = 0.62;
const FACE = { strays: 0.5, tilts: 0.9, bows: 0.35, steps: 0.35, mean: 0.02, reaches: 0.42 } as const;
const JOINT = { strays: 0.6, wide: 0.16, square: 0.72 } as const;
const PIT = { strays: 0.7, wide: [0.32, 0.62], rim: 0.18 } as const;
const TENTH = 1 / 1023;
const TO_SHARE = 1 / 0x100000000;

const held = (value: number): number => Math.max(-1, Math.min(1, value));
const mixed = (hash: number): number => Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d) >>> 0;

export const courseAt = ({ metres, dips, bends, bendMetres }: Bedding, [x, y, z]: Vec3, own: number): number =>
  (y + x * dips[0] + z * dips[1] + bends * gradientNoise3(x / bendMetres, y / bendMetres + own * 31.7, z / bendMetres, SALT.bends)) / metres + 64;

const swellsAt = ({ metres, longer }: StoneSwells, { at, own }: StoneSpot): number =>
  held(gradientNoise3(at[0] / metres + own * 37.1, at[1] / (metres * longer), at[2] / metres + own * 11.3, SALT.swells) / NOISE_REACHES);

function breaksAt({ metres, longer }: StoneBreaks, { at, own }: StoneSpot): number {
  const [x, y, z] = [at[0] / metres + own * 53.3, at[1] / (metres * longer), at[2] / metres + own * 17.9];
  const [cx, cy, cz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  let highest = -Infinity;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const place = hash3(cx + i, cy + j, cz + k, SALT.breaks);
    const dx = x - cx - i - 0.5 - ((place & 1023) * TENTH - 0.5) * FACE.strays;
    const dy = y - cy - j - 0.5 - (((place >>> 10) & 1023) * TENTH - 0.5) * FACE.strays;
    const dz = z - cz - k - 0.5 - (((place >>> 20) & 1023) * TENTH - 0.5) * FACE.strays;
    const far = dx * dx + dy * dy + dz * dz;
    const bow = -far * FACE.bows * 2;
    if (bow + FACE.tilts + FACE.steps < highest) continue;
    const way = mixed(place);
    const tilt = (((way & 1023) * TENTH - 0.5) * dx + (((way >>> 10) & 1023) * TENTH - 0.5) * dy + (((way >>> 20) & 1023) * TENTH - 0.5) * dz) * FACE.tilts;
    highest = Math.max(highest, bow + tilt + ((way >>> 7) & 255) * (FACE.steps / 255));
  }
  return held((highest - FACE.mean) / FACE.reaches);
}

function blocksAt({ metres, longer, cut }: StoneBlocks, { at, own }: StoneSpot): number {
  const [x, y, z] = [at[0] / metres + own * 41.9, at[1] / (metres * longer), at[2] / metres + own * 23.3];
  const [cx, cy, cz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  let [nearest, second, stands, beside] = [Infinity, Infinity, 0, 0];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const place = hash3(cx + i, cy + j, cz + k, SALT.blocks);
    const dx = Math.abs(x - cx - i - 0.5 - ((place & 1023) * TENTH - 0.5) * JOINT.strays);
    const dy = Math.abs(y - cy - j - 0.5 - (((place >>> 10) & 1023) * TENTH - 0.5) * JOINT.strays);
    const dz = Math.abs(z - cz - k - 0.5 - (((place >>> 20) & 1023) * TENTH - 0.5) * JOINT.strays);
    const far = Math.max(dx, dy, dz) * JOINT.square + Math.sqrt(dx * dx + dy * dy + dz * dz) * (1 - JOINT.square);
    if (far >= second) continue;
    const out = mixed(place) * TO_SHARE * 2 - 1;
    if (far < nearest) [second, beside, nearest, stands] = [nearest, stands, far, out];
    else [second, beside] = [far, out];
  }
  const whole = smoothstep(0, JOINT.wide, second - nearest);
  return held((stands * (1 + whole) + beside * (1 - whole)) / 2 - cut * (1 - whole));
}

function pitsAt({ metres, longer, often }: StonePits, { at, own }: StoneSpot): number {
  const [x, y, z] = [at[0] / metres + own * 29.7, at[1] / (metres * longer), at[2] / metres + own * 47.1];
  const [cx, cy, cz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  let deepest = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const place = hash3(cx + i, cy + j, cz + k, SALT.pits);
    const own = mixed(place);
    if ((own & 1023) * TENTH > often) continue;
    const dx = x - cx - i - 0.5 - ((place & 1023) * TENTH - 0.5) * PIT.strays;
    const dy = y - cy - j - 0.5 - (((place >>> 10) & 1023) * TENTH - 0.5) * PIT.strays;
    const dz = z - cz - k - 0.5 - (((place >>> 20) & 1023) * TENTH - 0.5) * PIT.strays;
    const wide = PIT.wide[0] + (PIT.wide[1] - PIT.wide[0]) * ((own >>> 10) & 1023) * TENTH;
    deepest = Math.max(deepest, (1 - Math.sqrt(dx * dx + dy * dy + dz * dz) / wide) * (wide / PIT.wide[1]));
  }
  return PIT.rim - (1 + PIT.rim) * smoothstep(0, 0.75, deepest);
}

function bedsAt({ perCourse, soft, seam }: StoneBeds, { course, own }: StoneSpot): number {
  const place = course * perCourse;
  const bed = Math.floor(place);
  const into = place - bed;
  const standsOf = (index: number): number => hash3(index, perCourse, Math.floor(own * 997), SALT.beds) * TO_SHARE * 2 - 1;
  const below = standsOf(bed - 1);
  const stands = below + (standsOf(bed) - below) * smoothstep(0, soft, into);
  return held(stands - seam * smoothstep(soft, 0, Math.abs(into - soft / 2)));
}

function shapeAt(layer: StoneLayer, spot: StoneSpot): number {
  switch (layer.made) {
    case 'swells': return swellsAt(layer, spot);
    case 'breaks': return breaksAt(layer, spot);
    case 'blocks': return blocksAt(layer, spot);
    case 'beds': return bedsAt(layer, spot);
    case 'pits': return pitsAt(layer, spot);
  }
}

const ON_STONE: Shaped<StoneLayer, StoneSpot> = { shapeAt, heightAt: ({ stands }) => stands };

export const stoneRelief = ({ layers }: Pick<StoneForm, 'layers'>, seen: SeenBetween): ((spot: StoneSpot, into: Relief) => Relief) => stackedRelief(layers, seen, ON_STONE);

const CARRIES = 2;
const wideOf = (layer: StoneLayer, { metres }: Bedding): number => (layer.made === 'beds' ? metres / layer.perCourse : layer.metres);

export const keptByCourses = ({ layers, ...form }: StoneForm, apart: number): StoneForm => ({ ...form, layers: layers.map((layer) => (wideOf(layer, form.courses) < CARRIES * apart ? { ...layer, stands: 0 } : layer)) });

export const scaledForm = ({ courses, layers, ...form }: StoneForm, by: number): StoneForm => ({
  ...form,
  courses: { ...courses, metres: courses.metres * by, bends: courses.bends * by, bendMetres: courses.bendMetres * by },
  sunk: form.sunk * by,
  layers: layers.map((layer): StoneLayer => ({ ...layer, stands: layer.stands * by, ...('metres' in layer && { metres: layer.metres * by }) }) as StoneLayer),
});
