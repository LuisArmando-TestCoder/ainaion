/** @central How an airship looks: veined white marble mended with gold, gilt, stucco, honed floors inlaid with brass, mosaic, bare girders and a hull of pearl whose windows are mirrors from outside and open air from within. What the parts and the floors are made of comes from the shared faces of `partCoatWgsl`, each with its colour, metal, lean and roughness; a floor is honed stone with a soft sheen and no mirror. Everything else is reckoned in the space of the ship from its plan and nothing of the light is baked: the sun is sent back through the shell to the window it came by and through the arches of the storey, so its patches lie true on every floor at every hour, and a mirror asks the same plan what it would see. The palace keeps its own day: once the real sun sinks, its light is handed over to a sun of its own that never moves (`ownDay`), so hull and halls stand in daylight at every hour, while the sky, the land and what the mirrors show of them follow the real one. A bright mist lies in the hull and the gondola: whoever stands in them sees what is far fade into light (`misted`), brightest along the ship, and what it has swallowed is not reckoned at all. Glass, sheer cloth, water, shafts of light and the billows on the water are drawn by `veilFragment` once the rest stands. */
import { add, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { LIT_WINDOWS_WGSL, MATERIALS_WGSL, STILL_WATER_WGSL, STILL_WATERS, stillWater, wornWaterWgsl } from '../../techniques/index.ts';
import { type Airship, AIRSHIP_FINISHES, AIRSHIP_MIST, type AirshipFinish, airshipSpaceWgsl, liftPlan } from '../../world/airship/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { chaletOutdoors } from './chalet-outdoors.wgsl.ts';
import { PART_PAINTS } from './part-bake.wgsl.ts';
import { partCoatWgsl, partWgsl } from './part-coat.wgsl.ts';
import { FLOWER_PART } from '../../mesh/flower-mesh.ts';
import { FLOWER_SKIN_WGSL } from './flower-body.wgsl.ts';
import { ROCK_PLACEMENT_WGSL } from './rock.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const AIRSHIP_LOOK = {
  paints: { white: PART_PAINTS.white, vein: PART_PAINTS.vein, gold: PART_PAINTS.gold, red: [0.36, 0.022, 0.03], pale: PART_PAINTS.pale, pearl: [0.8, 0.79, 0.77], stone: [0.62, 0.59, 0.53], enamel: [0.012, 0.04, 0.13] },
  ownDay: { stands: [0.35, 0.8, 0.5], handsOver: [-0.02, 0.25], sky: [0.3, 0.36, 0.5], throughGlass: 1.6 },
  shell: { glows: 0.17, softens: 0.0007 },
  fill: { hold: 0.85, gondola: 1.15, terrace: 1.05, bounce: 0.2 },
  lamps: { hangs: 26, power: 900, near: 14, warm: [1, 0.7, 0.42] },
  cracks: { kept: [2, 6], hull: 0.0095, hullWide: 0.55 },
  shafts: { long: 95, falls: 170, gain: 0.05 },
  mist: { light: 0.9, aside: 0.66, below: 0.78, sunward: 0.35, white: [1, 1, 0.965], cool: [0.93, 0.95, 1], halo: [0.94, 1, 0.92], drifts: 0.5 },
  curtain: { sways: 0.35 },
  petal: { long: 0.38, wide: 0.34 },
} as const;

const L = AIRSHIP_LOOK;
const P = L.paints;
const M = AIRSHIP_MIST;
const is = (...finishes: readonly AirshipFinish[]): string => `(${finishes.map((finish) => `made == ${AIRSHIP_FINISHES.indexOf(finish)}u`).join(' || ')})`;

const hallsWgsl = ({ wish: { halls, storey, bay, deck, gondola } }: Airship): string => {
  const row = ({ floor, nave, arch }: (typeof halls)[keyof typeof halls], edge: number, tall: number): string => `Hall(${[floor, nave, arch.opens, arch.spring, arch.crown, arch.every, edge, tall].map(f).join(', ')})`;
  return `
struct Hall {
  ground: f32,
  nave: f32,
  opens: f32,
  spring: f32,
  crown: f32,
  every: f32,
  edge: f32,
  tall: f32,
}

const BAY = ${f(bay)};
const TERRACE = ${f(halls.terrace.floor)};
const GONDOLA_ROOF = ${f(halls.arcade.floor + storey + 3)};

fn hallAt(y: f32) -> Hall {
  if (y > ${f(halls.terrace.floor - 2)}) {
    return ${row(halls.terrace, deck, 240)};
  }
  if (y > ${f(halls.gallery.floor - 2)}) {
    return ${row(halls.gallery, deck, storey)};
  }
  if (y > GONDOLA_ROOF) {
    return ${row(halls.throne, deck, storey)};
  }
  return ${row(halls.arcade, gondola.sides[0] + 4, storey)};
}
`;
};

const ownSunOf = ({ ahead, up, aside }: Airship): Vec3 => {
  const [along, over, across] = L.ownDay.stands;
  return normalize(add(add(scale(ahead, along), scale(up, over)), scale(aside, across)));
};

