/** @central What everything in a chalet is made of, seen from any distance. The matter of a finish (world/chalet/chalet-finishes.ts) comes from the shared layers in mappings/textures and from nowhere else: sawn wood laid as boards and weathered as all wood outdoors is (weathered-wood.wgsl.ts), bark, broken stone in mortar, soot, marble, metal, cloth, pile, fleece, wicker, leather and fired clay. `matterSeen` is the one door to all of them. What the house says to them is worked out here for each spot, from the light that was baked for it and from its own plan: the open sky bleaches wood and fades cloth, earth and water below and shade keep things damp and green, a roof keeps them young, a floor outdoors is swept, and feet polish it along the walks (world/chalet/chalet-walks.ts). Nothing is painted for one wall. Every layer settles into its mean before a pixel is too wide for it, and beyond a few metres the layers grow thrifty (thrift.wgsl.ts), so from afar only a colour is left and next to nothing is worked out. HOUSE_WEAR holds the strengths. */
import { barkHabit, CUT_STONE_GRAMMAR, FLEECE_GRAMMAR, type LayeredGrammar, layeredWgsl, LEATHER_GRAMMAR, livingWoodWgsl, lumpedWgsl, MARBLE_GRAMMAR, METAL_GRAMMAR, METAL_PAINT, MORTAR_GRAMMAR, PILE_GRAMMAR, POTTERY_GRAMMAR, RINGS_WGSL, RUBBLE_GRAMMAR, SAWN_WGSL, SOOT_GRAMMAR, STONEWORK, STONEWORK_WGSL, THRIFT_WGSL, WEATHERED, weatheredWoodWgsl, WEAVE_GRAMMAR, WICKER_GRAMMAR, WORKED_STONE_PAINT } from '../../mappings/textures/index.ts';
import { CHALET_MATTERS, CHALET_WALKS, type Matter } from '../../world/chalet/index.ts';
import { f, vec3 } from './wgsl-values.ts';

export const HOUSE_WEAR = {
  open: [0.08, 0.5],
  indoors: 0.12,
  stands: 0.1,
  weathers: 0.85,
  earth: { from: 1.3, damp: 0.95, top: 0.25, shade: 0.35 },
  rust: 0.5,
  feet: { faces: 0.4, swept: 0.4, wears: [0.25, 1], polishes: 0.18, indoors: 0.5 },
  years: { darkens: 0.22, indoors: 0.5 },
  boards: { tones: 0.42 },
  moss: { paint: [0.07, 0.11, 0.022], grey: [0.2, 0.19, 0.17], outdoors: 0.28 },
  stones: { thriftiest: 2, tones: 0.62, moss: [0.95, 1.7], mossDark: 0.55, salt: 0.1, mortar: [0.3, 0.285, 0.25], inJoint: 0.3 },
  cloth: { fades: [1.12, 1.1, 1.06], wets: 0.45 },
  tarnish: { from: [1.2, 0.6], share: 0.5, pale: 0.05, green: 0.55, rough: 0.34 },
  hides: { wets: 0.25, dulls: 0.1 },
  tones: 0.24,
} as const;

const W = HOUSE_WEAR;
const matterOf = (made: Matter): string => `made == ${CHALET_MATTERS.indexOf(made)}u`;
const pair = (values: readonly number[]): string => values.map(f).join(', ');

const WORN_GRAMMARS: Readonly<Record<string, LayeredGrammar>> = {
  rubbleGrown: RUBBLE_GRAMMAR,
  cutStoneGrown: CUT_STONE_GRAMMAR,
  mortarGrown: MORTAR_GRAMMAR,
  sootGrown: SOOT_GRAMMAR,
  marbleGrown: MARBLE_GRAMMAR,
  metalGrown: METAL_GRAMMAR,
  weaveGrown: WEAVE_GRAMMAR,
  pileGrown: PILE_GRAMMAR,
  fleeceGrown: FLEECE_GRAMMAR,
  wickerGrown: WICKER_GRAMMAR,
  leatherGrown: LEATHER_GRAMMAR,
  potteryGrown: POTTERY_GRAMMAR,
};

