/** @central What the book is made of: blue leather with worn edges and gold tooling, aged paper with a drawn frame, blue ink. `bookPaint` says the colour of a point, and `ownLight` is the soft light the book brings with it wherever it goes. BOOK_LOOK holds the colours and how the ink thickens from afar. */
import { WRITTEN_LINES_WGSL } from '../../techniques/index.ts';
import { SIGN_ATLAS, signFrame, signPlace } from '../../mesh/script/sign-atlas.ts';
import { EMBLEM } from '../../world/script/lettering.ts';
import { faceWgsl as face, partWgsl as part } from './book-shape.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const BOOK_LOOK = {
  leather: [0.012, 0.024, 0.085],
  leatherWorn: [0.05, 0.075, 0.17],
  gold: [0.95, 0.62, 0.22],
  paper: [0.72, 0.62, 0.45],
  paperAged: [0.42, 0.3, 0.16],
  ink: [0.012, 0.03, 0.15],
  sky: [0.66, 0.78, 1.0],
  warm: [1.0, 0.82, 0.6],
  bolderAfar: 0.5,
  boldest: 0.11,
  softest: 0.09,
} as const;

const L = BOOK_LOOK;
const emblem = signPlace(EMBLEM);
const { wide: emblemWide, tall: emblemTall } = signFrame(EMBLEM);