const lightWgsl = (ship: Airship, { bay, halls: { arcade } } = ship.wish): string => `
const OWN_SUN = ${vec3([...ownSunOf(ship)])};

fn outdoorShare() -> f32 {
  return smoothstep(${f(L.ownDay.handsOver[0])}, ${f(L.ownDay.handsOver[1])}, dot(${vec3([...ship.up])}, frame.sun.xyz));
}

fn keptSun() -> vec3f {
  return normalize(mix(OWN_SUN, frame.sun.xyz, outdoorShare()));
}

fn rawSun(world: vec3f, sun: vec3f) -> vec3f {
  return SUN_COLOR * frame.sun.w * lightAt(world, sun);
}

fn archOpen(hall: Hall, x: f32, y: f32) -> f32 {
  let along = abs(x - (floor(x / hall.every) + 0.5) * hall.every) / hall.opens;
  let over = max(y - hall.spring, 0.0) / hall.crown;
  return (1.0 - smoothstep(0.96, 1.02, length(vec2f(along, over)))) * step(0.0, y);
}

fn storeyLets(hall: Hall, q: vec3f, sun: vec3f) -> f32 {
  if (hall.ground >= TERRACE) {
    return 1.0;
  }
  let side = select(-1.0, 1.0, sun.z > 0.0);
  let slant = max(abs(sun.z), 1e-3);
  var lets = 1.0;
  let toNave = (hall.nave - side * q.z) / slant;
  if (toNave > 0.0) {
    let there = q + sun * toNave;
    lets = archOpen(hall, there.x, there.y - hall.ground);
  }
  let toEdge = (hall.edge - side * q.z) / slant;
  if (toEdge > 0.0) {
    let high = q.y + sun.y * toEdge - hall.ground;
    lets *= (1.0 - smoothstep(hall.tall - 1.5, hall.tall, high)) * smoothstep(-0.5, 0.5, high);
  }
  return lets;
}

fn shellLets(q: vec3f, sun: vec3f) -> f32 {
  let size = vec2f(${f(ship.wish.hull.over)}, ${f(ship.wish.hull.aside)}) * max(hullShare(q.x), 1e-3);
  let o = vec2f(q.y - hullAxis(q.x), q.z) / size;
  let w = sun.yz / size;
  let a = max(dot(w, w), 1e-9);
  let b = dot(o, w);
  let far = (sqrt(max(b * b - a * (dot(o, o) - 1.0), 0.0)) - b) / a;
  let met = q + sun * far;
  let soft = 0.02 + ${f(L.shell.softens)} * min(far, 400.0);
  return mix(${f(L.shell.glows)}, 1.0, 1.0 - smoothstep(1.0 - soft, 1.0 + soft, windowGauge(met)));
}

fn isHeld(q: vec3f) -> bool {
  return q.y > GONDOLA_ROOF && hullGauge(q) < 0.997;
}

fn isInGondola(q: vec3f) -> bool {
  return q.y < GONDOLA_ROOF && q.y > ${f(ship.wish.halls.arcade.floor - 0.5)} && q.x > ${f(ship.wish.halls.arcade.bays[0] * ship.wish.bay)};
}

fn sunReaches(q: vec3f, world: vec3f, sun: vec3f) -> f32 {
  if (isHeld(q)) {
    return shellLets(q, sun) * storeyLets(hallAt(q.y), q, sun);
  }
  if (isInGondola(q)) {
    return storeyLets(hallAt(q.y), q, sun) * hullLeaves(world, keptSun());
  }
  return hullLeaves(world, keptSun());
}

fn lampsOver(q: vec3f, n: vec3f, kindled: f32) -> vec3f {
  let hall = hallAt(q.y);
  let isOpen = hall.ground >= TERRACE;
  let lamp = vec3f((floor(q.x / BAY) + select(0.5, 0.96, isOpen)) * BAY, hall.ground + select(${f(L.lamps.hangs)}, 7.0, isOpen), select(0.0, sign(q.z) * 52.0, isOpen));
  let way = lamp - q;
  let square = dot(way, way);
  let faces = 0.35 + 0.65 * max(dot(n, way) / sqrt(square + 1e-3), 0.0);
  return ${vec3(L.lamps.warm)} * flameReaches(${f(L.lamps.power)} * faces, square, ${f(L.lamps.near)}) * (0.12 + 0.88 * kindled) * select(1.0, 0.3, isOpen);
}

struct Around {
  toSun: vec3f,
  day: vec3f,
  sun: vec3f,
  kindled: f32,
  elevation: f32,
}

fn aroundAt(world: vec3f) -> Around {
  let up = normalize(world);
  let toSun = keptSun();
  let elevation = dot(up, toSun);
  let day = mix(${vec3(L.ownDay.sky)}, skyFacing(up, up, frame.sun.xyz), outdoorShare());
  return Around(toSun, day, rawSun(world, toSun), lampsKindled(elevation), elevation);
}

fn fillAt(q: vec3f, n: vec3f, around: Around) -> vec3f {
  let hall = hallAt(q.y);
  let glow = around.sun * max(around.elevation, 0.0);
  if (!isHeld(q) && !isInGondola(q)) {
    return around.day * (0.55 + 0.45 * n.y) + glow * 0.16 * (0.5 - 0.5 * n.y);
  }
  let isAiry = hall.ground >= TERRACE;
  let high = clamp((q.y - hall.ground) / hall.tall, 0.0, 1.0);
  let aside = smoothstep(0.0, hall.edge, abs(q.z));
  let share = select(mix(${f(L.fill.hold * 0.62)}, ${f(L.fill.hold)}, aside) * mix(1.0, 0.72, high), ${f(L.fill.terrace)}, isAiry) * select(1.0, ${f(L.fill.gondola)}, isInGondola(q));
  let turned = 0.78 + 0.22 * abs(n.z) + select(0.0, 0.18 * n.y, isAiry);
  return (around.day * 0.8 + glow * (${f(L.shell.glows)} + ${f(L.fill.bounce)} * (0.6 - 0.4 * n.y)) * vec3f(1.0, 0.95, 0.87)) * share * turned;
}

fn holdsMist(q: vec3f) -> bool {
  return isHeld(q) || isInGondola(q);
}

fn mistGathers(eye: vec3f) -> f32 {
  let fromEnds = min(eye.x - ${f(arcade.bays[0] * bay)}, ${f(arcade.bays[1] * bay)} - eye.x);
  return select(smoothstep(0.0, ${f(M.gathers)}, fromEnds), 1.0, isHeld(eye));
}

fn mistAt(q: vec3f, eye: vec3f) -> f32 {
  let isBeyondTheShell = q.y > GONDOLA_ROOF && hullGauge(q) > 1.01;
  if (isBeyondTheShell || !holdsMist(eye)) {
    return 0.0;
  }
  let far = distance(q, eye);
  let way = (q - eye) / max(far, 1e-3);
  let drift = vec3f(${f(L.mist.drifts)} * secondsNow(), 0.0, 0.2 * secondsNow());
  let wisps = gradientNoise3((eye + way * min(far * 0.6, 40.0) + drift) * 0.045, 951u) + gradientNoise3((eye + way * min(far * 0.7, 140.0) - drift) * 0.017, 952u);
  let ground = hallAt(eye.y).ground;
  let high = max(vec2f(eye.y, q.y) - ground, vec2f(0.0)) / ${f(M.over)};
  let apart = high.y - high.x;
  let pooled = select((exp(-high.x) - exp(-high.y)) / apart, exp(-high.x), abs(apart) < 1e-2);
  let deep = far * (${f(M.thickens)} * (1.0 + ${f(M.wisps)} * wisps) + ${f(M.pools)} * pooled * (1.0 + wisps));
  let share = 1.0 - exp(-pow(max(deep, 0.0), ${f(M.curve)}));
  return mix(share, 1.0, smoothstep(${f(M.reach * M.whole[0])}, ${f(M.reach * M.whole[1])}, far)) * mistGathers(eye);
}

fn mistSeen(way: vec3f, around: Around) -> vec3f {
  let along = pow(abs(way.x), 5.0);
  let sunward = pow(max(dot(way, aboardWay(0.0, around.toSun)), 0.0), 4.0);
  let shines = dot(around.sun * 0.55 + around.day, vec3f(0.2126, 0.7152, 0.0722)) * ${f(L.mist.light)};
  let glow = mix(${f(L.mist.aside)}, 1.0, along) * mix(1.0, ${f(L.mist.below)}, clamp(-way.y * 2.0, 0.0, 1.0)) + ${f(L.mist.sunward)} * sunward;
  let tint = mix(mix(${vec3(L.mist.cool)}, ${vec3(L.mist.halo)}, smoothstep(0.05, 0.45, along)), ${vec3(L.mist.white)}, smoothstep(0.4, 0.9, along));
  return tint * shines * glow;
}

fn hallSeen(q: vec3f, way: vec3f, around: Around) -> vec3f {
  let hall = hallAt(q.y);
  let sky = skyAmbient(ashoreWay(q.x, way), frame.sun.xyz) * 1.25;
  let isRoom = isHeld(q) || isInGondola(q);
  if (!isRoom) {
    return sky;
  }
  let side = select(-1.0, 1.0, way.z > 0.0);
  let toWall = (hall.nave - side * q.z) / max(abs(way.z), 1e-3);
  let toRoof = (hall.ground + hall.tall - 4.0 - q.y) / max(way.y, 1e-3);
  let away = max(min(toWall, toRoof), 0.0);
  let swallows = 1.0 - exp(-pow(away * ${f(M.thickens)}, ${f(M.curve)}));
  let mist = mistSeen(way, around);
  let there = q + way * away;
  let lit = fillAt(there, -way, around) + lampsOver(there, -way, around.kindled);
  let lamp = vec3f((floor(there.x / BAY) + 0.5) * BAY, hall.ground + ${f(L.lamps.hangs)}, 0.0) - q;
  let nearLamp = length(lamp - way * dot(lamp, way));
  let shine = ${vec3(L.lamps.warm)} * (0.35 + 2.4 * around.kindled) * smoothstep(5.0, 0.5, nearLamp) * step(0.0, dot(lamp, way));
  if (toWall < toRoof) {
    let open = select(archOpen(hall, there.x, there.y - hall.ground), 0.85, toWall <= 0.0);
    let gilt = smoothstep(0.7, 0.0, abs(there.y - hall.ground - hall.spring));
    return mix(mix(mix(${vec3(P.white)}, ${vec3(P.gold)}, gilt) * lit, sky + around.sun * ${f(L.shell.glows * 0.5)}, open) + shine, mist, swallows);
  }
  let cell = abs(fract(there.xz / 6.0) - 0.5);
  let beam = smoothstep(0.36, 0.44, max(cell.x, cell.y));
  return mix(mix(${vec3(P.white)}, ${vec3(P.gold)}, beam) * lit + shine, mist, swallows);
}
`;

