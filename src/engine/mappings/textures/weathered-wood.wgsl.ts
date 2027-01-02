/** @central What being outdoors does to sawn wood, the same for a bridge, a stair, a fence and a boat. `weatheredWood` lays TIMBER_GRAMMAR and then the years: sun takes the brown out of what lies open and leaves grey, last in the splits, where dirt gathers; feet wear the grey off again; lichen takes old dry wood in the light, moss the damp and the shade, hollows first. `paintedWood` lays old paint over that, which has let go along the hard lines and splits of the wood below and holds in its hollows. `driven` is a nail or a rivet with the rust that bleeds from it along the grain. It asks for two places: `tree`, counted from the heart of the trunk (`cutFrom` in sawn.wgsl.ts), which the years are read from, and `lies`, the place on the thing itself, which clouds, moss and paint are read from. A `Weather` is damp, worn, aged and open to the sky, each from 0 to 1, and how much the spot `facesUp`, from -1 to 1. Everything is counted from its mean and fades by the width of a pixel, and where a pixel is wider than `plain` the grain is left out whole, so a far board costs two looks. Rain has taken the marks of the saw and the slow change along a plank, so `RAINED_OFF` bands are not laid at all, and the clouds and the lichen are read from the slopes of the clumps, so all three cost one look. It needs ringedKitWgsl and hash3; `besideLiving` leaves out what livingWoodWgsl already brings. */
import { f, vec3 } from '../../math/wgsl-values.ts';
import { LIVING_MOSS, LIVING_MOSS_WGSL } from './living-moss.wgsl.ts';
import { GROWN_WGSL, layeredWgsl } from './material-grammar.wgsl.ts';
import { OLD_PAINT_GRAMMAR } from './materials/paint.ts';
import { TIMBER_GRAMMAR } from './materials/timber.ts';

const RAINED_OFF: readonly string[] = ['flitch', 'saw'];
const GREY_TIMBER = { ...TIMBER_GRAMMAR, bands: TIMBER_GRAMMAR.bands.filter(({ name }) => !RAINED_OFF.includes(name)) };

export const WEATHERED = {
  silver: [0.158, 0.153, 0.142],
  dirt: [0.05, 0.037, 0.026],
  trodden: [0.215, 0.155, 0.105],
  rust: [0.12, 0.042, 0.016],
  iron: [0.055, 0.045, 0.04],
  clouds: { slopes: 0.075, sway: 0.55 },
  clumps: { perMetre: 1.3, sway: 0.4 },
  silvers: { by: 1.45, shelter: 0.6, worn: 0.5 },
  years: 0.8,
  plain: { pixel: [0.008, 0.014], crest: 0.8 },
  hollow: [0.3, 0.95],
  grime: 0.6,
  wet: 0.52,
  moss: { green: [0.1, 0.15, 0.03], damp: 0.52, shade: 0.24, up: 0.14, aged: 0.14, worn: 0.5, hollows: 0.24, lacks: 0.25, near: 0.1, sets: 0.06, shades: 0.5 },
  lichen: { pale: [0.255, 0.275, 0.225], gold: [0.27, 0.19, 0.07], gathers: 0.11, lacks: 0.16, spots: { metres: 0.019, rare: 0.1 }, rim: 0.3, share: 0.5, damp: 0.35, worn: 0.5 },
  paint: { holds: 0.62, aged: 0.5, worn: 0.5, wood: 0.34, film: 0.22, clouds: 0.5, clumps: 0.55, soft: 0.035, lip: 0.09, fills: 0.45, sheds: 0.45, chalk: [0.5, 0.5, 0.47], chalks: 0.34 },
  nail: { bleeds: [0.007, 0.085], stains: 0.75 },
} as const;

const { plain, clouds, clumps, silvers, hollow, moss, lichen, paint, nail } = WEATHERED;
const { ragged } = LIVING_MOSS;
const [COMES] = LIVING_MOSS.comes;