export const CHALET_MATTER_WGSL = `
${livingWoodWgsl()}
${RINGS_WGSL}
${lumpedWgsl('gritSampler')}
${SAWN_WGSL}
${THRIFT_WGSL}
${weatheredWoodWgsl({ besideLiving: true })}
${STONEWORK_WGSL}
${Object.entries(WORN_GRAMMARS).map(([name, grammar]) => layeredWgsl(name, grammar)).join('')}
struct Seen {
  paint: vec3f,
  climbs: vec2f,
  open: f32,
  rough: f32,
}

struct HousePlace {
  damp: f32,
  worn: f32,
  aged: f32,
  open: f32,
  isOut: bool,
}

fn troddenAt(spot: vec3f) -> f32 {
  var nearest = 1e3;
  for (var index = 0; index < ${CHALET_WALKS.most}; index++) {
    let from_ = room.walks[2 * index].xyz;
    let way = room.walks[2 * index + 1].xyz - from_;
    let along = clamp(dot(spot - from_, way) / max(dot(way, way), 1e-4), 0.0, 1.0);
    nearest = min(nearest, distance(spot, from_ + way * along));
  }
  return 1.0 - smoothstep(${pair(W.feet.wears)}, nearest / ${f(CHALET_WALKS.reach)});
}

fn housePlace(spot: vec3f, n: vec3f, sky: vec4f, years: f32) -> HousePlace {
  let isOut = !isIndoors(spot + n * ${f(W.stands)});
  let outside = select(0.0, 1.0, isOut);
  let open = smoothstep(${pair(W.open)}, arriving(sky, n)) * mix(${f(W.indoors)}, 1.0, outside);
  let risen = spot.y - room.inner.w;
  let splashed = ${f(W.earth.damp)} * (1.0 - smoothstep(0.0, ${f(W.earth.from)}, risen)) * mix(1.0, ${f(W.earth.top)}, max(n.y, 0.0) * step(0.0, risen));
  let damp = outside * clamp(splashed + ${f(W.earth.shade)} * (1.0 - open), 0.0, 1.0);
  return HousePlace(damp, select(0.0, max(troddenAt(spot), ${f(W.feet.swept)} * outside), n.y > ${f(W.feet.faces)}), clamp(years + ${f(W.weathers)} * open, 0.0, 1.0), open * outside, isOut);
}

fn timberSeen(spot: Spot, dark: vec3f, light: vec3f, laid: vec3f, rough: f32, dice: f32, n: vec3f, place: HousePlace) -> Seen {
  let pixel = pixelOf(spot.across, spot.down);
  var lies = spot;
  var own = woodChance(7, 11, dice);
  var climbs = vec2f(0.0);
  var open = 1.0;
  var iron = 0.0;
  var rust = 0.0;
  let told = select(1.0, stillSeen(laid.y, pixel), laid.y > 0.0);
  if (laid.y > 0.0 && told > 0.0) {
    let board = boardAt(spot, laid.y, laid.z, dice);
    lies = board.spot;
    own = board.own;
    climbs = board.climbs;
    open = board.open;
    iron = board.iron;
    rust = board.rust;
  }
  let sawn = mix(dark, light, 0.5 + ${f(W.boards.tones)} * (own.z - 0.5) * told) * (1.0 - ${f(W.years.darkens)} * place.aged * (1.0 - place.open));
  let tree = cutFrom(lies, own, laid.x);
  var wood: Weathered;
  if (place.isOut) {
    wood = weatheredWood(tree, spot, sawn, Weather(place.damp, place.worn, place.aged, place.open, n.y));
  } else {
    wood = bareWood(tree, spot, sawn, Weather(0.0, ${f(W.feet.indoors)} * place.worn, ${f(W.years.indoors)} * place.aged, 0.0, n.y));
  }
  let paint = mix(mix(wood.paint, ${vec3(WEATHERED.rust)}, ${f(W.rust)} * rust * place.aged), ${vec3(WEATHERED.iron)}, iron);
  return Seen(paint, climbs + wood.climbs, open, clamp(rough + 0.2 * place.open - ${f(W.feet.polishes)} * place.worn, 0.2, 1.0));
}

fn logSeen(spot: Spot, dark: vec3f, light: vec3f, size: f32, rough: f32, n: vec3f, across: vec3f, down: vec3f, rise: f32, place: HousePlace, outside: f32) -> Seen {
  let scaled = scaledSpot(spot, vec3f(1.0 / size));
  let colours = WoodPaint(dark, light, ${vec3(W.moss.grey)}, ${vec3(W.moss.paint)}, mix(-2.0, ${f(W.moss.outdoors)}, outside), ${barkHabit('ridged')});
  let wood = livingWood(scaled, colours, Stance(n, across, down, n.y, max(rise, 0.0), size, place.damp, 1.0 - place.open, place.aged));
  return Seen(wood.paint, vec2f(dot(n - wood.normal, across), dot(n - wood.normal, down)), wood.open, rough);
}

fn stonesSeen(made: u32, spot: Spot, dark: vec3f, light: vec3f, laid: vec3f, deep: f32, rough: f32, dice: f32, n: vec3f, place: HousePlace) -> Seen {
  let stone = stoneAt(spot, laid.z, laid.y, deep, dice);
  let thrift = min(thriftOf(pixelOf(spot.across, spot.down)), ${f(W.stones.thriftiest)});
  let skin = thriftily(stone.spot, thrift);
  let whole = thriftily(spot, thrift);
  var grown = Grown(vec3f(1.0), vec2f(0.0));
  if (${matterOf('rubble')}) {
    grown = rubbleGrown(skin, UNTHREADED, place.damp, place.worn, place.aged);
    grown.climbs *= ${f(W.stones.inJoint)};
  } else if (${matterOf('soot')}) {
    grown = sootGrown(whole, UNTHREADED, place.damp, place.worn, place.aged);
  } else {
    grown = cutStoneGrown(skin, UNTHREADED, place.damp, place.worn, place.aged);
  }
  var paint = mix(dark, light, 0.5 + ${f(W.stones.tones)} * (stone.own.w - 0.5) * stone.told) * (1.0 + 0.1 * (stone.own.zyx - 0.5) * vec3f(1.0, 0.3, -1.0));
  var joint = mix(dark, light, 0.5) * 0.5 + 0.5 * min(${vec3(W.stones.mortar)}, 1.4 * light);
  if (stone.gap > 0.004) {
    let mortar = mortarGrown(whole, UNTHREADED, place.damp, place.worn, place.aged);
    joint *= mortar.tone;
    grown.climbs = mix(grown.climbs, mortar.climbs, stone.gap);
  }
  paint = mix(paint * grown.tone, joint, stone.gap);
  paint *= mix(vec3f(1.0), ${vec3(WORKED_STONE_PAINT.aged)}, place.aged) * mix(vec3f(1.0), ${vec3(WORKED_STONE_PAINT.damp)}, place.damp);
  let mossy = smoothstep(${pair(W.stones.moss)}, place.damp + 0.45 * stone.gap + 0.25 * max(n.y, 0.0) + 0.5 * (1.0 - grown.tone.g)) * step(0.001, place.damp);
  paint = mix(paint, ${f(W.stones.mossDark)} * ${vec3(WORKED_STONE_PAINT.moss)} * grown.tone, mossy);
  return Seen(paint, stone.climbs + grown.climbs / thrift, 1.0 - ${f(STONEWORK.joint.dark)} * stone.gap, clamp(rough - 0.25 * place.damp - 0.12 * place.worn, 0.15, 1.0));
}

fn metalSeen(spot: Spot, dark: vec3f, light: vec3f, deep: f32, rough: f32, place: HousePlace) -> Seen {
  let grown = metalGrown(spot, UNTHREADED, place.damp, place.worn, place.aged);
  let eaten = ${f(W.tarnish.share)} * smoothstep(${pair(W.tarnish.from)}, grown.tone.g) * clamp(place.aged + 0.5 * place.damp, 0.0, 1.0);
  let isWarm = smoothstep(1.4, 3.0, light.r / max(light.b, 0.01));
  let film = mix(${vec3(METAL_PAINT.tarnish)}, ${vec3(METAL_PAINT.verdigris)}, ${f(W.tarnish.green)} * isWarm * place.open);
  return Seen(mix(mix(dark, light, 0.5) * grown.tone, film * (${f(W.tarnish.pale)} + light), eaten), grown.climbs * deep, 1.0, clamp(rough + ${f(W.tarnish.rough)} * eaten, 0.03, 1.0));
}

fn wovenSeen(made: u32, spot: Spot, threads: Threads, dark: vec3f, light: vec3f, deep: f32, rough: f32, dice: f32, place: HousePlace) -> Seen {
  var grown = Grown(vec3f(1.0), vec2f(0.0));
  if (${matterOf('weave')}) {
    grown = weaveGrown(spot, threads, place.damp, place.worn, place.aged);
  } else if (${matterOf('pile')}) {
    grown = pileGrown(spot, threads, place.damp, place.worn, place.aged);
  } else if (${matterOf('fleece')}) {
    grown = fleeceGrown(spot, threads, place.damp, place.worn, place.aged);
  } else {
    grown = wickerGrown(spot, threads, place.damp, place.worn, place.aged);
  }
  let paint = mix(dark, light, 0.5 + ${f(W.tones)} * (dice - 0.5)) * grown.tone;
  let faded = mix(paint, dot(paint, vec3f(0.35, 0.45, 0.2)) * ${vec3(W.cloth.fades)}, 0.5 * place.open * place.aged);
  return Seen(faded * (1.0 - ${f(W.cloth.wets)} * place.damp), grown.climbs * deep, clamp(grown.tone.g, 0.35, 1.0), rough);
}

fn smoothSeen(made: u32, spot: Spot, dark: vec3f, light: vec3f, deep: f32, rough: f32, dice: f32, place: HousePlace) -> Seen {
  var grown = Grown(vec3f(1.0), vec2f(0.0));
  if (${matterOf('leather')}) {
    grown = leatherGrown(spot, UNTHREADED, place.damp, place.worn, place.aged);
  } else if (${matterOf('marble')}) {
    grown = marbleGrown(spot, UNTHREADED, place.damp, place.worn, place.aged);
  } else {
    grown = potteryGrown(Spot(spot.at.zyx, spot.across.zyx, spot.down.zyx), UNTHREADED, place.damp, place.worn, place.aged);
  }
  let paint = mix(dark, light, 0.5 + ${f(W.tones)} * (dice - 0.5)) * mix(vec3f(1.0), grown.tone, deep);
  return Seen(paint * (1.0 - ${f(W.hides.wets)} * place.damp), grown.climbs * deep, 1.0, clamp(rough + ${f(W.hides.dulls)} * (place.worn + place.damp), 0.03, 1.0));
}

fn matterSeen(made: u32, lies: Spot, threads: Threads, dark: vec3f, light: vec3f, laid: vec3f, size: f32, deep: f32, rough: f32, dice: f32, n: vec3f, across: vec3f, down: vec3f, rise: f32, place: HousePlace) -> Seen {
  if (${matterOf('timber')}) {
    return timberSeen(lies, dark, light, laid, rough, dice, n, place);
  }
  if (${matterOf('bark')}) {
    return logSeen(lies, dark, light, size, rough, n, across, down, rise, place, select(0.0, 1.0, place.isOut));
  }
  if (made <= ${CHALET_MATTERS.indexOf('soot')}u) {
    return stonesSeen(made, lies, dark, light, laid, deep, rough, dice, n, place);
  }
  var seen = Seen(light, vec2f(0.0), 1.0, rough);
  let thrift = thriftOf(pixelOf(lies.across, lies.down));
  let spot = thriftily(scaledSpot(lies, vec3f(1.0 / size)), thrift);
  if (${matterOf('metal')}) {
    seen = metalSeen(spot, dark, light, deep, rough, place);
  } else if (made <= ${CHALET_MATTERS.indexOf('wicker')}u && made > ${CHALET_MATTERS.indexOf('metal')}u) {
    seen = wovenSeen(made, spot, Threads(threads.across / size, threads.along / size, threads.acrossGoes * thrift / size, threads.alongGoes * thrift / size), dark, light, deep, rough, dice, place);
  } else {
    seen = smoothSeen(made, spot, dark, light, deep, rough, dice, place);
  }
  seen.climbs *= size / thrift;
  return seen;
}
`;
