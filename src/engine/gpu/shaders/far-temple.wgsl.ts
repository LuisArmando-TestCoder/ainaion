/** @central What the small temple of the far caves is made of, told by the place alone: pale stone for the steps, the feet of the columns and the table, red lacquer on the shafts and rafters, jade paint and gold leaf on heads, brackets and beams, a night sky with stars in the dome, glazed tiles on the roofs, and paper windows in the drum with a light behind them. Age lies over all of it as moss on what looks up and as worn lacquer. FAR_TEMPLE_LOOK holds the paints. Under its paints every stuff has the layers of what it is made of: the steps and the table are CUT_STONE_GRAMMAR, the gold leaf METAL_GRAMMAR, and lacquer, jade and glazed tiles the fired skin of POTTERY_GRAMMAR, each worked out only where that stuff is. Light comes from the same deepLit as everywhere in the caves, and each stuff gleams by its own Material. It needs grainAt, deepLit, the materials and a heaped kit around it. */
import { FAR_TEMPLE } from '../../world/roots/far-temple.ts';
import { CUT_STONE_GRAMMAR, layeredWgsl, METAL_GRAMMAR, POTTERY_GRAMMAR } from '../../mappings/textures/index.ts';
import { f, vec3 } from './wgsl-values.ts';

export const FAR_TEMPLE_LOOK = {
  stone: { pale: [0.42, 0.38, 0.31], worn: [0.2, 0.185, 0.155], rough: 0.5, headOn: 0.04 },
  lacquer: { colour: [0.27, 0.03, 0.016], worn: [0.1, 0.045, 0.026], rough: 0.28, headOn: 0.05 },
  jade: { colour: [0.012, 0.1, 0.09], light: [0.06, 0.24, 0.19], rough: 0.34, headOn: 0.05 },
  gold: { colour: [0.46, 0.26, 0.08], rough: 0.3, headOn: 0.62 },
  night: { colour: [0.012, 0.03, 0.12], starCell: 0.17, star: 0.2 },
  tiles: { deep: [0.012, 0.1, 0.11], light: [0.05, 0.26, 0.22], course: 0.3, rough: 0.2, headOn: 0.05 },
  paper: { colour: [0.7, 0.55, 0.36], glow: [0.95, 0.42, 0.11], gain: 0.55 },
  moss: { colour: [0.045, 0.07, 0.02], from: [0.46, 0.78] },
  layers: { thriftiest: 2, aged: 0.5, worn: 0.35, deepens: 1.5 },
  shade: 0.3,
  lampGain: 7,
  bounce: { colour: [1, 0.56, 0.24], gain: 0.42, wide: 3.6 },
} as const;

const T = FAR_TEMPLE;
const L = FAR_TEMPLE_LOOK;
const [lower, upper] = T.roofs;
const MADE_OF = { glazed: [0, 0], stone: [1, 0], metal: [0, 1] } as const;
const stuff = (paint: string, { rough, headOn }: { readonly rough: number; readonly headOn: number }, of: keyof typeof MADE_OF = 'glazed'): string => `TempleStuff(${paint}, vec3f(0.0), Material(${f(rough)}, ${f(headOn)}), vec2f(${MADE_OF[of].map(f).join(', ')}))`;