export const SPUN_WGSL = `
fn spun(v: vec3f, turn: f32, leans: f32) -> vec3f {
  let r = vec3f(v.x, v.y * cos(turn) - v.z * sin(turn), v.y * sin(turn) + v.z * cos(turn));
  return vec3f(r.x * cos(leans) - r.y * sin(leans), r.x * sin(leans) + r.y * cos(leans), r.z);
}

`;

const FINISH_WGSL = `
struct Made {
  paint: vec3f,
  metal: f32,
  rough: f32,
  headOn: f32,
  normal: vec3f,
  shines: vec3f,
  mirrors: f32,
  open: f32,
  sheer: f32,
}

fn drawnLine(away: f32, wide: f32, foot: f32) -> f32 {
  return (1.0 - smoothstep(wide, wide + max(foot, 1e-4), abs(away))) * clamp(wide * 3.0 / max(foot, 1e-4), 0.0, 1.0);
}

fn mendedMarble(q: vec3f, foot: f32, n: vec3f, dice: f32, apart: f32, wide: f32) -> Made {
  let kept = 1.0 - smoothstep(${f(L.cracks.kept[0])}, ${f(L.cracks.kept[1])}, foot);
  if (kept <= 0.0) {
    return plainMade(${vec3(P.white)}, 0.24, n);
  }
  let spot = q + vec3f(dice * 40.0, 0.0, dice * 23.0);
  let sway = vec3f(gradientNoise3(spot * 0.19, 911u), gradientNoise3(spot * 0.19 + 31.0, 912u), gradientNoise3(spot.zxy * 0.19, 913u));
  let veins = 1.0 - smoothstep(0.0, 0.07 + foot * 0.2, abs(gradientNoise3(spot * 0.13 + sway * 1.3, 914u)));
  let cloudy = 0.5 + 0.5 * gradientNoise3(spot * 0.07 + sway * 0.6, 915u);
  let seam = abs(gradientNoise3(spot * apart + sway * 0.42, 916u)) / (apart * 1.3);
  let branch = abs(gradientNoise3(spot.yzx * apart * 2.1 + sway * 0.5, 917u)) / (apart * 2.7);
  let broken = smoothstep(-0.05, 0.12, gradientNoise3(spot * apart * 0.45, 918u));
  let gold = max(drawnLine(seam, wide, foot) * broken, drawnLine(branch, wide * 0.6, foot) * broken * smoothstep(0.9 / apart * 0.35, 0.0, seam)) * kept;
  let paint = mix(${vec3(P.white)}, ${vec3(P.vein)}, (0.42 * veins * cloudy + 0.1 * cloudy) * kept);
  return Made(mix(paint, ${vec3(P.gold)}, gold), gold, mix(0.24, 0.2, gold), 0.045, n, vec3f(0.0), 0.0, 1.0, 0.0);
}

fn madeOf(coat: Coat, n: vec3f) -> Made {
  return Made(coat.paint, coat.metal, roughOf(coat), mix(0.04, 0.6, coat.metal), leant(n, coat), vec3f(0.0), 0.0, opennessOf(coat), 0.0);
}

fn veinedStone() -> Coat {
  return finedBy(mendedOn(), ${partWgsl('honed')});
}

fn grained(under: Made, n: vec3f) -> Made {
  let coat = finedBy(Coat(under.paint, under.metal, vec2f(0.0), 1.0, under.rough), ${partWgsl('honed')});
  var made = under;
  made.paint = coat.paint;
  made.rough = roughOf(coat);
  made.normal = leant(n, coat);
  return made;
}

fn plainMade(paint: vec3f, rough: f32, n: vec3f) -> Made {
  return Made(paint, 0.0, rough, 0.04, n, vec3f(0.0), 0.0, 1.0, 0.0);
}

fn petalsAt(p: vec2f, many: f32) -> f32 {
  let turn = atan2(p.y, p.x);
  return length(p) / (0.62 + 0.38 * abs(cos(turn * many * 0.5)));
}

fn pavedFloor(q: vec3f, foot: f32, n: vec3f) -> Made {
  let stone = finedBy(laidOver(faceOn(${partWgsl('inlay')}), mendedOn(), 0.8), ${partWgsl('honed')});
  var made = madeOf(stone, n);
  let bayAt = vec2f(q.x - (floor(q.x / BAY) + 0.5) * BAY, q.z);
  let rose = petalsAt(bayAt, 12.0);
  let inRose = 1.0 - smoothstep(14.0, 14.0 + foot, length(bayAt));
  let darker = step(rose, 9.0) * (0.35 + 0.4 * step(4.5, rose)) * inRose * (1.0 - made.metal);
  let ring = max(max(drawnLine(length(bayAt) - 14.0, 0.09, foot), drawnLine(length(bayAt) - 12.6, 0.05, foot)), drawnLine(rose - 9.0, 0.05, foot) * inRose);
  let brass = max(ring, max(drawnLine(abs(q.z) - 27.0, 0.12, foot), drawnLine(abs(q.z) - 25.8, 0.05, foot)));
  made.paint = mix(made.paint * mix(vec3f(1.0), vec3f(0.55, 0.6, 0.66), darker), ${vec3(P.gold)}, brass);
  made.metal = max(made.metal, brass * 0.9);
  made.headOn = mix(0.04, 0.6, made.metal);
  return made;
}

fn mosaicFloor(n: vec3f) -> Made {
  return madeOf(finedBy(faceOn(${partWgsl('mosaic')}), ${partWgsl('honed')}), n);
}

fn orbitLines(on: vec2f, foot: f32) -> f32 {
  var gold = 0.0;
  for (var i = 0; i < 9; i++) {
    let step_ = f32(i);
    let middle = vec2f(6.0 * sin(step_ * 2.1), -7.0 * cos(step_ * 1.7));
    let reach = 68.0 + step_ * 9.0 + 3.0 * sin(step_ * 4.7);
    let away = on - middle;
    let turn = step_ * 2.39996 + 0.4;
    let body = middle + vec2f(cos(turn), sin(turn)) * reach;
    let size = 2.4 + 1.8 * abs(sin(step_ * 3.1));
    let toBody = length(on - body);
    gold = max(gold, max(drawnLine(length(away) - reach, 0.16 + 0.1 * sin(step_), foot) * step(size, toBody), drawnLine(toBody - size, 0.24, foot)));
  }
  return gold;
}

fn starDome(on: vec2f, foot: f32, n: vec3f) -> Made {
  let wedge = abs(fract(on.x * 12.0) - 0.5);
  if (on.y < 0.0) {
    let lace = sin(on.x * 754.0) * sin(on.y * 47.0);
    var skirt = plainMade(${vec3(P.white)} * (0.9 + 0.1 * smoothstep(-0.2, 0.2, lace)), 0.5, n);
    let edge = smoothstep(-1.12, -1.03, on.y);
    skirt.paint = mix(skirt.paint, ${vec3(P.gold)}, edge * 0.8);
    skirt.metal = edge * 0.8;
    return skirt;
  }
  let rib = max(drawnLine((0.5 - wedge) * (1.0 - on.y * 0.9), 0.035, foot * 0.01), drawnLine(wedge * (1.0 - on.y) - 0.18 * (0.5 + 0.5 * cos(on.y * 25.0)) * (1.0 - on.y), 0.012, foot * 0.01));
  let star = smoothstep(0.7, 0.74, on.y + 0.16 * (0.5 - wedge));
  let panes = mix(vec3f(0.12, 0.42, 0.5), vec3f(0.62, 0.16, 0.24), step(0.5, fract(on.x * 6.0)));
  let lattice = 0.93 + 0.07 * sin(on.x * 302.0) * sin(on.y * 60.0);
  let base = mix(${vec3(P.white)} * lattice, mix(${vec3(P.pale)}, vec3f(0.85, 0.72, 0.5), step(0.25, wedge)), smoothstep(0.42, 0.45, on.y) * (1.0 - smoothstep(0.55, 0.58, on.y)) * 0.8);
  var made = plainMade(mix(base, panes, star), 0.4, n);
  made.shines = panes * star * 0.5;
  made.paint = mix(made.paint, ${vec3(P.gold)}, rib);
  made.metal = rib;
  return made;
}

fn frescoed(q: vec3f, on: vec2f, foot: f32, n: vec3f) -> Made {
  let cells = on * vec2f(4.0, 7.0);
  let cell = abs(fract(cells) - 0.5) * 2.0;
  let frame_ = max(cell.x, cell.y);
  let rose = petalsAt((fract(cells) - 0.5) * 2.0, 8.0);
  let oval = length(on * vec2f(1.45, 1.7));
  let gold = max(smoothstep(0.8, 0.84, frame_) * (1.0 - smoothstep(0.92, 0.95, frame_)), 1.0 - smoothstep(0.32, 0.36, rose));
  let deepens = mix(0.72, 1.0, smoothstep(0.74, 0.84, frame_));
  let billows = smoothstep(-0.15, 0.4, gradientNoise3(vec3f(on * vec2f(5.0, 6.0), 3.0), 931u) + 0.5 * gradientNoise3(vec3f(on * vec2f(13.0, 15.0), 5.0), 932u));
  let heaven = mix(vec3f(0.42, 0.62, 0.78), vec3f(0.95, 0.8, 0.66), billows) + vec3f(0.5, 0.36, 0.16) * smoothstep(0.6, 0.0, oval);
  let ring = smoothstep(0.93, 0.96, oval) * (1.0 - smoothstep(1.04, 1.07, oval));
  let painted = 1.0 - smoothstep(0.93, 0.96, oval);
  var made = plainMade(mix(${vec3(P.white)} * deepens, heaven, painted), 0.45, n);
  let gilt = max(ring, gold * (1.0 - smoothstep(1.0, 1.05, 2.0 - oval)));
  made.paint = mix(made.paint, ${vec3(P.gold)}, gilt);
  made.metal = gilt;
  made.shines = heaven * painted * 0.1;
  return made;
}

fn ribbedVault(on: vec2f, foot: f32, n: vec3f) -> Made {
  let cross_ = abs(abs(on.x) - abs(on.y));
  let ends = 1.0 - max(abs(on.x), abs(on.y));
  let tierceron = abs(abs(on.x) - abs(on.y) * 0.5) * step(abs(on.x), abs(on.y));
  let gold = max(max(1.0 - smoothstep(0.022, 0.026, cross_), 1.0 - smoothstep(0.03, 0.034, ends)), max(1.0 - smoothstep(0.012, 0.015, tierceron), 1.0 - smoothstep(0.02, 0.024, abs(length(on) - 0.22))));
  let leaves = 0.93 + 0.07 * sin(on.x * 61.0 + 3.0 * sin(on.y * 23.0)) * sin(on.y * 57.0);
  let boss = 1.0 - smoothstep(0.1, 0.11, petalsAt(on, 8.0));
  var made = plainMade(${vec3(P.white)} * leaves, 0.42, n);
  made.paint = mix(made.paint, ${vec3(P.gold)}, max(gold, boss));
  made.metal = max(gold, boss);
  return made;
}

fn runner(q: vec3f, dice: f32, n: vec3f) -> Made {
  let across = abs(q.z - round(q.z / 156.0) * 156.0);
  let side = min(across, abs(abs(q.z) - 78.0));
  let bloom_ = sin(q.x * 3.1 + 2.0 * sin(side * 2.4)) * sin(side * 4.3);
  let border = smoothstep(2.35, 2.4, side) * (1.0 - smoothstep(2.62, 2.66, side));
  let paint = mix(${vec3(P.red)} * (0.8 + 0.5 * smoothstep(0.1, 0.4, bloom_)), ${vec3(P.gold)} * 0.62, max(border, smoothstep(0.62, 0.72, bloom_) * 0.6));
  return madeOf(finedBy(Coat(paint, 0.0, vec2f(0.0), 0.5, 0.86), ${partWgsl('pile')}), n);
}

fn pearlHull(q: vec3f, on: vec2f, foot: f32, n: vec3f, isWithin: bool, gauge: f32) -> Made {
  var made = mendedMarble(q, foot, n, 0.0, ${f(L.cracks.hull)}, ${f(L.cracks.hullWide)});
  made.paint = mix(mix(${vec3(P.pearl)}, made.paint, 0.35), ${vec3(P.gold)}, made.metal);
  let girth = 340.0 * 6.2831853 * max(hullShare(q.x), 0.05);
  let panels = max(drawnLine((fract(q.x / 96.0) - 0.5) * 96.0, 0.14, foot), drawnLine((fract(on.y * 14.0) - 0.5) * girth / 14.0, 0.14, foot));
  made.paint *= 1.0 - 0.6 * panels * (1.0 - made.metal);
  made.rough = select(0.3, 0.6, isWithin);
  let rim = smoothstep(1.0 + ${f(1.3)} * 0.09, 1.09, gauge) * step(1.0, gauge);
  made.paint = mix(made.paint, ${vec3(P.gold)}, rim);
  made.metal = max(made.metal * select(1.0, 0.4, isWithin), rim);
  return made;
}
`;

