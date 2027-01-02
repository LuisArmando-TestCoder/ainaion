/** @central The moss that settles on anything that stands still: a trunk, a boulder, a cliff. It is one moss for all of them, so a wood and the stones in it are green in the same way. `mossHolds` says how much of it a spot can hold, from how `mossy` the thing is by itself, how much it faces up, how high it is over the foot, how `damp` its place is from -1 to 1 and how `shaded` from 0 to 1. `mossCover` turns that into paint, slopes and a share. It comes as small cushions, which meet in damp and shade; where it came first it is thick, dark and partly dead, and its rim is young and bright. Some patches are of a flat golden kind and some of a round deep green one. Whoever wears it looks at the grit twice, at `patches` and at `clumps`, and adds to `held` where it starts first: in the cuts of bark, on the ledges of stone. Under full moss the thing itself need not be worked out. */
import { f, vec3 } from '../../math/wgsl-values.ts';
import { layeredWgsl } from './material-grammar.wgsl.ts';
import { MOSS_GRAMMAR } from './materials/moss.ts';

export const LIVING_MOSS = {
  patches: { perMetre: 0.16, sway: 0.5 },
  clumps: { perMetre: 0.9, sway: 0.42 },
  byMossy: 0.6, settles: 0.3, atFoot: 0.24, risesMetres: 1.3, byDamp: 0.26, byShade: 0.27, lacks: 0.04, hollowsFirst: 0.2, ragged: 0.3,
  comes: [0.38, 0.5], nears: 0.2, shades: 0.45, sunlit: [1.2, 1.12, 0.85],
  kinds: { golden: [1.14, 1.05, 0.74], deep: [0.62, 0.86, 0.9], parts: [-0.12, 0.16], flat: 0.45 },
  young: { paint: [1.35, 1.4, 1], until: 0.16 },
  dead: { paint: [0.085, 0.056, 0.026], from: [0.3, 0.62], share: 0.7 },
} as const;

const moss = LIVING_MOSS;
const { patches, clumps } = moss;
const [COMES, FULL] = moss.comes;

export const LIVING_MOSS_WGSL = `${layeredWgsl('mossGrown', MOSS_GRAMMAR)}
struct MossStand {
  mossy: f32,
  facesUp: f32,
  metresUp: f32,
  damp: f32,
  shaded: f32,
}

struct MossCover {
  paint: vec3f,
  climbs: vec2f,
  share: f32,
  beside: f32,
}

fn scaledSpot(spot: Spot, by: vec3f) -> Spot {
  return Spot(spot.at * by, spot.across * by, spot.down * by);
}

fn shadedSide(n: vec3f, up: vec3f, axis: vec3f, land: f32) -> f32 {
  let poleward = (axis - up * dot(axis, up)) * sign(dot(axis, up));
  return clamp(0.5 + 0.35 * land + 0.5 * dot(n, poleward) / max(length(poleward), 0.05), 0.0, 1.0);
}

fn mossHolds(stand: MossStand, broad: f32, clump: f32) -> f32 {
  let risen = exp(-max(stand.metresUp, 0.0) * ${f(1 / moss.risesMetres)});
  return stand.mossy * ${f(moss.byMossy)} + ${f(moss.settles)} * stand.facesUp + ${f(moss.atFoot)} * risen + ${f(moss.byDamp)} * stand.damp + ${f(moss.byShade)} * stand.shaded - ${f(moss.lacks)} + ${f(patches.sway)} * broad + ${f(clumps.sway)} * clump;
}

fn mossCover(grown: Grown, paint: vec3f, held: f32, broad: f32, clump: f32, facesUp: f32) -> MossCover {
  let golden = smoothstep(${moss.kinds.parts.map(f).join(', ')}, broad - 0.5 * clump);
  let edge = held + ${f(moss.ragged)} * (grown.tone.g - 1.0);
  let share = smoothstep(${f(COMES)}, ${f(FULL)}, edge);
  let years = edge - ${f(COMES)};
  let dead = ${f(moss.dead.share)} * smoothstep(${moss.dead.from.map(f).join(', ')}, years) * smoothstep(1.15, 0.75, grown.tone.g);
  let green = paint * mix(${vec3(moss.kinds.deep)}, ${vec3(moss.kinds.golden)}, golden) * mix(${vec3(moss.young.paint)}, vec3f(1.0), smoothstep(0.0, ${f(moss.young.until)}, years));
  let lit = green * mix(vec3f(1.0), ${vec3(moss.sunlit)}, clamp(facesUp, 0.0, 1.0));
  let beside = smoothstep(${f(COMES - moss.nears)}, ${f(COMES)}, edge) * (1.0 - share);
  return MossCover(mix(lit, ${vec3(moss.dead.paint)}, dead) * grown.tone, grown.climbs * mix(1.0, ${f(moss.kinds.flat)}, golden), share, beside);
}
`;