export const BOOK_SURFACE_WGSL = `
fn signInk(place: vec2f) -> f32 {
  let known = (textureSampleLevel(signs, signSampler, place, 0.0).r - 0.5) * ${f(2 * SIGN_ATLAS.spread)};
  return smoothstep(-0.006, 0.006, known);
}

fn lineAt(metres: f32, thick: f32) -> f32 {
  return 1.0 - smoothstep(thick, thick + 0.0012, abs(metres));
}

fn steppedFrame(place: vec2f, half: vec2f, inset: f32) -> f32 {
  let off = half - abs(place) - vec2f(inset);
  let corner = vec2f(0.055) - off;
  let stair = max(floor(corner.x / 0.018), 0.0) * 0.018;
  let edge = min(min(off.x, off.y), max(off.y - stair, off.x - max(floor(corner.y / 0.018), 0.0) * 0.018));
  return edge;
}

fn paperAt(place: vec3f) -> vec3f {
  let fibre = textureSampleLevel(grain, grainSampler, vec3f(place.xy * vec2f(0.34, 0.47), 0.37 + 0.21 * place.z), 0.0);
  let fine = textureSampleLevel(grain, grainSampler, vec3f(place.yx * vec2f(5.0, 1.6), 0.71), 0.0);
  let rim = smoothstep(0.14, 0.0, min(min(place.y, 1.0 - place.y), 1.0 - place.x) + 0.08 * (fine.a - 0.5));
  let aged = clamp(0.3 * rim + 0.16 * fibre.r + 0.2 * (fibre.a - 0.5) + 0.18 * (fine.a - 0.4), 0.0, 1.0);
  return mix(${vec3(L.paper)}, ${vec3(L.paperAged)}, aged);
}

struct Paint { albedo: vec3f, metal: f32, shade: f32, gloss: f32 }

fn bookPaint(in: BookOut) -> Paint {
  let leaves = select(in.place.z, in.place.x * 0.02 + in.place.z, in.kind.z != ${face('outward')});
  let calm = 1.0 - smoothstep(0.15, 0.7, fwidth(leaves) * 190.0 / 6.2832);
  let isLeather = in.kind.x < ${part('block')};
  let isSheet = in.kind.x == ${part('leaf')} || in.kind.z == ${face('toReader')};
  var albedo = vec3f(0.0);
  var metal = 0.0;
  var shade = 1.0;
  if (isLeather) {
    let pores = textureSampleLevel(grain, grainSampler, vec3f(in.place.xy * vec2f(4.2, 6.0), 0.2 + in.place.z * 0.1), 0.0);
    let worn = textureSampleLevel(grain, grainSampler, vec3f(in.place.yx * 0.8, 0.6), 0.0);
    let half = 0.5 * vec2f(WIDE, TALL);
    let spot = (in.place.xy - vec2f(0.5)) * 2.0 * half;
    let rim = smoothstep(0.025, 0.0, min(half.x - abs(spot.x), half.y - abs(spot.y)));
    albedo = mix(${vec3(L.leather)}, ${vec3(L.leatherWorn)}, clamp(smoothstep(0.5, 0.8, worn.g) * 0.7 + rim * 0.6, 0.0, 1.0)) * (0.55 + 0.9 * pores.b);
    if (in.kind.z == ${face('fromReader')} && in.kind.x == ${part('cover')}) {
      let edge = steppedFrame(spot, half, 0.03);
      let size = 0.27;
      let on = spot / size + vec2f(${f(emblemWide / 2)}, ${f(emblemTall / 2)});
      let isOn = all(on > vec2f(0.0)) && on.x < ${f(emblemWide)} && on.y < ${f(emblemTall)};
      let drawn = signInk(vec2f(${f(emblem.left)} + ${f((emblem.right - emblem.left) / emblemWide)} * on.x, ${f(emblem.bottom)} + ${f((emblem.top - emblem.bottom) / emblemTall)} * on.y));
      metal = max(max(lineAt(edge, 0.0022), lineAt(edge - 0.011, 0.0009)), select(0.0, drawn, isOn)) * smoothstep(0.25, 0.5, pores.g + 0.2);
    }
    if (in.kind.x == ${part('spine')} && in.kind.z == ${face('fromReader')}) {
      metal = lineAt((fract(in.place.y * 5.0) - 0.5) * TALL / 5.0, 0.004);
    }
  } else if (isSheet) {
    albedo = paperAt(vec3f(in.place.x, in.place.y, in.kind.y));
    let spot = (in.place.xy - vec2f(0.5)) * vec2f(WIDE, TALL);
    let edge = steppedFrame(spot, 0.5 * vec2f(WIDE, TALL), 0.022);
    albedo = mix(albedo, ${vec3(L.ink)}, 0.75 * max(lineAt(edge, 0.0011), 0.7 * lineAt(edge - 0.007, 0.0004)));
    shade = mix(0.3, 1.0, smoothstep(0.0, 0.2, in.place.x));
  } else {
    let stack = 0.5 + 0.5 * sin(leaves * 190.0 + in.place.y * 3.0);
    let clump = textureSampleLevel(grain, grainSampler, vec3f(leaves * 1.7, 0.3, in.place.y * 0.06), 0.0);
    albedo = mix(${vec3(L.paper)}, ${vec3(L.paperAged)}, 0.35 + 0.5 * (clump.g - 0.3)) * (1.0 - 0.35 * stack * calm);
  }
  return Paint(albedo, metal, shade, select(0.008, 0.2, isLeather));
}

fn ownLight(paint: Paint, n: vec3f, view: vec3f, up: vec3f, toKey: vec3f, thin: f32) -> vec3f {
  let halfway = normalize(toKey + view);
  let through = 0.25 * thin * max(dot(-n, toKey), 0.0);
  let light = ${vec3(L.sky)} * (0.37 + 0.21 * dot(n, up)) + ${vec3(L.warm)} * (0.85 * max(dot(n, toKey), 0.0) + through);
  let shine = pow(max(dot(n, halfway), 0.0), 38.0) * paint.gloss;
  let glint = 0.25 + 0.75 * pow(max(dot(n, halfway), 0.0), 7.0) + 0.5 * pow(max(1.0 - max(dot(n, view), 0.0), 0.0), 3.0);
  return mix(paint.albedo * light * paint.shade + vec3f(shine), ${vec3(L.gold)} * light * glint * 1.35, paint.metal);
}

${WRITTEN_LINES_WGSL}
fn inkOn(in: TextOut) -> f32 {
  let known = writtenAt(in.place);
  let texels = in.place * vec2f(textureDimensions(signs));
  let pixel = max(length(dpdx(texels)), length(dpdy(texels))) * ${f(1 / (SIGN_ATLAS.perLetter * 2 * SIGN_ATLAS.spread))};
  let soft = clamp(0.5 * pixel, 0.01, ${f(L.softest)});
  return smoothstep(-soft, soft, known + min(pixel * ${f(L.bolderAfar)}, ${f(L.boldest)})) * 0.96 * in.strength;
}

fn inkColour(in: TextOut) -> vec3f {
  return mix(${vec3(L.ink)}, ${vec3(L.gold)}, in.glow);
}
`;
