/** @central The grammar of shapes: a thing is a plain body and a list of layers that stand out of it, from coarse to fine, each of them a formula. A layer says how far apart its bumps are (`metres`), how high they stand (`stands`, in metres, but never more than `ofGirth` of the limb that wears them), and whom it heeds: the same number a layer of a texture hears, how high the spot stands on a layer above, so wood ropes gather on the crest of a flute and a knot sits in a swelling. Nothing here knows a tree, a lens or a card: a place on a limb goes in and metres come out, so a mesh, a foot and a climbing hand can all ask the same shape. What the place says to a layer (`hears`, in the words of engine/mappings/places) bends how high it stands: `formIn` gives the form as it has become there, and where nobody has said anything it is the form as written. `keptByCorners` leaves flat what corners that far `apart` could not carry, or a fine layer would stand as teeth on a mesh with a limit. `reliefOf` answers for two widths of a pixel at once, for the eye that sees a level first and for the eye that leaves it. `stackedRelief` is that stack for any kind of body: a limb is one, a stone (stone-grammar.ts) another. */
import { gradientNoise3, hash3 } from '../../math/noise.ts';
import { heardFrom, type Hears, type Place } from '../places/index.ts';
import type { Heed } from '../textures/heeds.ts';
import { cornersPerBow, FEWEST } from './corners-for.ts';
import { stillStands } from './stands-out.ts';

export type ParentHeed = Heed & { readonly of: number };

export interface LimbPlace {
  readonly angle: number;
  readonly along: number;
  readonly girth: number;
  readonly stout: number;
  readonly own: number;
}

export interface StandingLayer {
  readonly name: string;
  readonly like: string;
  readonly stands: number;
  readonly heeds?: readonly ParentHeed[];
  readonly hears?: Hears;
}

interface Standing extends StandingLayer {
  readonly ofGirth: number;
}

export interface FoldLayer extends Standing {
  readonly made: 'folds';
  readonly folds: number;
  readonly winds: number;
  readonly wavers: number;
}

export interface SwellLayer extends Standing {
  readonly made: 'swells';
  readonly metres: number;
  readonly longer: number;
}

export interface RopeLayer extends Standing {
  readonly made: 'ropes';
  readonly metres: number;
  readonly longer: number;
}

export interface KnotLayer extends Standing {
  readonly made: 'knots';
  readonly metres: number;
  readonly often: number;
  readonly wide: readonly [least: number, most: number];
  readonly hollow: number;
  readonly longer: number;
}

export interface FlareLayer extends Standing {
  readonly made: 'flare';
  readonly falls: number;
  readonly lobes: number;
  readonly parts: number;
}

export type FormLayer = FoldLayer | SwellLayer | RopeLayer | KnotLayer | FlareLayer;
export type LayeredForm = readonly FormLayer[];

export interface SeenBetween {
  readonly first: number;
  readonly last: number;
}

export interface Relief {
  whole: number;
  lasting: number;
}

const FULL_TURN = 2 * Math.PI;
const TO_SHARE = 1 / 0x100000000;
const SALT = { swells: 1201, ropes: 1301, waver: 1401, knots: 1501 } as const;
const NOISE_REACHES = 0.62;
const ROPES_LEVEL = 0.42;
const ROPES_ROUND = 0.12;
const KNOT_KEEPS = 0.35;

const held = (value: number): number => Math.max(-1, Math.min(1, value));

const noiseRound = ({ angle, along, girth, own }: LimbPlace, metres: number, longer: number, salt: number): number =>
  gradientNoise3((Math.cos(angle) * girth) / metres + own * 37.1, (Math.sin(angle) * girth) / metres + own * 11.3, along / (metres * longer), salt) / NOISE_REACHES;

const foldsAt = ({ folds, winds, wavers }: FoldLayer, place: LimbPlace): number =>
  Math.sin(folds * (place.angle + place.along * winds + place.own * FULL_TURN) + wavers * gradientNoise3(place.along * 0.9, place.own * 53, folds, SALT.waver) * FULL_TURN);

const knotColumns = (stout: number, metres: number): number => Math.max(2, Math.round((FULL_TURN * stout) / metres));

