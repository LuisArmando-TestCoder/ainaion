/** @central Pictures of the land of stone roots and of the rift that leads there, taken from the built page. */
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, cross, dot, normalize, scale, sub } from '../src/engine/math/vec3.ts';
import { FAR_PLAIN, RIFT, volunaAt, WORLD_SEED, buildPlanet, surfaceRadius, lakeBoat, riverBoats, greatFloor, passageAt, plainAt, planRoots, shapeRoots } from '../src/engine/world/index.ts';
import { farFloor } from '../src/engine/world/roots/far-cave.ts';
import { DOLINE } from '../src/engine/world/roots/far-cave.ts';
import { FAR_TEMPLE } from '../src/engine/world/roots/far-temple.ts';
import { chordIn } from '../src/engine/world/roots/chord.ts';
import { CAVE_RIVER, FAR_LAKE, RIFT_RIVER } from '../src/engine/world/roots/cave-rivers.ts';
import { HOTELS, isInHotel } from '../src/engine/world/hotel/index.ts';
import { greatBridgeIn } from '../src/engine/world/planets/voluna-ways.ts';
import { midnightReign } from '../src/engine/world/midnight-look.ts';
import { DAY_SECONDS, sunDirection } from '../src/engine/world/sky.ts';
const [folder, chosen, width = '960', height = '540', frames = '6'] = process.argv.slice(2);
const html = await readFile('dist/index.html');
const server = createServer((_, r) => r.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 1500000 });
const quit = (code) => { browser.process().kill(); process.exit(code); };
process.on('uncaughtException', (e) => { console.log(e.stack); quit(1); });
process.on('unhandledRejection', (e) => { console.log(e?.stack ?? e); quit(1); });
const page = await browser.newPage();
page.on('console', (m) => m.text().includes('AudioContext') || console.log(`[console] ${m.text()}`));
page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 600000 });
const broken = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (broken) { console.log(broken); quit(1); }
await mkdir(folder, { recursive: true });
const { up, across, inward, radius, foot } = await page.evaluate(async () => { const r = window.ainaion.roots(); await r.open(); return { ...r, open: 0 }; });
const inRoots = ([x, y, z]) => scale(normalize(add(scale(up, radius), add(scale(across, x), scale(inward, z)))), radius + y);
const localOf = (p) => { const wide = radius / dot(p, up); return [dot(p, across) * wide, Math.hypot(...p) - radius, dot(p, inward) * wide]; };
const onLand = ([x, y, z]) => add(foot, add(scale(across, x), add(scale(up, y), scale(inward, z))));
const volunaRivers = (() => {
  let rivers;
  return () => (rivers ??= volunaAt({ up, across, inward, foot }).rivers);
})();
const highestFalls = (() => {
  let falls;
  return () => (falls ??= [...volunaRivers().fallsOf(WORLD_SEED)].sort((one, other) => other.drop - one.drop));
})();
const { stone, plan: { way } } = shapeRoots();
const isInStone = (eye) => stone(...localOf(eye)) > 0 && !isInHotel(localOf(eye));
const along = (share) => { const i = Math.floor(share * (way.points.length - 2)); return [way.points[i].at, way.points[i + 1].at]; };
const BRIDGE_VIEWS = [
  [[-226, 19, 20], [-176, 10, -1], [-200, 5, 0]],
  [[-75, 6, 1.6], [-20, 8, -1], [-70, 6, 0]],
  [[-34, -5, 72], [14, -12, 0], [-20, 6, 0]],
  [[-40, 22, 46], [2, 20, 0], [-20, 6, 0]],
  [[-3.4, 14.6, 9.2], [3.6, 16.6, 13], [0, 6, 10.7]],
  [[1.4, 6.4, 12.6], [-1.6, 16, 8.4], [0, 6, 10.7]],
  [[-45, 6, 2.6], [-39, 4.6, 5.8], [-46, 6, 0]],
  [[-198, 7, 9], [-184, 1, 0], [-200, 5, 0]],
  [[196, 4, 8], [176, 0.5, -1], [200, 3, 0]],
  [[-1.2, 7.2, 8.1], [1.6, 10.9, 14.9], [0, 6, 10.7]],
  [[-216, 12, 11], [-192, 1, 0], [-207, 4, 0]],
];
const STREAM_VIEWS = [
  [[8, -145, 34], [10, -144.5, 50], [-6, -148.5, 4]],
  [[-24, -145, 4], [-20, -145.2, 12], [-42, -147, -34]],
  [[2, -145, -70], [4, -144.5, -58], [-12, -147.5, -110]],
  [[2, -145, -70], [30, 182, -20], [-20, 60, 160]],
];
const BRINK_VIEWS = [
  [[-396, 170, 482], [-386, 171, 459], [-406, 168, 475]],
  [[-286, 175, 384], [-310, 175, 396], [-296, 172, 380]],
];
const VILLAGE_VIEWS = [
  [[0, -145, 60], [-62, -78, 84], [-140, -58, 98]],
  [[0, -145, 60], [70, -40, 40], [150, -26, 62]],
  [[0, -145, 60], [-40, 30, 200], [-150, 38, 166]],
  [[0, -145, 60], [-106, -62, 86], [-140, -61, 97]],
  [[0, -145, 60], [-130, -60, 95], [-138, -61, 98]],
];
const FAR_VIEWS = [
  [[0, 40], [2, 62], 5, [-9, -10], 12],
  [[-12, 14], [-6, 34], 6, [-28, -120], 22],
  [[-22, -78], [-24, -62], 5, [-28, -150], 26],
  [[-52, -118], [-56, -112], 5, [-28, -150], 16],
  [[-128, -236], [-118, -232], 5, [-200, -300], 40],
  [[-158, -248], [-150, -244], 7, [-212, -322], 52],
  [[-330, -210], [-322, -222], 4, [-346, -160], 10],
  [[-342, -60], [-339, -76], 4, [-346, -10], 11],
  [[-348, 74], [-346, 60], 5, [-352, 150], 60],
  [[-346, 180], [-350, 160], 8, [-340, 260], 90],
  [[-343, 372], [-344, 356], 6, [-343, 430], 70],
  [[-343, 418], [-343, 410], 5, [-350, 470], 120],
  [[-6, 2], [-1, 14], 5, [-17, -30], 24],
  [[-3, -34], [6, -38], 5, [-17, -26], 24],
  [[-24, -139], [-24.8, -140.6], 1.5, [-27.2, -142.6], 2],
  [[-18, -124], [-20.5, -128], 3, [-28, -150], 5],
  [[-19, -139], [-17, -135.5], 2.4, [-28, -150], 3.6],
  [[-38, -139], [-40, -137], 2, [-28, -150], 7],
  [[-19, -140], [-24.4, -146.2], 2.2, [-27.4, -150], 2.8],
  [[-22, -138], [-16, -128], 5, [-28, -150], 16],
];
const TEMPLE_VIEWS = [
  [[0, -9], [0, -15], 1.8, [0, 0], 3],
  [[1.6, -2.4], [2.6, -5.4], 2.1, [-0.2, 0.2], 0.9],
  [[0, -1.6], [-1.6, -2.7], 1.75, [0.5, 0.3], 0.8],
  [[0, -2.2], [-2.3, -3.8], 0.9, [1.4, 1.4], 3.2],
  [[0, -9], [-13, -13], 6, [0, 0], 4.5],
];
const templeView = (n) => {
  const { at, floor, looks: [ahead, aside] } = FAR_TEMPLE;
  const on = ([x, z], up) => [at[0] + x * aside + z * ahead, floor + up, at[1] - x * ahead + z * aside];
  const [stand, from, high, to, over] = TEMPLE_VIEWS[n];
  return { stand: on(stand, 0.4), eye: on(from, high), target: on(to, over) };
};
const MOUTH_VIEWS = [
  [0, 3, 0, 0, 2.4],
  [0, 5, 8, -0.9, 2.6],
  [1, 1, 11, -1.4, 3],
  [1, 4, -10, 2.4, 2.2],
  [1, 6, 0, 0.5, 14],
];
const BROOK_VIEWS = [
  { course: CAVE_RIVER, line: 0, at: 0, back: -6, up: 3.2, ahead: 4, high: 6 },
  { course: CAVE_RIVER, line: 0, at: 24, back: 7, up: 3.6, ahead: 24, high: -3 },
  { course: CAVE_RIVER, line: 0, at: 80, back: -26, up: 3, ahead: 0, high: 3 },
  { course: CAVE_RIVER, line: 0, at: 190, back: 5, up: 1.7, ahead: 14, high: 0.4 },
  { course: CAVE_RIVER, line: 1, at: 0, back: 7, up: 2.6, ahead: 8, high: 3 },
  { course: CAVE_RIVER, line: 1, at: 60, back: 5, up: 1.7, ahead: 16, high: 0.4 },
  { course: CAVE_RIVER, line: 1, at: 150, back: 6, up: 2, ahead: 22, high: 0.6 },
  { course: RIFT_RIVER, line: 0, at: 60, back: 6, up: 2.2, ahead: 18, high: 0.6 },
  { course: RIFT_RIVER, line: 2, at: 4, back: -16, up: 3, ahead: 2, high: 5 },
  { course: RIFT_RIVER, line: 0, at: 130, back: 14, up: 4, ahead: 12, high: 0 },
  { course: CAVE_RIVER, line: 1, at: 102, back: -9, up: 2.4, ahead: 0, high: 0 },
  { course: CAVE_RIVER, line: 1, at: -7, back: 6, up: 5.5, ahead: 9, high: 0 },
  { course: CAVE_RIVER, line: 0, at: -7, back: 6, up: 5.5, ahead: 9, high: 0 },
  { course: CAVE_RIVER, line: 1, falls: 1, back: -8, up: 2, ahead: 0, high: 2.5 },
  { course: CAVE_RIVER, line: 0, falls: 14, back: -9, up: 2.4, ahead: 0, high: 3 },
  { course: CAVE_RIVER, line: 0, falls: 4, seat: 7, up: 6, high: 7 },
  { course: CAVE_RIVER, line: 0, falls: 9, seat: 6, up: 5, high: 6 },
  { course: RIFT_RIVER, line: 4, at: -3, back: 11, up: 3, ahead: 2, high: 0 },
  { course: CAVE_RIVER, line: 9, at: 0, seat: 5, up: 3.2, high: 1 },
];
const brookView = (n) => {
  const { course, line, falls, back, up, ahead, high, ...view } = BROOK_VIEWS[n];
  const points = course.net().lines[line];
  const feet = points.flatMap(({ level }, index) => (level - (points[index + 1]?.level ?? level) > 1 ? [index + 1] : []));
  const at = falls === undefined ? (view.at + points.length) % points.length : feet[falls];
  const [here, next] = [points[at], points[Math.min(points.length - 1, at + 3)]];
  const [dx, dz] = [next.at[0] - here.at[0], next.at[1] - here.at[1]];
  const long = Math.hypot(dx, dz);
  const on = (metres, over, aside = 0) => {
    const [x, z] = [here.at[0] + (dx * metres - dz * aside) / long, here.at[1] + (dz * metres + dx * aside) / long];
    return [x, Math.max(course.bed(course.plan.dry(x, z), x, z), course.waterAt(x, z)?.level ?? -Infinity) + over, z];
  };
  if (view.seat) {
    const seat = points[at + view.seat];
    return { stand: on(0, 0.5, 3.4), eye: [seat.at[0], Math.max(seat.level, course.waterAt(...seat.at).level) + up, seat.at[1]], target: [here.at[0], here.level + high, here.at[1]] };
  }
  return { stand: on(0, 0.5, 3.4), eye: on(-back, up, 1.2), target: [on(ahead, 0)[0], here.level + high, on(ahead, 0)[2]] };
};
const farView = (n) => {
  const [stand, from, high, to, over] = FAR_VIEWS[n];
  const on = ([x, z], up) => [x, Math.max(farFloor(x, z), FAR_LAKE.level) + up, z];
  const eye = on(from, high);
  return { stand: on(stand, 0.5), eye, target: [to[0], eye[1] - high + over, to[1]] };
};
const PIT_VIEWS = [
  [[-34, 104, -20], [40, 150, 34]],
  [[-34, 146, -20], [40, 122, 34]],
  [[-66, 178, -20], [30, 112, 20]],
  [[-20, -58, -24], [30, 10, 30]],
];
const pitView = (n) => {
  const { at: [x, z], foot } = DOLINE;
  const [eye, target] = PIT_VIEWS[n].map(([aside, y, ahead]) => [x + aside, y, z + ahead]);
  return { stand: [x, foot + 12, z], eye, target };
};
const HOTEL_VIEWS = HOTELS.flatMap(({ inRift }) => [
  [[-5, 0, 2], [-24, 5, 5], [0, 6, 0]],
  [[-3, 0, 1], [-7, 1.9, 2.4], [0, 1.9, 0]],
  [[2, 0, 0.6], [1.4, 1.75, 0.6], [8, 2.6, -0.6]],
  [[0.2, -4.32, 9.4], [0.2, -2.6, 9.6], [4.6, -3.2, 5.8]],
  [[-5, 0, 2], [-46, 4, -26], [0, 6, 2]],
].map((spots) => spots.map(inRift))).concat(planRoots().toHotels.map(({ points }) => [points[1].at, points[0].at, points.at(-1).at].map(([x, y, z]) => [x, y + 5, z])));
const PANE_VIEWS = HOTELS.flatMap(({ windows, cells, inRift }) => [0, Math.floor(windows.length / 2)].flatMap((nth) => {
  const { at: [ahead, up, aside], cell } = windows[nth];
  const inside = cells.find(({ name }) => name === cell).low[0] + 1.2;
  return [
    [[inside, up, aside], [inside, up + 0.7, aside + 0.3], [ahead - 8, up + 0.4, aside - 1]],
    [[inside, up, aside], [ahead - 3, up + 1, aside + 1], [ahead + 3, up + 0.6, aside - 0.4]],
  ].map((spots) => spots.map(inRift));
}));
const chordViews = (n) => {
  const chord = chordIn({ across, up, inward });
  const at = (along, over, aside = 0) => chord.worldOf({ aside, over, along });
  const { metres: end } = chord;
  const within = (along) => [at(along, -5), at(along - 7, -1, 1.5), at(along + 40, -2)];
  const [stand, eye, target] = [
    [at(-14, -3), at(-22, 0, 3), at(20, -2)],
    [at(26, -5), at(18, 0, 2), at(60, -2)],
    within(600),
    within(end / 2),
    within(4300),
    [at(end - 70, -5), at(end - 77, -1, 1), at(end - 20, 0)],
    [at(end - 22, -5), at(end - 30, -1, 1), at(end, 0)],
    [at(end + 6, -2, 13), at(end + 26, 14, 20), at(end - 4, 0)],
    [at(end + 6, -2, 13), at(end + 6, 6, 6), at(end - 60, -10)],
  ][n];
  return { stand, eye, target, isWorld: true };
};
const isSunlit = (spot, sun) => Array.from({ length: 160 }, (_, step) => add(spot, scale(sun, 2 + step * 2))).every((there) => stone(...there) < 0);
const SPOT_VIEWS = { stream: STREAM_VIEWS, village: VILLAGE_VIEWS, hotel: HOTEL_VIEWS, pane: PANE_VIEWS, brink: BRINK_VIEWS };
const sceneOf = (name, sun) => {
  const [, kind, n] = /^([a-z]+?)(\d*)$/.exec(name);
  if (kind === 'sunwood') {
    const face = normalize([sun[0], 0, sun[2]]);
    const [x, z] = [[235, 118], [300, 60], [-230, 100]][Number(n)];
    const stand = [x, plainAt(x, z) + 0.6, z];
    return { stand, face, eye: inRoots(add(stand, add(scale(face, -3.6), [0, 1.9, 0]))), target: inRoots(add(stand, add(scale(face, 12), [0, 5, 0]))) };
  }
  if (kind === 'sunlit') {
    const { climb } = planRoots();
    const spots = [...way.points, ...climb.points].map(({ at }) => add(at, [0, 8, 0])).filter((spot) => spot[1] < 140 && isSunlit(spot, sun) && isSunlit(add(spot, normalize([sun[0], 0, sun[2]])), sun));
    if (spots.length === 0) throw new Error('the sun reaches no spot by the ways at this hour');
    const eye = spots[Math.floor((spots.length * Number(n)) / 4)];
    return { stand: add(eye, [0, -4, 0]), face: normalize([sun[0], 0, sun[2]]), eye: inRoots(eye), target: inRoots(add(eye, add(scale(normalize([sun[0], 0, sun[2]]), 10), [0, 2, 0]))) };
  }
  if (kind === 'entry') return { stand: [0, RIFT.sunk + 0.5, 9], face: [0, 0, 1] };
  if (kind === 'way') { const [a, b] = along(Number(n) / 100); return { stand: add(a, [0, 4, 0]), face: sub(b, a) }; }
  if (kind === 'free') { const [a, b] = along(Number(n) / 100); return { stand: add(a, [0, 4, 0]), face: sub(b, a), eye: inRoots(add(a, [0, 9, 0])), target: inRoots(add(add(a, [0, 6, 0]), sub(b, a))) }; }
  if (kind === 'look' || kind === 'gaze') {
    const from = Math.floor((Number(n) / 100) * (way.points.length - 10));
    const [a, b] = [way.points[from], way.points[from + 6]];
    const ahead = normalize([b.at[0] - a.at[0], 0, b.at[2] - a.at[2]]);
    const eye = add(a.at, add(scale(ahead, -5), [0, a.girth * 0.3 + 3, 0]));
    return { stand: add(a.at, [0, a.girth * 0.3 + 0.6, 0]), face: ahead, eye: inRoots(eye), target: inRoots(add(eye, add(scale(ahead, 10), [0, kind === 'gaze' ? 5 : 1.2, 0]))) };
  }
  if (kind === 'climb') { const { points } = planRoots().climb; const i = Math.floor(Number(n) / 100 * (points.length - 2)); const [a, b] = [points[i].at, points[i + 1].at]; return { stand: add(a, [0, 5, 0]), face: sub(b, a) }; }
  if (kind === 'macro') return { stand: [0, RIFT.sunk + 0.5, 3], face: [0, 0, 1], eye: inRoots([32, 60, 40]), target: inRoots([0, -40, 118]) };
  if (kind === 'jove') return { stand: [0, RIFT.sunk + 0.5, 14], face: [0.2, 0, 1], ...[
{ eye: inRoots([4, 13, 14]), target: inRoots([10, 24, 80]) },
    { eye: inRoots([-168, 205, -40]), target: inRoots([20, 40, 130]) },
    { eye: inRoots([10, 62, -40]), target: inRoots([0, 25, 200]) },
    { eye: inRoots([40, -62, 40]), target: inRoots([-20, -80, 160]) },
    { eye: inRoots([235, 180, 118]), target: inRoots([100, 176, 200]) },
  ][Number(n)] };
  if (kind === 'wood' || kind === 'salt') {
    const [[x, z], [tx, tz], high = 0] = { wood: [[[235, 118], [330, 180]], [[300, 60], [360, 0]], [[-230, 100], [-330, 160]], [[250, 200], [340, 330], 22], [[205, 122], [260, 60]]], salt: [[[300, 440], [240, 700]], [[330, 400], [330, 200]], [[260, 300], [330, 460], 9], [[262, 440], [330, 330], 26], [[262, 440], [215, 400]]] }[kind][Number(n)];
    const face = normalize([tx - x, 0, tz - z]);
    const stand = [x, plainAt(x, z) + 0.6, z];
    return { stand, face, eye: inRoots(add(stand, add(scale(face, -3.6), [0, 1.9 + high, 0]))), target: inRoots(add(stand, add(scale(face, 12 + 2 * Math.max(0, high - 20) * 4), [0, high ? -2 : 3.2, 0]))) };
  }
  if (kind === 'over') return { stand: [0, RIFT.sunk + 0.5, 9], face: [0, 0, 1], ...[
    { eye: inRoots([95, 260, -160]), target: inRoots([-10, 60, 60]) },
    { eye: inRoots([0, 430, -120]), target: inRoots([0, 100, 60]) },
    { eye: inRoots([260, 1100, -500]), target: inRoots([0, 150, 120]) },
    { eye: inRoots([300, 3400, -900]), target: inRoots([0, 150, 120]) },
  ][Number(n)] };
  if (kind === 'above') return { stand: [0, RIFT.sunk + 0.5, 9], face: [0, 0, 1], eye: inRoots([420, FAR_PLAIN + Number(n), -480]), target: inRoots([-40, FAR_PLAIN, 160]) };
  if (kind === 'rim') {
    const [x, z] = [[-520, 40], [520, 40], [-60, -560], [60, 860]][Number(n)];
    const out = [Math.sign(x) * (Math.abs(x) === 520), Math.sign(z) * (Math.abs(x) !== 520)];
    const beyond = (metres, on, high) => [x + out[0] * metres + out[1] * on, plainAt(x, z) + high, z + out[1] * metres + out[0] * on];
    return { stand: beyond(12, 0, 0.6), face: [out[1], 0, out[0]], eye: inRoots(beyond(14, 0, 5)), target: inRoots(beyond(-4, 60, 1)) };
  }
  if (kind === 'bridge') {
    const { foot: middle, ahead, up: over, aside } = greatBridgeIn({ across, up, inward });
    const on = ([front, high, side]) => add(middle, add(scale(ahead, front), add(scale(over, high), scale(aside, side))));
    const [from, to, stands = [0, 6, 0]] = BRIDGE_VIEWS[Number(n)];
    return { stand: undefined, perch: on(stands), way: ahead, eye: on(from), target: on(to), land: true };
  }
  if (kind === 'great') {
    const spot = (z, high = 0, aside = 0) => { const x = passageAt(z).x + aside; return [x, greatFloor(x, z) + high, z]; };
    const winding = (share, high) => { const { points } = planRoots().descent; const i = Math.floor(share * (points.length - 2)); return [points[i], points[i + 1]].map(({ at, girth }) => add(at, [0, girth * 0.3 + high, 0])); };
    const { stand, eye, target } = [
      { stand: winding(0.2, 0.5)[0], eye: [25, -121, 109], target: [0, -190, 122] },
      { stand: winding(0.55, 0.5)[0], eye: add(winding(0.47, 5)[0], [0, 0, 0]), target: winding(0.6, 1)[0] },
      { stand: spot(128, 0.4, 12), eye: spot(88, 7, -6), target: spot(150, 34) },
      { stand: spot(176, 0.4), eye: spot(162, 5, -3), target: spot(214, 14) },
      { stand: spot(214, 0.4, 4), eye: spot(190, 5), target: spot(262, 22, -6) },
      { stand: spot(256, 0.4), eye: spot(236, 5, 4), target: spot(290, 26) },
      { stand: spot(318, 0.4), eye: spot(303, 4, 2), target: spot(337, 3) },
      { stand: spot(120, 0.4, 14), eye: spot(120, 2.4, 20), target: [0, -150, 114] },
    ][Number(n)];
    return { stand, face: normalize([target[0] - eye[0], 0, target[2] - eye[2]]), eye: inRoots(eye), target: inRoots(target) };
  }
  if (kind === 'chord') return chordViews(Number(n));
  if (kind === 'far' || kind === 'brook' || kind === 'pit') {
    const { stand, eye, target } = { far: farView, brook: brookView, pit: pitView }[kind](Number(n));
    return { stand, face: normalize([target[0] - eye[0], 0, target[2] - eye[2]]), eye: inRoots(eye), target: inRoots(target) };
  }
  if (kind === 'temple') {
    const { stand, eye, target } = templeView(Number(n));
    return { stand, face: normalize([target[0] - eye[0], 0, target[2] - eye[2]]), eye: inRoots(eye), target: inRoots(target) };
  }
  if (kind === 'edge') {
    const [stand, eye, target] = [[[-560, 160], [-560, 16, 100], [-500, 0, 600]], [[-590, 260], [-540, 2.2, 200], [-640, 4, 330]]][Number(n)];
    const over = ([x, high, z]) => inRoots([x, plainAt(x, z) + high, z]);
    return { stand: [stand[0], plainAt(...stand) + 3, stand[1]], face: [-0.4, 0, 1], eye: over(eye), target: over(target) };
  }
  if (kind === 'oaks') {
    const planet = buildPlanet(WORLD_SEED, volunaAt({ up, across, inward, foot }));
    const { up: at, toward } = planet.recipe.places(WORLD_SEED)['giant-forest'];
    const over = (metres, high) => {
      const way = normalize(add(at, scale(toward, metres / planet.recipe.shape.radius)));
      return scale(way, surfaceRadius(planet, way) + high);
    };
    const [from, high] = [[90, 0], [130, 0], [60, 14]][Number(n)];
    return { stand: over(from, 0.6), eye: over(from - 4, 2.2 + high), target: over(from + 14, high ? 4 : 3), isWorld: true };
  }
  if (kind === 'fall') {
    const { foot: pool, toward, drop } = highestFalls()[Number(n)];
    const upHere = normalize(pool);
    const over = (metres, aside, high) => add(pool, add(scale(toward, metres), add(scale(cross(upHere, toward), aside), scale(upHere, high))));
    return { stand: over(9, 5, 3), eye: over(6 + drop * 0.9, 5 + drop * 0.2, 3 + drop * 0.1), target: over(0, 0, drop * 0.4), isWorld: true };
  }
  if (kind === 'berth') {
    const { up: at, bow, radius: high } = [lakeBoat({ worldOf: inRoots }), ...riverBoats(volunaRivers(), WORLD_SEED)][Number(n)];
    const aside = cross(bow, at);
    const over = (ahead, out, tall) => add(scale(at, high + tall), add(scale(bow, ahead), scale(aside, out)));
    return { stand: over(3.4, 2.4, 0.8), eye: over(3.6, 5.6, 2.8), target: over(-1.6, -1, 0), isWorld: true };
  }
  if (kind === 'wade') {
    const { up: at, bow, radius: high } = riverBoats(volunaRivers(), WORLD_SEED)[Number(n)];
    const aside = cross(bow, at);
    const over = (ahead, out, tall) => add(scale(at, high + tall), add(scale(bow, ahead), scale(aside, out)));
    return { stand: over(-3.6, -2, 0.3), way: normalize(sub(over(-3.6, 5, 0), over(-3.6, -2, 0))), eye: over(-1.2, 4.6, 2.6), target: over(-3.8, 1.6, 0), isWorld: true, wades: 2.2 };
  }
  if (kind === 'mouth') {
    const [river, back, aside, turn, high] = MOUTH_VIEWS[Number(n)];
    const { net, placeOf } = volunaRivers().running(WORLD_SEED);
    const mouths = net().lines.filter((line) => line.at(-1).level < 0.1);
    const line = mouths[river];
    const [here, next] = [line.at(-1 - back), line.at(-3 - back) ?? line.at(-2)].map(placeOf);
    const over = normalize(here);
    const out = normalize(sub(here, next));
    const side = cross(out, over);
    const at = (metres, across, tall) => add(here, add(scale(out, metres), add(scale(side, across), scale(over, tall))));
    const [ahead, across] = [Math.cos(turn), Math.sin(turn)];
    return { stand: at(0, aside, 0.4), eye: at(-3.4 * ahead, aside - 3.4 * across, high), target: at(1.6 * ahead, aside + 1.6 * across, 0), isWorld: true };
  }
  if (kind === 'spring') {
    const { net, placeOf } = volunaRivers().running(WORLD_SEED);
    const line = net().lines[Number(n)];
    const [head, below] = [line[0], line[8]].map(placeOf);
    const way = normalize(sub(below, head));
    const over = normalize(head);
    return { stand: add(head, add(scale(cross(way, over), 4), scale(over, 1))), eye: add(head, add(scale(way, -5), scale(over, 3.4))), target: add(head, scale(way, 16)), isWorld: true };
  }
  if (kind in SPOT_VIEWS) {
    const [stand, eye, target] = SPOT_VIEWS[kind][Number(n)];
    return { stand, face: normalize([target[0] - eye[0], 0, target[2] - eye[2]]), eye: inRoots(eye), target: inRoots(target) };
  }
  if (kind === 'hall') return { stand: [0, -140, 250], face: [0, 0, 1] };
  if (kind === 'land') return { eye: onLand([6, 4, -24]), target: onLand([0, 5, 0]), land: true };
  throw new Error(name);
};
for (const name of chosen.split(',')) {
  const now = await page.evaluate(() => window.ainaion.state().seconds);
  let wait = 0; const h = (t) => dot(up, sunDirection(t));
  const sinksTo = Number(process.env.SUN);
  const isWanted = (t) => (process.env.SUN ? h(t) <= sinksTo && h(t) > sinksTo - 0.03 && h(t + 1) < h(t) : process.env.NIGHT ? midnightReign(up, sunDirection(t)) > 0.99 : h(t) >= 0.5);
  while (wait < DAY_SECONDS && !isWanted(now + wait)) wait += 1;
  const sunNow = sunDirection(now + wait);
  const s = sceneOf(name, [across, up, inward].map((axis) => dot(axis, sunNow)));
  if (s.eye && !s.land && !s.isWorld && isInStone(s.eye)) throw new Error(`the eye of ${name} is inside stone, where a buried end looks as if it floats`);
  const placed = { stand: s.perch ?? (s.stand && (s.isWorld ? s.stand : inRoots(s.stand))), face: s.way ?? (s.isWorld ? normalize(sub(s.target, s.stand)) : s.face && add(scale(across, s.face[0]), scale(inward, s.face[2]))), eye: s.eye, target: s.target, wades: s.wades, wait };
  const image = await page.evaluate(async (shot) => {
    const w = window.ainaion; w.watchFrom(null); w.skip(shot.wait);
    if (shot.stand) w.perchAt(shot.stand, shot.face); else w.standAt(shot.target);
    w.advance(1.5);
    if (shot.wades) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true }));
      for (let step = 0; step < shot.wades * 30; step++) w.advance(1 / 30);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true }));
    }
    if (shot.eye) { w.watchFrom(shot.eye, shot.target); w.advance(0.1); }
    for (let i = 0; i < shot.frames; i++) await w.capture(shot.width, shot.height);
    return w.capture(shot.width, shot.height);
  }, { ...placed, frames: Number(frames), width: Number(width), height: Number(height) });
  await writeFile(`${folder}/${name}.png`, Buffer.from(image.split(',')[1], 'base64'));
  if (process.env.QUICK) { console.log(name, 'taken'); continue; }
  const { gpuFrame } = await page.evaluate(() => window.ainaion.profile(1280, 720, 5));
  const { position, triangles } = await page.evaluate(() => window.ainaion.state());
  console.log(name, 'triangles', triangles, 'gpu ms', gpuFrame);
  console.log(name, s.stand ? `y ${(Math.hypot(...position) - radius).toFixed(2)}` : '');
}
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (failure) console.log(`[failed] ${failure}`);
quit(failure ? 1 : 0);