export const weatheredWoodWgsl = ({ besideLiving = false }: { readonly besideLiving?: boolean } = {}): string => `${besideLiving ? '' : `${GROWN_WGSL}${LIVING_MOSS_WGSL}`}${layeredWgsl('greyTimber', GREY_TIMBER)}${layeredWgsl('filmGrown', OLD_PAINT_GRAMMAR)}
const UNTHREADED = Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0));

struct Weather {
  damp: f32,
  worn: f32,
  aged: f32,
  open: f32,
  facesUp: f32,
}

struct Weathered {
  paint: vec3f,
  climbs: vec2f,
  crest: f32,
  broad: f32,
  clump: f32,
  crusts: f32,
  moss: f32,
}

fn greened(bare: Weathered, lies: Spot, weather: Weather) -> Weathered {
  let held = ${f(moss.damp)} * weather.damp + ${f(moss.shade)} * (1.0 - weather.open) + ${f(moss.up)} * weather.facesUp + ${f(moss.aged)} * weather.aged - ${f(moss.worn)} * weather.worn - ${f(moss.lacks)} + ${f(clouds.sway)} * bare.broad + ${f(clumps.sway)} * bare.clump + ${f(moss.hollows)} * (1.0 - bare.crest);
  if (held < ${f(COMES - moss.near - ragged * 0.5)}) {
    return bare;
  }
  let cover = mossCover(mossGrown(lies, UNTHREADED), ${vec3(moss.green)}, held, bare.broad, bare.clump, weather.facesUp);
  let sets = smoothstep(0.0, ${f(moss.sets)}, held - ${f(COMES - moss.near - ragged * 0.5)});
  let share = sets * cover.share;
  let under = bare.paint * (1.0 - ${f(moss.shades)} * sets * cover.beside);
  return Weathered(mix(under, cover.paint, share), mix(bare.climbs, 0.3 * bare.climbs + cover.climbs, share), bare.crest, bare.broad, bare.clump, bare.crusts, share);
}

fn plainBy(spot: Spot) -> f32 {
  return smoothstep(${plain.pixel.map(f).join(', ')}, pixelOf(spot.across, spot.down));
}

fn settled(grown: Grown, gone: f32) -> Grown {
  return Grown(mix(grown.tone, vec3f(1.0), gone), grown.climbs * (1.0 - gone));
}

fn bareWood(tree: Spot, lies: Spot, sawn: vec3f, weather: Weather) -> Weathered {
  let patch_ = gritOn(lies, ${f(clumps.perMetre)});
  let clump = patch_.w;
  let broad = ${f(clouds.slopes)} * patch_.y;
  let gone = plainBy(lies);
  var wood = Grown(vec3f(1.0), vec2f(0.0));
  if (gone < 1.0) {
    wood = settled(greyTimber(tree, UNTHREADED, weather.damp, weather.worn, weather.aged), gone);
  }
  let crest = mix(smoothstep(${hollow.map(f).join(', ')}, wood.tone.g), ${f(plain.crest)}, gone);
  let bleached = clamp(weather.aged * (${f(silvers.by)} + ${f(clouds.sway)} * broad + ${f(clumps.sway)} * clump) * mix(${f(silvers.shelter)}, 1.0, weather.open) - ${f(silvers.worn)} * weather.worn, 0.0, 0.96);
  let lit = mix(mix(sawn, ${vec3(WEATHERED.trodden)}, 0.6 * weather.worn), ${vec3(WEATHERED.silver)}, bleached);
  let grimy = ${f(WEATHERED.grime)} * weather.aged * (1.0 - crest);
  let years = mix(vec3f(1.0), wood.tone, ${f(WEATHERED.years)});
  let dry = mix(lit * mix(years, vec3f(years.g), 0.8 * bleached), ${vec3(WEATHERED.dirt)}, grimy);
  return Weathered(dry, wood.climbs, crest, broad, clump, ${f(lichen.gathers)} * patch_.x, 0.0);
}

fn lichened(bare: Weathered, lies: Spot, weather: Weather) -> Weathered {
  let gone = plainBy(lies);
  if (gone >= 1.0) {
    return bare;
  }
  let likes = weather.aged * weather.open * max(0.0, 1.0 - ${f(lichen.worn)} * 2.0 * weather.worn) * (1.0 - ${f(lichen.damp)} * weather.damp);
  let grows = bare.crusts - ${f(lichen.lacks)} + 0.25 * (likes - 1.0) + 0.12 * (bare.crest - 0.6);
  if (grows <= 0.0) {
    return bare;
  }
  let pixel = pixelOf(lies.across, lies.down);
  let shown = stillSeen(${f(lichen.spots.metres)}, pixel);
  var spots = 0.0;
  var crumbs = 0.0;
  if (shown > 0.0) {
    spots = gritOn(lies, ${f(1 / (lichen.spots.metres * 5))}).w;
    crumbs = gritOn(lies, ${f(1 / (lichen.spots.metres * 1.1))}).w;
  }
  let edge = spots + 0.45 * crumbs - ${f(lichen.spots.rare)} + 0.9 * grows;
  let crust = ${f(lichen.share)} * (1.0 - gone) * mix(smoothstep(0.1, 0.6, grows), smoothstep(0.0, 0.12, edge), shown) * smoothstep(0.0, 0.16, grows);
  let hue = mix(${vec3(lichen.pale)}, ${vec3(lichen.gold)}, smoothstep(0.16, 0.26, bare.broad - 0.5 * bare.clump)) * (1.0 - ${f(lichen.rim)} * smoothstep(0.1, 0.35, edge) * shown) * (1.0 + 0.5 * crumbs);
  return Weathered(mix(bare.paint, hue * (0.7 + 0.3 * bare.crest), crust), bare.climbs * (1.0 - 0.5 * crust), bare.crest, bare.broad, bare.clump, bare.crusts, bare.moss);
}

fn weatheredWood(tree: Spot, lies: Spot, sawn: vec3f, weather: Weather) -> Weathered {
  let grown = greened(lichened(bareWood(tree, lies, sawn, weather), lies, weather), lies, weather);
  return Weathered(grown.paint * (1.0 - ${f(WEATHERED.wet)} * weather.damp * weather.damp), grown.climbs, grown.crest, grown.broad, grown.clump, grown.crusts, grown.moss);
}

fn paintedWood(tree: Spot, lies: Spot, sawn: vec3f, colour: vec3f, weather: Weather) -> Weathered {
  let wood = bareWood(tree, lies, sawn, weather);
  let gone = plainBy(lies);
  var film = Grown(vec3f(1.0), vec2f(0.0));
  if (gone < 1.0) {
    film = settled(filmGrown(Spot(lies.at + 3.7, lies.across, lies.down), UNTHREADED, weather.damp, weather.worn, weather.aged), gone);
  }
  let stays = ${f(paint.holds)} - ${f(paint.aged)} * weather.aged - ${f(paint.worn)} * weather.worn + ${f(paint.clouds)} * wood.broad + ${f(paint.clumps)} * wood.clump + ${f(paint.wood)} * (wood.crest - 0.7) + ${f(paint.film)} * (film.tone.g - 1.0);
  let share = smoothstep(0.0, ${f(paint.soft)}, stays);
  let lip = smoothstep(${f(-paint.lip)}, 0.0, stays) * (1.0 - share);
  let chalked = ${f(paint.chalks)} * weather.aged * weather.open * clamp(1.0 + 2.0 * wood.broad, 0.0, 1.6);
  let painted = mix(colour, ${vec3(paint.chalk)} * (0.35 + 0.65 * max(colour.r, max(colour.g, colour.b))), chalked) * film.tone;
  let climbs = mix(wood.climbs, ${f(1 - paint.fills)} * wood.climbs + film.climbs, share);
  let laid = greened(Weathered(mix(wood.paint * (1.0 - 0.4 * lip), painted, share), climbs, mix(wood.crest, 1.0, 0.6 * share), wood.broad, wood.clump, wood.crusts, 0.0), lies, Weather(weather.damp, weather.worn + ${f(paint.sheds)} * share, weather.aged * (1.0 - share), weather.open, weather.facesUp));
  return Weathered(laid.paint * (1.0 - ${f(WEATHERED.wet)} * weather.damp * weather.damp), laid.climbs, laid.crest, laid.broad, laid.clump, laid.crusts, laid.moss);
}

fn driven(wood: Weathered, aside: f32, along: f32, radius: f32, metal: vec3f, rusts: f32, pixel: f32) -> Weathered {
  let shown = stillSeen(radius * 2.0, pixel);
  if (shown <= 0.0) {
    return wood;
  }
  let far = length(vec2f(aside, along));
  let head = (1.0 - smoothstep(radius * 0.85, radius * 1.05, far)) * shown;
  let sunk = (1.0 - smoothstep(radius, radius * 1.4, far)) * shown;
  let stain = exp(-abs(aside) / ${f(nail.bleeds[0])} - max(abs(along) - radius, 0.0) / ${f(nail.bleeds[1])}) * shown * rusts * ${f(nail.stains)};
  let stained = mix(wood.paint, ${vec3(WEATHERED.rust)}, stain) * (1.0 - 0.55 * sunk);
  return Weathered(mix(stained, metal, head), wood.climbs * (1.0 - head), wood.crest, wood.broad, wood.clump, wood.crusts, wood.moss * (1.0 - head));
}
`;