function knotsAt({ metres, often, wide, hollow, longer }: KnotLayer, { angle, along, girth, stout, own }: LimbPlace): number {
  const columns = knotColumns(stout, metres);
  const round = ((angle / FULL_TURN) % 1 + 1) % 1 * columns;
  const up = along / metres;
  const [column, row, seed] = [Math.floor(round), Math.floor(up), Math.floor(own * 9973) + SALT.knots];
  let sum = 0;
  for (let over = row - 1; over <= row + 1; over++) for (let beside = column - 1; beside <= column + 1; beside++) {
    const cell = ((beside % columns) + columns) % columns;
    const dice = hash3(cell, over, 0, seed);
    if (dice * TO_SHARE >= often) continue;
    const place = hash3(cell, over, 1, seed);
    const reach = Math.min(wide[0] + (wide[1] - wide[0]) * ((place >>> 16) / 0xffff), stout * 0.9);
    const aside = ((round - beside - 0.5 - (((place & 0xff) / 0xff - 0.5) * (1 - KNOT_KEEPS))) / columns) * FULL_TURN * girth;
    const ahead = (up - over - 0.5 - ((((place >>> 8) & 0xff) / 0xff - 0.5) * (1 - KNOT_KEEPS))) * metres;
    const far = (aside * aside + (ahead * ahead) / (longer * longer)) / (reach * reach);
    if (far > 4) continue;
    sum += Math.exp(-far * 2) - hollow * Math.exp(-far * 11);
  }
  return Math.min(1, sum);
}

const KNOT_ENDS = 1.25;

function toNextKnot({ metres, often, wide, longer }: KnotLayer, { along, stout, own }: Pick<LimbPlace, 'along' | 'stout' | 'own'>): number {
  const columns = knotColumns(stout, metres);
  const [row, seed] = [Math.floor(along / metres), Math.floor(own * 9973) + SALT.knots];
  let nearest = metres;
  for (let over = row - 1; over <= row + 2; over++) for (let cell = 0; cell < columns; cell++) {
    if (hash3(cell, over, 0, seed) * TO_SHARE >= often) continue;
    const place = hash3(cell, over, 1, seed);
    const heart = (over + 0.5 + (((place >>> 8) & 0xff) / 0xff - 0.5) * (1 - KNOT_KEEPS)) * metres;
    const reach = (wide[0] + (wide[1] - wide[0]) * ((place >>> 16) / 0xffff)) * longer * KNOT_ENDS;
    if (heart + reach > along) nearest = Math.min(nearest, Math.max(0, heart - reach - along));
  }
  return nearest;
}

function flareAt({ falls, lobes, parts }: FlareLayer, { angle, along, stout, own }: LimbPlace): number {
  const sinks = Math.exp(-Math.max(0, along) / (falls * stout));
  const round = 0.64 * Math.sin(angle * lobes + own * FULL_TURN) + 0.36 * Math.sin(angle * (lobes - 2) + own * 20);
  return (sinks * (1 + parts * round)) / (1 + parts);
}

function shapeAt(layer: FormLayer, place: LimbPlace): number {
  switch (layer.made) {
    case 'folds': return foldsAt(layer, place);
    case 'swells': return held(noiseRound(place, layer.metres, layer.longer, SALT.swells));
    case 'ropes': return held((ROPES_LEVEL - Math.hypot(noiseRound(place, layer.metres, layer.longer, SALT.ropes), ROPES_ROUND)) / ROPES_LEVEL);
    case 'knots': return knotsAt(layer, place);
    case 'flare': return flareAt(layer, place);
  }
}

export const heightOn = ({ stands, ofGirth }: Standing, girth: number): number => Math.min(stands, ofGirth * girth);

function strengthOf(heeds: readonly ParentHeed[], above: readonly number[]): number {
  return Math.max(0, heeds.reduce((sum, { of, by }) => sum + by * above[above.length - of]!, 1));
}

export function checkedForm<Form extends readonly StandingLayer[]>(form: Form): Form {
  form.forEach(({ name, heeds = [] }, index) => heeds.forEach(({ of }) => {
    if (of < 1 || of > index) throw new Error(`${name} has ${index} layers above it and cannot heed number ${of}`);
  }));
  return form;
}

export function mostRelief(form: LayeredForm, { along, girth, stout }: Pick<LimbPlace, 'along' | 'girth' | 'stout'>): number {
  return form.reduce((sum, layer) => {
    const strongest = (layer.heeds ?? []).reduce((share, { by }) => share + Math.abs(by), 1);
    const sinks = layer.made === 'flare' ? Math.exp(-Math.max(0, along) / (layer.falls * stout)) : 1;
    return sum + heightOn(layer, girth) * strongest * sinks;
  }, 0);
}

const MOST_OFTEN = 0.9;