export const FAR_TEMPLE_WGSL = `
${layeredWgsl('templeCut', CUT_STONE_GRAMMAR)}${layeredWgsl('templeMetal', METAL_GRAMMAR)}${layeredWgsl('templeGlaze', POTTERY_GRAMMAR)}
struct TempleStuff {
  paint: vec3f,
  glow: vec3f,
  made: Material,
  kind: vec2f,
}

const TEMPLE_GOLD = ${stuff(vec3([...L.gold.colour]), L.gold, 'metal')};

fn templeSpot(local: vec3f) -> vec3f {
  return templeTurned(local - ${vec3([T.at[0], T.floor, T.at[1]])});
}

fn templeTurned(off: vec3f) -> vec3f {
  return vec3f(off.x * ${f(T.looks[1])} - off.z * ${f(T.looks[0])}, off.y, off.x * ${f(T.looks[0])} + off.z * ${f(T.looks[1])});
}

fn isTemple(q: vec3f) -> bool {
  let out = max(abs(q.x), abs(q.z));
  return q.y > ${f(-T.sunk)} && q.y < ${f(T.spire.to + 0.1)} && out < select(${f(T.steps[2].half + 0.01)}, ${f(lower.eaves + 0.6)}, q.y > ${f(T.columns.tall)});
}

fn templeStone(q: vec3f) -> TempleStuff {
  let veins = grainAt(q * vec3f(1.3, 3.1, 1.3)) * 0.6 + grainAt(q.zxy * 5.7) * 0.4;
  return ${stuff(`mix(${vec3([...L.stone.worn])}, ${vec3([...L.stone.pale])}, smoothstep(0.25, 0.7, veins))`, L.stone, 'stone')};
}

fn templeLacquer(q: vec3f) -> TempleStuff {
  let worn = smoothstep(0.6, 0.78, grainAt(q * vec3f(2.3, 0.7, 2.3)) * 0.7 + grainAt(q * 7.0) * 0.3);
  return TempleStuff(mix(${vec3([...L.lacquer.colour])}, ${vec3([...L.lacquer.worn])}, worn), vec3f(0.0), Material(mix(${f(L.lacquer.rough)}, 0.6, worn), ${f(L.lacquer.headOn)}), vec2f(0.0));
}

fn templeJade(lightness: f32) -> TempleStuff {
  return ${stuff(`mix(${vec3([...L.jade.colour])}, ${vec3([...L.jade.light])}, lightness)`, L.jade)};
}

fn chosen(under: TempleStuff, over: TempleStuff, share: f32) -> TempleStuff {
  return TempleStuff(mix(under.paint, over.paint, share), mix(under.glow, over.glow, share), Material(mix(under.made.rough, over.made.rough, share), mix(under.made.headOn, over.made.headOn, share)), mix(under.kind, over.kind, share));
}

fn bandAt(at: f32, middle: f32, half: f32, soft: f32) -> f32 {
  return 1.0 - smoothstep(half - soft, half + soft, abs(at - middle));
}

fn templeTable(q: vec3f, n: vec3f, soft: f32) -> TempleStuff {
  let out = max(abs(q.x), abs(q.z));
  let across = min(abs(q.x), abs(q.z));
  let lines = max(max(bandAt(q.y, 0.238, 0.01, soft), bandAt(q.y, 0.533, 0.01, soft)), max(bandAt(q.y, 0.7, 0.012, soft), bandAt(q.y, 0.1, 0.01, soft)));
  let rosette = step(0.586, out) * step(0.25, q.y) * step(q.y, 0.52) * step(across, 0.5);
  let inlay = step(0.8, q.y) * step(0.5, n.y) * max(bandAt(out, 0.62, 0.012, soft), bandAt(length(q.xz), 0.34, 0.01, soft));
  return chosen(templeStone(q * 1.7), TEMPLE_GOLD, max(max(lines, rosette * 0.85), inlay));
}

fn templeColumn(q: vec3f, soft: f32) -> TempleStuff {
  if (q.y < 0.345) {
    return templeStone(q);
  }
  if (q.y < 2.68) {
    let rings = max(bandAt(q.y, 2.635, 0.045, soft), max(bandAt(q.y, 0.375, 0.022, soft), bandAt(q.y, 2.5, 0.012, soft)));
    return chosen(templeLacquer(q), TEMPLE_GOLD, rings);
  }
  let petal = smoothstep(2.72, 2.95, q.y) * step(q.y, 2.955);
  let edge = max(bandAt(q.y, 3.055, 0.038, soft), bandAt(q.y, 2.935, 0.014, soft));
  return chosen(templeJade(petal * 0.8), TEMPLE_GOLD, edge);
}

fn keyPattern(along: f32, up: f32, soft: f32) -> f32 {
  let cell = vec2f(abs(fract(along) - 0.5) * 2.0, up * 2.0 - 1.0);
  let diamond = abs(cell.x) + abs(cell.y);
  return max(bandAt(diamond, 0.78, 0.09, soft), 1.0 - smoothstep(0.24 - soft, 0.24 + soft, diamond));
}

fn templeBeam(q: vec3f, n: vec3f, soft: f32) -> TempleStuff {
  let along = select(q.x, q.z, abs(n.x) > abs(n.z));
  let isFace = step(0.6, max(abs(n.x), abs(n.z)));
  let painted = chosen(templeJade(0.1), TEMPLE_GOLD, keyPattern(along / 0.42, (q.y - 3.24) / 0.17, soft * 5.0) * step(3.24, q.y) * step(q.y, 3.41));
  let edged = chosen(painted, TEMPLE_GOLD, bandAt(q.y, 3.5, 0.045, soft));
  return chosen(templeLacquer(q), edged, isFace);
}

fn templeVault(q: vec3f, n: vec3f, soft: f32) -> TempleStuff {
  let out = max(abs(q.x), abs(q.z));
  let around = length(q.xz);
  if (q.y > 4.42) {
    let cell = floor(q.xz / ${f(L.night.starCell)});
    let own = fract(sin(vec2f(dot(cell, vec2f(127.1, 311.7)), dot(cell, vec2f(269.5, 183.3)))) * 43758.5453);
    let toStar = length(fract(q.xz / ${f(L.night.starCell)}) - 0.3 - 0.4 * own);
    let star = (1.0 - smoothstep(${f(L.night.star * 0.5)}, ${f(L.night.star)} + soft * 4.0, toStar)) * step(0.35, own.x);
    let ribs = bandAt(abs(fract(atan2(q.z, q.x) * ${f(8 / (2 * Math.PI))}) - 0.5), 0.0, 0.012 / max(around, 0.2), soft) * step(0.4, around);
    let sky = TempleStuff(${vec3([...L.night.colour])}, vec3f(0.0), Material(0.5, 0.04), vec2f(0.0));
    return chosen(sky, TEMPLE_GOLD, max(max(star, ribs), 1.0 - smoothstep(0.38, 0.4, around)));
  }
  let across = min(abs(q.x), abs(q.z));
  if (n.y < -0.97) {
    let ledge = select(select(vec2f(2.42, 2.58), vec2f(1.93, 2.22), out < 2.3), vec2f(2.7, 2.92), out > 2.62);
    let up = (out - ledge.x) / (ledge.y - ledge.x);
    let pattern = keyPattern(across / 0.36, up, soft * 5.0) * step(0.0, up) * step(up, 1.0) * step(1.8, out);
    return chosen(templeJade(0.1), TEMPLE_GOLD, pattern);
  }
  return chosen(templeLacquer(q), TEMPLE_GOLD, step(n.y, -0.12));
}

fn templeTiles(q: vec3f, n: vec3f, soft: f32) -> TempleStuff {
  let out = max(abs(q.x), abs(q.z));
  let along = min(abs(q.x), abs(q.z));
  let row = out / ${f(L.tiles.course)};
  let tint = fract(sin(dot(vec2f(floor(row), floor(along / 0.33)), vec2f(12.9898, 78.233))) * 43758.5453);
  let lap = smoothstep(0.0, 0.22 + soft * 3.0, fract(row));
  let glaze = ${stuff(`mix(${vec3([...L.tiles.deep])}, ${vec3([...L.tiles.light])}, tint * 0.6 + 0.3 * grainAt(q * 1.7)) * mix(0.35, 1.0, lap)`, L.tiles)};
  let hip = 1.0 - smoothstep(0.09, 0.12, (out - along) * 0.7071);
  return chosen(glaze, TEMPLE_GOLD, hip * step(${f(lower.from + 0.1)}, q.y) * 0.8);
}

fn templeDrum(q: vec3f, n: vec3f, soft: f32) -> TempleStuff {
  let out = max(abs(q.x), abs(q.z));
  if (q.y > 5.7 && q.y < 6.12) {
    let paper = TempleStuff(${vec3([...L.paper.colour])}, ${vec3([...L.paper.glow])} * ${f(L.paper.gain)} * (0.75 + 0.5 * grainAt(q * 3.0)), Material(0.7, 0.04), vec2f(0.0));
    return chosen(templeLacquer(q), paper, step(out, 1.6805) * step(0.5, max(abs(n.x), abs(n.z))));
  }
  return chosen(templeJade(0.1), TEMPLE_GOLD, max(bandAt(q.y, 5.46, 0.035, soft), max(bandAt(q.y, 5.61, 0.02, soft), bandAt(q.y, 6.2, 0.04, soft))));
}

fn templeStuff(q: vec3f, n: vec3f, soft: f32) -> TempleStuff {
  let out = max(abs(q.x), abs(q.z));
  let around = length(q.xz);
  if (q.y > ${f(T.spire.from)} && around < 0.42) {
    return TEMPLE_GOLD;
  }
  if (around < 0.36 && q.y > 1.7 && q.y < 4.86) {
    return chosen(TEMPLE_GOLD, templeLacquer(q), step(2.29, q.y) * step(q.y, 2.4) * step(0.1, n.y));
  }
  if (q.y < 0.012) {
    return templeStone(q);
  }
  if (out < 0.9 && q.y < 0.95) {
    return templeTable(q, n, soft);
  }
  if (q.y < ${f(T.columns.tall - 0.004)}) {
    return templeColumn(q, soft);
  }
  if (out < 2.99 && n.y < 0.2 && q.y < 5.02) {
    return templeVault(q, n, soft);
  }
  if (out < 3.64 && q.y < 3.6) {
    return templeBeam(q, n, soft);
  }
  if (out < 2.3 && q.y > ${f(T.drum.from)} && q.y < ${f(T.drum.to)}) {
    return templeDrum(q, n, soft);
  }
  let eaves = select(${f(lower.eaves)}, ${f(upper.eaves)}, q.y > ${f(upper.from - 0.05)});
  if (out > eaves - 0.01 && n.y < 0.5) {
    return TEMPLE_GOLD;
  }
  if (n.y > 0.12 && (out > 4.15 || q.y > 3.84)) {
    return templeTiles(q, n, soft);
  }
  if (out < 4.15 && q.y < 3.8) {
    return chosen(templeJade(0.35), TEMPLE_GOLD, step(3.69, q.y) * step(3.9, out));
  }
  return templeLacquer(q);
}

fn templeLayers(lying: Spot, kind: vec2f, damp: f32) -> Grown {
  let still = Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0));
  let glazed = clamp(1.0 - kind.x - kind.y, 0.0, 1.0);
  var tone = vec3f(0.0);
  var climbs = vec2f(0.0);
  if (kind.x > 0.0) {
    let grown = templeCut(lying, still, damp, ${f(L.layers.worn)}, ${f(L.layers.aged)});
    tone += grown.tone * kind.x;
    climbs += grown.climbs * kind.x;
  }
  if (kind.y > 0.0) {
    let grown = templeMetal(lying, still, damp, ${f(L.layers.worn)}, ${f(L.layers.aged)});
    tone += grown.tone * kind.y;
    climbs += grown.climbs * kind.y;
  }
  if (glazed > 0.0) {
    let grown = templeGlaze(lying, still, damp, ${f(L.layers.worn)}, ${f(L.layers.aged)});
    tone += grown.tone * glazed;
    climbs += grown.climbs * glazed;
  }
  return Grown(pow(tone, vec3f(${f(L.layers.deepens)})), climbs);
}

fn templeTurf(q: vec3f, n: vec3f) -> f32 {
  let out = max(abs(q.x), abs(q.z));
  let onFloor = step(abs(q.y), ${f(T.lawn.lies)}) * step(0.9, n.y);
  return onFloor * smoothstep(${f(T.altar.half + T.lawn.roundTable - 0.1)}, ${f(T.altar.half + T.lawn.roundTable + 0.2)}, out) * (1.0 - smoothstep(${f(T.lawn.upTo - 0.2)}, ${f(T.lawn.upTo)}, out));
}

fn templeLit(lying: Spot, q: vec3f, facing: vec3f, open: f32, metresPerPixel: f32) -> vec3f {
  let local = lying.at;
  let flat = normalize(facing);
  let m = vec3f(flat.x * ${f(T.looks[1])} - flat.z * ${f(T.looks[0])}, flat.y, flat.x * ${f(T.looks[0])} + flat.z * ${f(T.looks[1])});
  let stuff = templeStuff(q, m, max(metresPerPixel * 0.7, 0.002));
  let isOutside = step(${f(T.columns.tall)}, q.y) + step(${f(T.columns.row)}, max(abs(q.x), abs(q.z)));
  let damp = grainAt(q * 0.8) * 0.65 + grainAt(q * 3.7) * 0.35;
  let thrift = min(thriftOf(metresPerPixel), ${f(L.layers.thriftiest)});
  let layers = templeLayers(thriftily(Spot(q, templeTurned(lying.across), templeTurned(lying.down)), thrift), stuff.kind, damp);
  let n = tippedBy(layers.climbs / thrift, flat, lying.across, lying.down);
  let turfed = templeTurf(q, m) * smoothstep(0.2, 0.45, damp);
  let moss = max(turfed, smoothstep(${L.moss.from.map(f).join(', ')}, damp + 0.12 * flat.y) * smoothstep(0.25, 0.75, flat.y) * min(isOutside, 1.0));
  let paint = mix(stuff.paint * layers.tone, ${vec3([...L.moss.colour])} * (0.6 + 0.9 * grainAt(q * 9.0)), moss);
  let view = normalize(roots.eye.xyz - local);
  let toLamp = ${vec3([...T.lamp])} - local;
  let lamp = 1.0 / (1.0 + dot(toLamp, toLamp));
  let bounced = ${vec3([...L.bounce.colour])} * ${f(L.bounce.gain)} / (1.0 + dot(toLamp, toLamp) / ${f(L.bounce.wide ** 2)}) * (0.75 - 0.25 * n.y);
  let seen = mix(${f(L.shade)}, 1.0, open);
  let metal = mix(vec3f(1.0), stuff.paint * 1.3, step(0.3, stuff.made.headOn));
  let mirrored = deepLit(local, reflect(-view, n), open, UNSHADED) * glazed(stuff.made, n, view) * 1.2 + ${vec3([...L.bounce.colour])} * ${f(L.lampGain)} * lamp * gleamOf(stuff.made, n, view, normalize(toLamp));
  return paint * (deepLit(local, n, open, UNSHADED) + bounced) * seen + metal * mirrored * (1.0 - moss) * seen + stuff.glow * (1.0 - moss);
}
`;