const JOINED = `select(1.0, 0.0, ${is('floor', 'mosaic', 'stucco', 'carpet')})`;

const madeWgsl = `
${FLOWER_SKIN_WGSL}
struct PetalLies {
  sheet: Sheet,
  across: vec3f,
  down: vec3f,
}

var<private> petalLies: PetalLies;

fn layPetal(on: vec2f, local: vec3f, chance: f32) {
  let size = vec2f(${f(L.petal.long)}, ${f(L.petal.wide)});
  petalLies = PetalLies(sheetOf(vec2f(0.5 * on.y, on.x) * size.yx, size, chance, 1.0), dpdx(local), dpdy(local));
}

fn madeAt(in: Aboard, made: u32, n: vec3f, foot: f32, gauge: f32) -> Made {
  let q = in.local;
  if ${is('gilt')} {
    return madeOf(faceOn(${partWgsl('gilt')}), n);
  }
  if (${is('floor')} && n.y > 0.5) {
    return pavedFloor(q, foot, n);
  }
  if (${is('mosaic')} && n.y > 0.5) {
    return mosaicFloor(n);
  }
  if ${is('hull')} {
    return pearlHull(q, in.on, foot, n, in.eye.w > 0.5, gauge);
  }
  if ${is('coffers')} {
    return grained(frescoed(q, in.on, foot, n), n);
  }
  if ${is('ribs')} {
    return grained(ribbedVault(in.on, foot, n), n);
  }
  if ${is('dome')} {
    return grained(starDome(in.on, foot, n), n);
  }
  if ${is('carpet')} {
    return runner(q, in.dice, n);
  }
  if ${is('enamel')} {
    return plainMade(${vec3(P.enamel)}, 0.22, n);
  }
  if ${is('stucco')} {
    return madeOf(finedBy(faceOn(${partWgsl('stucco')}), ${partWgsl('honed')}), n);
  }
  if ${is('orbits')} {
    let carved = orbitLines(in.on, foot);
    var wall = plainMade(${vec3(P.white)} * (0.62 + 0.1 * gradientNoise3(q * 0.06, 941u) + 0.06 * gradientNoise3(q * 0.4, 942u)), 0.38, n);
    wall.paint = mix(wall.paint, ${vec3(P.gold)}, carved);
    wall.metal = carved;
    wall.shines = ${vec3(P.gold)} * carved * 0.12;
    return grained(wall, n);
  }
  if ${is('lattice')} {
    return madeOf(faceOn(${partWgsl('steel')}), n);
  }
  if ${is('blossom')} {
    let isLeaf = in.dice > 0.8;
    let blush = mix(vec3f(0.92, 0.9, 0.86), vec3f(0.9, 0.56, 0.6), smoothstep(0.3, 0.75, in.dice) * (1.0 - 0.5 * in.on.x));
    let petal = mix(vec3f(0.85, 0.74, 0.42), blush, smoothstep(0.05, 0.3, in.on.x));
    let skin = flowerGrown(select(${f(FLOWER_PART.petal)}, ${f(FLOWER_PART.leaf)}, isLeaf), petalLies.sheet);
    let lies = flowerNormal(skin, n, petalLies.across, petalLies.down);
    var flower = plainMade(skin.tone * select(petal, vec3f(0.09, 0.17, 0.06) * (0.7 + 0.6 * in.on.x), isLeaf), 0.7, lies);
    flower.sheer = 1.0;
    return flower;
  }
  if ${is('crystal')} {
    let cell = floor(vec2f(in.on.x * 5.0, in.on.y * 9.0));
    let fire = fract(sin(dot(cell, vec2f(41.3, 289.1)) + dot(normalize(in.eye.xyz - q), vec3f(37.0, 59.0, 83.0))) * 91.7);
    let hue = 0.5 + 0.5 * cos(6.2831853 * (fire + vec3f(0.0, 0.33, 0.67)));
    return Made(vec3f(0.75), 0.4, 0.08, 0.3, n, (0.25 + 1.6 * hue * smoothstep(0.86, 1.0, fire)) * ${vec3(L.lamps.warm)}, 0.4, 1.0, 0.0);
  }
  if ${is('smooth')} {
    let joints = max(drawnLine((fract(q.x / 24.0) - 0.5) * 24.0, 0.05, foot), drawnLine((fract(q.z / 18.0) - 0.5) * 18.0, 0.05, foot));
    return grained(plainMade(${vec3(P.white)} * (0.96 - 0.5 * joints), 0.4, n), n);
  }
  if ${is('linen')} {
    let folds = gradientNoise3(q * vec3f(1.9, 1.9, 1.1), 961u) + 0.5 * gradientNoise3(q * 4.6, 962u);
    return madeOf(finedBy(Coat(vec3f(0.9, 0.89, 0.87) * (0.9 + 0.14 * folds), 0.0, vec2f(0.0), 1.0, 0.86), ${partWgsl('pile')}), normalize(n + vec3f(folds, 0.0, -folds) * 0.3));
  }
  if ${is('pearl', 'blade')} {
    var shell = plainMade(${vec3(P.pearl)}, 0.26, n);
    shell.mirrors = 0.2;
    return shell;
  }
  let mended = madeOf(veinedStone(), n);
  if ${is('fluted')} {
    let turn = fract(atan2(n.z, n.x) * 3.8197186) - 0.5;
    let near = 1.0 - smoothstep(0.1, 0.35, foot);
    let around = normalize(vec3f(-n.z, 1e-4, n.x));
    var column = mended;
    column.normal = normalize(mended.normal + around * sin(turn * 6.2831853) * 0.75 * near);
    column.paint *= 1.0 - 0.3 * near * smoothstep(0.25, 0.0, abs(abs(turn) - 0.5));
    return column;
  }
  if ${is('ring')} {
    let worn = gradientNoise3(q * 0.55, 951u) + 0.5 * gradientNoise3(q * 1.7, 952u);
    var stone = mended;
    stone.paint = mix(mix(stone.paint, ${vec3(P.stone)}, smoothstep(-0.1, 0.35, worn)), ${vec3(P.gold)}, stone.metal);
    stone.rough = 0.6;
    return stone;
  }
  return mended;
}
`;