function layerIn(layer: FormLayer, place: Place): FormLayer {
  const share = heardFrom(layer.hears, place);
  const bent = { stands: layer.stands * share, ofGirth: layer.ofGirth * share };
  return layer.made === 'knots' ? { ...layer, ...bent, often: Math.min(MOST_OFTEN, layer.often * share) } : { ...layer, ...bent };
}

export const formIn = (form: LayeredForm, place: Place): LayeredForm => form.map((layer) => layerIn(layer, place));

export interface Shaped<Layer, Spot> {
  readonly shapeAt: (layer: Layer, spot: Spot) => number;
  readonly heightAt: (layer: Layer, spot: Spot) => number;
}

export function stackedRelief<Layer extends StandingLayer, Spot>(form: readonly Layer[], seen: SeenBetween, { shapeAt, heightAt }: Shaped<Layer, Spot>): (spot: Spot, into: Relief) => Relief {
  const [wholeAbove, lastingAbove]: [number[], number[]] = [[], []];
  return (spot, into) => {
    const { first, last } = seen;
    wholeAbove.length = lastingAbove.length = 0;
    into.whole = into.lasting = 0;
    for (const layer of form) {
      const { heeds = [] } = layer;
      const height = heightAt(layer, spot);
      const [stays, lasts] = [stillStands(height, first), stillStands(height, last)];
      const shape = stays > 0 ? shapeAt(layer, spot) : 0;
      into.whole += shape * stays * height * strengthOf(heeds, wholeAbove);
      into.lasting += shape * lasts * height * strengthOf(heeds, lastingAbove);
      wholeAbove.push(shape * stays);
      lastingAbove.push(shape * lasts);
    }
    return into;
  };
}

const ON_A_LIMB: Shaped<FormLayer, LimbPlace> = { shapeAt, heightAt: (layer, { girth }) => heightOn(layer, girth) };

export const reliefOf = (form: LayeredForm, seen: SeenBetween): ((place: LimbPlace, into: Relief) => Relief) => stackedRelief(form, seen, ON_A_LIMB);

export const isFormed = (form: LayeredForm, girth: number, metresPerPixel: number): boolean => form.some((layer) => stillStands(heightOn(layer, girth), metresPerPixel) > 0);

export interface Spacing {
  readonly around: number;
  readonly along: number;
}

const KNOT_SPANS = 1.5;
const knotSpan = ({ wide: [least, most] }: KnotLayer): number => (least + most) * KNOT_SPANS;

const wavesOf = (layer: FormLayer, girth: number): Spacing => {
  switch (layer.made) {
    case 'folds': return { around: (FULL_TURN * girth) / layer.folds, along: layer.winds === 0 ? Infinity : FULL_TURN / Math.abs(layer.winds * layer.folds) };
    case 'flare': return { around: (FULL_TURN * girth) / layer.lobes, along: layer.falls * girth * 2 };
    case 'knots': return { around: knotSpan(layer), along: knotSpan(layer) * layer.longer };
    case 'ropes': return { around: layer.metres, along: layer.metres * layer.longer };
    default: return { around: layer.metres * 1.6, along: layer.metres * 1.6 * layer.longer };
  }
};

const CARRIES = 2;

export const keptByCorners = (form: LayeredForm, girth: number, apart: Spacing): LayeredForm => form.map((layer) => {
  const waves = wavesOf(layer, girth);
  return waves.around < CARRIES * apart.around || waves.along < CARRIES * apart.along ? { ...layer, stands: 0, ofGirth: 0 } : layer;
});

const FLARE_ENDS = 3;
const isPast = (layer: FormLayer, { along, stout }: Pick<LimbPlace, 'along' | 'stout'>): boolean => layer.made === 'flare' && along > FLARE_ENDS * layer.falls * stout;

export function spacingFor(form: LayeredForm, place: Omit<LimbPlace, 'angle'>, metresPerPixel: number): Spacing {
  const { girth } = place;
  return form.reduce<Spacing>((least, layer) => {
    if (isPast(layer, place)) return least;
    const height = heightOn(layer, girth);
    if (stillStands(height, metresPerPixel) <= 0) return least;
    const [waves, each] = [wavesOf(layer, girth), cornersPerBow(height, metresPerPixel, FEWEST.wave)];
    const along = layer.made === 'knots' ? Math.max(waves.along / each, toNextKnot(layer, place)) : waves.along / each;
    return { around: Math.min(least.around, waves.around / each), along: Math.min(least.along, along) };
  }, { around: (FULL_TURN * girth) / cornersPerBow(girth, metresPerPixel), along: Infinity });
}
