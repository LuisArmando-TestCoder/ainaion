/** @central Which layered skin each surface of a hotel wears. One general list of bands from mappings/textures is enough for many paints; PAINT_SKINS only says which, how fine, how much hands and feet have worn it, how much moss it lets grow, and how much farther than others it `lasts` when its pattern is what one knows it by, like the veins of marble. `skinnedAs` counts a spot from the piece it belongs to, x across its grain, y out of it and z along it, so no two stones share a cloud, and a paint without a skin comes back untouched. Every band goes by itself when a pixel is wider than it, so far away a skin costs next to nothing. */
import {
  CUT_STONE_GRAMMAR, type LayeredGrammar, layeredWgsl, LEATHER_GRAMMAR, MARBLE_GRAMMAR, METAL_GRAMMAR, MORTAR_GRAMMAR, MOSS_GRAMMAR, PILE_GRAMMAR, PLASTER_GRAMMAR, POTTERY_GRAMMAR, ringedKitWgsl, RUBBLE_GRAMMAR, SAWN_WGSL, STRETCHED_GRAMMAR, THRIFT_WGSL, TIMBER_GRAMMAR, WEAVE_GRAMMAR, WORKED_STONE_PAINT,
} from '../../mappings/textures/index.ts';
import { lumpedWgsl } from '../../mappings/textures/lumps.wgsl.ts';
import { MOSS_ON_STONES_WGSL } from '../../techniques/moss.wgsl.ts';
import { HOTEL_PAINTS, type HotelPaint } from '../../world/hotel/hotel-paints.ts';
import { f, vec3 } from './wgsl-values.ts';

const SKINS = {
  cutStone: CUT_STONE_GRAMMAR,
  marble: MARBLE_GRAMMAR,
  rubble: RUBBLE_GRAMMAR,
  mortar: MORTAR_GRAMMAR,
  metal: METAL_GRAMMAR,
  pile: PILE_GRAMMAR,
  timber: TIMBER_GRAMMAR,
  plaster: PLASTER_GRAMMAR,
  pottery: POTTERY_GRAMMAR,
  leather: LEATHER_GRAMMAR,
  weave: WEAVE_GRAMMAR,
  stretched: STRETCHED_GRAMMAR,
} as const satisfies Readonly<Record<string, LayeredGrammar>>;

interface PaintSkin {
  readonly skin: keyof typeof SKINS;
  readonly worn: number;
  readonly finer?: number;
  readonly mossy?: number;
  readonly lasts?: number;
}

export const PAINT_SKINS: Readonly<Partial<Record<HotelPaint, PaintSkin>>> = {
  stone: { skin: 'cutStone', worn: 0.15, mossy: 0.7 },
  flag: { skin: 'cutStone', worn: 0.85, mossy: 0.45 },
  mortar: { skin: 'mortar', worn: 0.1, mossy: 1 },
  rubble: { skin: 'rubble', worn: 0.1, mossy: 0.5 },
  iron: { skin: 'metal', worn: 0.2 },
  brass: { skin: 'metal', worn: 0.7 },
  rug: { skin: 'pile', worn: 0.35 },
  plank: { skin: 'timber', worn: 0.4 },
  boards: { skin: 'timber', worn: 0.7 },
  parquet: { skin: 'timber', worn: 0.5 },
  wainscot: { skin: 'timber', worn: 0.2 },
  beam: { skin: 'timber', worn: 0.05 },
  wood: { skin: 'timber', worn: 0.4 },
  darkwood: { skin: 'timber', worn: 0.4 },
  marble: { skin: 'marble', worn: 0.35, lasts: 5 },
  paving: { skin: 'cutStone', worn: 0.8 },
  ashlar: { skin: 'cutStone', worn: 0.2 },
  carved: { skin: 'cutStone', worn: 0.5 },
  rock: { skin: 'rubble', worn: 0, lasts: 2 },
  slate: { skin: 'cutStone', worn: 0.6, finer: 1.6 },
  plaster: { skin: 'plaster', worn: 0.1 },
  rose: { skin: 'plaster', worn: 0.3 },
  silk: { skin: 'stretched', worn: 0.1, finer: 1.8 },
  canvas: { skin: 'stretched', worn: 0.2, finer: 1.4 },
  book: { skin: 'leather', worn: 0.2, finer: 5 },
  linen: { skin: 'weave', worn: 0.3 },
  quilt: { skin: 'weave', worn: 0.3 },
  plush: { skin: 'pile', worn: 0.5, finer: 3 },
  velvet: { skin: 'pile', worn: 0.5, finer: 3 },
  mosaic: { skin: 'pottery', worn: 0.3, finer: 1.5 },
  pottery: { skin: 'pottery', worn: 0.2 },
  lacquer: { skin: 'pottery', worn: 0 },
  gilt: { skin: 'metal', worn: 0.5 },
};