export function airshipWgsl(plan: PlanetPlan, ship: Airship): string {
  const { wish } = ship;
  return `
${chaletOutdoors(plan).wgsl}
${ROCK_PLACEMENT_WGSL}
${MATERIALS_WGSL}
${LIT_WINDOWS_WGSL}
${wornWaterWgsl('lagoon', { lies: 'level', measures: false, focuses: { Bed: 0.15 } })}
${STILL_WATER_WGSL}
const LAGOON = ${stillWater(STILL_WATERS.lagoon)};
@group(1) @binding(0) var<storage, read> works: array<RockInstance>;
${partCoatWgsl(1, 1)}
${airshipSpaceWgsl(ship)}${hallsWgsl(ship)}${lightWgsl(ship)}${FINISH_WGSL}
struct Aboard {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) normal: vec3f,
  @location(3) on: vec2f,
  @location(4) @interpolate(flat) made: f32,
  @location(5) @interpolate(flat) dice: f32,
  @location(6) @interpolate(flat) eye: vec4f,
  @location(7) shown: f32,
}

${SPUN_WGSL}@vertex
fn shipVertex(@location(0) at: vec3f, @location(1) normal: vec3f, @location(2) look: vec4f, @builtin(instance_index) index: u32) -> Aboard {
  let work = works[index];
  let made = u32(look.x + 0.5);
  let turn = secondsNow() * work.ahead.x;
  var q = work.foot.xyz + spun(at, turn, work.ahead.y);
  let n = spun(normal, turn, work.ahead.y);
  var shown = 1.0;
  if ${is('drape')} {
    let hangs = 1.0 - look.z;
    q.z += (sin(look.y * 44.0 + 3.0 * sin(look.y * 9.0)) * 0.3 + ${f(L.curtain.sways)} * sin(secondsNow() * 0.6 + look.y * 5.0 + look.w * 6.0) * hangs) * (0.35 + 0.65 * hangs);
  }
  if ${is('shaft')} {
    let sun = aboardWay(q.x, keptSun());
    let isDown = abs(n.y) < 0.01 && look.y >= 0.0 && q.y > 100.0;
    shown = shellLets(q, sun) * smoothstep(0.03, 0.2, sun.y);
    q -= sun * look.z * select(${f(L.shafts.long)}, ${f(L.shafts.falls)}, isDown);
  }
  let world = ashore(q);
  let eye = aboard(frame.camera.xyz);
  return Aboard(clipOf(world), world, q, n, look.yz, look.x, fract(look.w + work.ahead.w), vec4f(eye, select(0.0, 1.0, hullGauge(eye) < 0.995)), shown);
}
${madeWgsl}
fn litAs(in: Aboard, made: Made, around: Around) -> vec3f {
  let q = in.local;
  let n = made.normal;
  let view = normalize(in.eye.xyz - q);
  let sun = aboardWay(q.x, around.toSun);
  let facing = dot(n, sun);
  var reaches = 0.0;
  if (facing > 0.0 || made.sheer > 0.0) {
    reaches = sunReaches(q + n * 0.08, in.world, sun) * bodiesShadow(in.world + around.toSun * 0.05, around.toSun);
  }
  let fill = (fillAt(q, n, around) + lampsOver(q, n, around.kindled)) * made.open;
  let wrapped = select(max(facing, 0.0), 0.35 + 0.65 * abs(facing), made.sheer > 0.0);
  let matte = made.paint * (around.sun * reaches * wrapped + fill) * (1.0 - made.metal * 0.85);
  let surface = Material(made.rough, mix(made.headOn, 0.7, made.metal));
  let gleam = gleamOf(surface, n, view, sun) * around.sun * reaches * mix(vec3f(1.0), made.paint, made.metal);
  let back = reflect(-view, n);
  let share = max(glazed(surface, n, view), made.metal * 0.7);
  var mirrored = fill;
  if (made.mirrors > 0.0 || made.metal > 0.2) {
    mirrored = mix(fill, hallSeen(q, back, around), max(made.mirrors, made.metal * 0.7 * (1.0 - made.rough)));
  }
  return matte + gleam + mirrored * share * mix(vec3f(1.0), made.paint, made.metal) + made.shines * (0.35 + around.kindled + dot(around.day, vec3f(0.33)));
}

fn paneSeen(in: Aboard, n: vec3f, foot: f32, around: Around) -> vec3f {
  let up = normalize(in.world);
  let out = ashoreWay(in.local.x, n);
  let away = normalize(in.world - frame.camera.xyz);
  let pane = Material(0.03, 0.16);
  let thrown = skyAmbient(reflect(away, out), frame.sun.xyz) * 1.2;
  let bar = drawnLine((fract(in.local.x / 12.0) - 0.5) * 12.0, 0.2, foot);
  let within = ${vec3(P.white)} * around.day * lampsKindled(dot(up, frame.sun.xyz)) * ${f(L.ownDay.throughGlass)};
  let glass = vec3f(0.1, 0.13, 0.15) * around.day + thrown * (0.35 + glazed(pane, out, -away)) + gleamOf(pane, out, -away, around.toSun) * around.sun * airshipLeaves(in.world + out * 40.0, around.toSun) + within;
  return mix(glass, ${vec3(P.gold)} * (around.day + around.sun * 0.2), bar);
}

fn solidSeen(in: Aboard, made: u32, n: vec3f, foot: f32, gauge: f32, around: Around) -> vec3f {
  if ${is('lamp', 'strip')} {
    return select(vec3f(0.92, 0.97, 1.0) * 2.1, ${vec3(L.lamps.warm)} * mix(1.4, 6.0, around.kindled), ${is('lamp')});
  }
  if (gauge < 1.0) {
    return paneSeen(in, n, foot, around);
  }
  return litAs(in, madeAt(in, made, n, foot, gauge), around);
}

@fragment
fn shipFragment(in: Aboard) -> @location(0) vec4f {
  let foot = max(length(fwidth(in.local)), 1e-4);
  let strut = fwidth(in.on.x);
  let made = u32(in.made + 0.5);
  layPetal(in.on, in.local, in.dice);
  wear(in.local, normalize(in.normal), in.on, ${is('marble', 'gilt', 'stucco', 'floor', 'mosaic', 'carpet', 'fluted', 'ring')}, vec2f(in.dice * 7.3, in.dice * 3.1) * ${JOINED});
  if (isCut(in.world)) {
    discard;
  }
  var gauge = 9.0;
  if ${is('glass')} {
    gauge = 0.0;
  }
  if ${is('lattice')} {
    let zigzag = abs(fract(in.on.x * 0.5) * 2.0 - 1.0);
    let isSolid = in.on.y < 0.12 || in.on.y > 0.88 || abs(zigzag - in.on.y) < 0.13 || strut > 0.9;
    if (!isSolid) {
      discard;
    }
  }
  if (${is('crystal')} && fract(in.on.x * 5.0) > 0.62) {
    discard;
  }
  if (${is('blade')} && hullGauge(in.local) < 0.985) {
    discard;
  }
  if ${is('hull')} {
    gauge = windowGauge(in.local);
    let isWell = in.local.y < -${f(wish.hull.over * 0.7)} && abs(in.local.z) < ${f(wish.flights.grand.well)} && in.local.x > ${f(wish.flights.grand.neck[0])} && in.local.x < ${f(wish.flights.grand.neck[1])};
    let isShaft = in.local.y < 0.0 && max(abs(in.local.x - ${f(liftPlan(wish).at[0])}), abs(in.local.z - ${f(liftPlan(wish).at[1])})) < ${f(wish.lift.half - wish.lift.wall / 2)};
    if (isWell || isShaft || (gauge < 1.0 && in.eye.w > 0.5) || hullGauge(in.local) < 0.97) {
      discard;
    }
  }
  let view = normalize(in.eye.xyz - in.local);
  let around = aroundAt(in.world);
  let share = mistAt(in.local, in.eye.xyz);
  let mist = mistSeen(-view, around);
  if (share > 0.985) {
    return vec4f(mist, 1.0);
  }
  var n = normalize(in.normal);
  if (dot(n, view) < 0.0) {
    n = -n;
  }
  return vec4f(mix(solidSeen(in, made, n, foot, gauge, around), mist, share), 1.0);
}

fn poolSeen(in: Aboard, foot: f32, view: vec3f, around: Around) -> vec3f {
  let level = footOn(-view, vec3f(0.0, 1.0, 0.0), foot * max(view.y, 0.05));
  let stir = Stir(0.6, 0.0);
  let skin = lagoonSkin(in.local.xz, LevelFoot(level.ahead.xz, level.aside.xz), stir, secondsNow());
  let n = turnedToEye(normalize(vec3f(-skin.slope.x, 1.0, -skin.slope.y)), view);
  let sun = aboardWay(in.local.x, around.toSun);
  let deep = 1.7;
  let bed = in.local - view * (deep / max(view.y, 0.25)) * 0.75;
  let caustic = lagoonSkinBedFocus(bed.xz, deep, foot, stir, secondsNow()) - 1.0;
  let reaches = sunReaches(in.local + vec3f(0.0, 0.2, 0.0), in.world, sun);
  let light = fillAt(in.local, vec3f(0.0, 1.0, 0.0), around) + lampsOver(in.local, vec3f(0.0, 1.0, 0.0), around.kindled);
  let shone = light + around.sun * reaches * max(sun.y, 0.0) * (0.95 + 0.9 * caustic) + light * max(caustic, 0.0) * 0.25;
  let through = throughWater(LAGOON, ${vec3(P.white)} * shone, deep / max(view.y, 0.25), deep, light);
  let mirrored = hallSeen(in.local, reflect(-view, n), around);
  let gleam = gleamOf(Material(0.07, 0.03), n, view, sun) * around.sun * reaches;
  return mix(through, mirrored, mirrorShare(LAGOON, deep, max(dot(n, view), 0.0), skin.rough)) + gleam;
}

fn sheerSeen(in: Aboard, made: u32, foot: f32, view: vec3f, around: Around) -> vec4f {
  let n = normalize(in.normal);
  let sun = aboardWay(in.local.x, around.toSun);
  if ${is('water')} {
    return vec4f(poolSeen(in, foot, view, around), 1.0);
  }
  if ${is('shaft')} {
    let soft = pow(abs(dot(n, view)), 1.5) * pow(1.0 - in.on.y, 1.4) * smoothstep(0.0, 0.06, in.on.y);
    return vec4f(around.sun * in.shown * soft * ${f(L.shafts.gain)}, 0.0);
  }
  if ${is('drape')} {
    let across = abs(in.on.x * 2.0 - 1.0);
    let hangs = 1.0 - in.on.y;
    let opening = 0.2 + 0.55 * sqrt(clamp(hangs, 0.0, 1.0)) * (1.0 - 0.25 * hangs);
    let there = smoothstep(opening, opening + 0.03, across);
    let fold = 0.5 + 0.5 * sin(in.on.x * 118.0 + 4.0 * sin(in.on.x * 21.0));
    let thick = there * mix(0.3, 0.78, fold);
    let reaches = sunReaches(in.local, in.world, sun);
    let lit = vec3f(0.92, 0.91, 0.88) * (fillAt(in.local, vec3f(0.0, 0.2, 0.98), around) * 1.15 + around.sun * reaches * (0.25 + 0.5 * abs(sun.z)) + lampsOver(in.local, view, around.kindled));
    return vec4f(lit * thick, thick);
  }
  if ${is('billow')} {
    let drift = in.local + vec3f(secondsNow() * 0.35, 0.0, 0.0);
    let wisps = gradientNoise3(drift * 0.16, 981u) + 0.5 * gradientNoise3(drift * 0.38, 982u) + 0.25 * gradientNoise3(drift * 0.9, 983u);
    let edge = abs(dot(n, view));
    let thick = smoothstep(0.12, 0.75, edge + wisps * 0.55) * smoothstep(0.0, 0.12, in.on.y + 0.05 * wisps) * smoothstep(4.0, 14.0, distance(in.eye.xyz, in.local));
    let lit = vec3f(0.95, 0.94, 0.93) * (fillAt(in.local, n, around) * (1.0 + 0.35 * wisps) + around.sun * sunReaches(in.local, in.world, sun) * (0.35 + 0.35 * dot(n, sun)));
    return vec4f(max(lit, vec3f(0.0)) * thick, thick) * 0.92;
  }
  let isOutside = !isInGondola(in.eye.xyz) || abs(in.eye.z) > ${f(wish.gondola.sides[1])};
  let facing = abs(dot(n, view));
  let away = normalize(in.world - frame.camera.xyz);
  let mirrored = skyAmbient(away - 2.0 * dot(away, ashoreWay(in.local.x, n)) * ashoreWay(in.local.x, n), frame.sun.xyz) * 1.1;
  let share = select(0.02, 0.3, isOutside) + 0.7 * pow(1.0 - facing, 5.0);
  let bar = max(drawnLine((fract((in.local.y - ${f(wish.halls.arcade.floor)}) / 11.0) - 0.02) * 11.0, 0.12, foot), drawnLine((fract((in.local.x + in.local.z) / 6.0) - 0.5) * 6.0, 0.05, foot));
  let frame_ = ${vec3(P.gold)} * (around.day * 0.7 + around.sun * 0.15);
  return vec4f(mix(mirrored * share, frame_, bar), mix(max(share, select(0.05, 0.45, isOutside)), 1.0, bar));
}

@fragment
fn veilFragment(in: Aboard) -> @location(0) vec4f {
  let foot = max(length(fwidth(in.local)), 1e-4);
  let made = u32(in.made + 0.5);
  if (isCut(in.world) || (${is('hull')} && windowGauge(in.local) >= 1.0)) {
    discard;
  }
  let view = normalize(in.eye.xyz - in.local);
  let around = aroundAt(in.world);
  let share = mistAt(in.local, in.eye.xyz);
  let mist = mistSeen(-view, around);
  if ${is('hull')} {
    return vec4f(mist * share, share);
  }
  let seen = sheerSeen(in, made, foot, view, around);
  if ${is('glass')} {
    return vec4f(mix(seen.rgb, mist, share), mix(seen.a, 1.0, share));
  }
  return vec4f(mix(seen.rgb, mist * seen.a, share), seen.a);
}
`;
}