const KIT = { sampler: 'grainSampler', threads: false } as const;

const grownBy = (name: string): string => `${name}Skin`;
const skinnedCase = ([paint, { skin, worn, finer = 1 }]: readonly [string, PaintSkin]): string => `case ${HOTEL_PAINTS.indexOf(paint as HotelPaint)}: { return ${grownBy(skin)}(${skin === 'timber' ? `cutFrom(spot, vec4f(own, fract(own * 7.13), fract(own * 3.71), fract(own * 11.9)), 0.11)` : finer === 1 ? 'spot' : `Spot(spot.at * ${f(finer)}, spot.across * ${f(finer)}, spot.down * ${f(finer)})`}, threads, damp, max(worn, ${f(worn)}), aged); }`;
const lastsCase = ([paint, { lasts = 1 }]: readonly [string, PaintSkin]): string => (lasts === 1 ? '' : `case ${HOTEL_PAINTS.indexOf(paint as HotelPaint)}: { return ${f(lasts)}; }`);
const mossCase = ([paint, { mossy = 0 }]: readonly [string, PaintSkin]): string => (mossy === 0 ? '' : `case ${HOTEL_PAINTS.indexOf(paint as HotelPaint)}: { return ${f(mossy)}; }`);
const skins = Object.entries(PAINT_SKINS);

export const HOTEL_SKINS_WGSL = `
${MOSS_ON_STONES_WGSL}${ringedKitWgsl(KIT)}${lumpedWgsl(KIT.sampler)}${SAWN_WGSL}${THRIFT_WGSL}
${Object.entries(SKINS).map(([name, grammar]) => layeredWgsl(grownBy(name), grammar)).join('')}${layeredWgsl('mossSkin', MOSS_GRAMMAR)}
struct Turnings {
  across: i32,
  out: i32,
  along: i32,
}

fn turningsOf(n: vec3f, grain: i32) -> Turnings {
  let size = abs(n);
  let out = select(select(2, 0, size.x > size.z), 1, size.y > max(size.x, size.z));
  let along = select(grain, select(0, 2, out == 0), grain == out);
  return Turnings(3 - out - along, out, along);
}

fn turnedTo(v: vec3f, turnings: Turnings) -> vec3f {
  return vec3f(v[turnings.across], v[turnings.out], v[turnings.along]);
}

fn pieceSpot(at: vec3f, across: vec3f, down: vec3f, turnings: Turnings, own: f32) -> Spot {
  return Spot(turnedTo(at, turnings) + vec3f(own * 17.3, own * 5.1, own * 31.7), turnedTo(across, turnings), turnedTo(down, turnings));
}

fn askew(v: vec3f, by: vec2f) -> vec3f {
  return vec3f(v.x * by.x - v.z * by.y, v.y, v.x * by.y + v.z * by.x);
}

fn askewBy(spot: Spot, turned: f32) -> Spot {
  let by = vec2f(cos(turned), sin(turned));
  return Spot(askew(spot.at, by), askew(spot.across, by), askew(spot.down, by));
}

fn threadsAlong(spot: Spot) -> Threads {
  return Threads(spot.at.x, spot.at.z, vec2f(spot.across.x, spot.down.x), vec2f(spot.across.z, spot.down.z));
}

fn skinnedAs(paint: i32, spot: Spot, own: f32, damp: f32, worn: f32, aged: f32) -> Grown {
  let threads = threadsAlong(spot);
  switch (paint) {
    ${skins.map(skinnedCase).join('\n    ')}
    default: { return Grown(vec3f(1.0), vec2f(0.0)); }
  }
}

fn takesMoss(paint: i32) -> f32 {
  switch (paint) {
    ${skins.map(mossCase).filter(Boolean).join('\n    ')}
    default: { return 0.0; }
  }
}

fn lastsOn(paint: i32) -> f32 {
  switch (paint) {
    ${skins.map(lastsCase).filter(Boolean).join('\n    ')}
    default: { return 1.0; }
  }
}

fn stoneInPlace(colour: vec3f, damp: f32, aged: f32) -> vec3f {
  return colour * mix(vec3f(1.0), ${vec3(WORKED_STONE_PAINT.damp)}, clamp(damp, 0.0, 1.0)) * mix(vec3f(1.0), ${vec3(WORKED_STONE_PAINT.aged)}, clamp(aged, 0.0, 1.0));
}
`;

export const MOSS_PAINT = vec3(WORKED_STONE_PAINT.moss);
