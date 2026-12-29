/** @central Photographs the storybook woods of Voluna in the whole world, with everything that lives there: node scripts/shoot-woods.mjs [folder] [hours] [views] [page] [detail] [width] [height]. The detail runs from 0, a machine that struggles, to 1. It looks for the deepest place of every wood, for the fullest thicket, seen from its rim and with the being pushing through it, and for the frontier, where the woods begin beyond the stone roots. */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { paintTemplePlainly } from './plain-temple.mjs';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, anyPerpendicular, cross, distanceBetween, normalize, rotateAround, scale } from '../src/engine/math/vec3.ts';
import { directionIn, buildPlanet, createWoods, seaRadiusOf, surfaceRadius, volunaAt, WORLD_SEED } from '../src/engine/world/index.ts';
import { mostOf } from '../src/engine/world/planet-recipe.ts';
import { countryAt, HABITAT } from '../src/engine/world/woodland/habitats.ts';
import { risesAt } from '../src/engine/world/woodland/thicket.ts';

const NEAR = 1500;
const PEAK_SPOTS = 12000;
const PLACES = {
  forest: { wood: 'storybook forest', wanted: 30, up: 1.65, looksUp: 2 },
  path: { wood: 'storybook forest', wanted: 24, onTrail: true, up: 1.65, looksUp: 1.6 },
  frontier: { atEdge: true, up: 1.7, looksUp: 4 },
  autumn: { wood: 'autumn crown', wanted: 34, up: 1.7, looksUp: 2.6 },
  crown: { wood: 'autumn crown', wanted: 34, up: 16, looksUp: 0 },
  valley: { wood: 'golden valley', wanted: 30, up: 3, looksUp: 2 },
  coast: { wood: 'misty coast', wanted: 40, metresOverSea: 3, up: 3, looksUp: 2 },
  thicket: { thicket: true, away: 15, being: 9, up: 2, looksUp: 3.6 },
  parting: { thicket: true, away: 9, being: 4, up: 2.2, looksUp: 1.4 },
  bridge: { bridge: ['railed', 'arched'], back: 5, up: 1.5, looksUp: 1.2 },
  planks: { bridge: ['planks'], back: 4, up: 1.5, looksUp: 0.8 },
  fortress: { bridge: ['fortress'], back: 42, up: 7, looksUp: 9 },
  chalet: { chalet: { eye: [33, 2.6, -13], toward: [2, 3.6, 0] } },
  shore: { chalet: { eye: [14, 2, -15], toward: [2, 3.2, 0] } },
  jetty: { chalet: { eye: [21.5, 1.6, 4.1], toward: [3, 3.6, 0] } },
  yard: { chalet: { eye: [-20, 3, -13], toward: [0, 3.6, 0] } },
  hill: { chalet: { eye: [-46, 24, 30], toward: [8, 0, 0] } },
  salon: { chalet: { eye: [5.4, 1.65, 3.2], toward: [-0.6, 1.5, -2] } },
  outlook: { chalet: { eye: [-0.2, 1.6, 0.4], toward: [6, 1.9, -0.6] } },
  hearth: { chalet: { eye: [3.4, 1.5, -0.4], toward: [-0.5, 1.25, -1.6] } },
  loft: { chalet: { eye: [-1.6, 4.5, 0.5], toward: [-5.6, 3.5, -0.4] } },
  lake: { water: true, wades: 60, up: 2.4, looksUp: 5 },
  hills: { wood: 'autumn crown', wanted: 34, up: 45, looksUp: 42.5 },
  banks: { river: true, up: 1.6, looksUp: 1.2 },
  peaks: { fromPeak: 1100, up: 6, looksUp: -140 },
  crest: { fromPeak: 420, up: 40, looksUp: -60 },
  above: { wood: 'storybook forest', wanted: 12, up: 34, looksUp: 0 },
};
const [folder = 'woods', hours = 'noon', views = Object.keys(PLACES).join(','), page = 'dist/index.html', detail = '1', wide = '960', tall = '420'] = process.argv.slice(2);
const SIZE = { width: Number(wide), height: Number(tall) };
const LOADING_MILLISECONDS = 600000;
const SPOTS = 9000;
const GROWS_FOR = 1;
const LIGHT_SETTLES = { pictures: 40, width: 32, height: 18 };
const BEING_BEHIND = 9;
const BESIDE = 7;
const THICKETS_LOOKED_AT = 60;
const IN_THE_WAY = 300;

function lookAround(rift) {
  const planet = buildPlanet(WORLD_SEED, volunaAt(rift));
  const { radius } = planet.recipe.shape;
  const openTo = (up) => planet.recipe.woodsOpen.measure(up, WORLD_SEED);
  const woods = createWoods(planet, { isClear: () => true, pathMetres: () => 4 });
  const groundAt = (up, metres) => scale(up, surfaceRadius(planet, up) + metres);
  const spots = Array.from({ length: SPOTS }, (_, index) => {
    const [reach, turn] = [(NEAR * Math.sqrt((index + 0.5) / SPOTS)) / radius, index * 2.399963];
    return normalize(add(rift.up, add(scale(rift.across, reach * Math.cos(turn)), scale(rift.inward, reach * Math.sin(turn)))));
  });
  const rises = (up) => {
    const [x, y, z] = scale(up, radius);
    return risesAt({ x, y, z });
  };
  const inThicket = ({ away, being, up: high, looksUp }) => {
    const candidates = spots.filter((up) => woods.thickness(up) > 0.6).sort((one, other) => rises(other) - rises(one)).slice(0, THICKETS_LOOKED_AT);
    const bushesBy = (up) => woods.plotsNear(up, BESIDE).flatMap((plot) => woods.plotAt(plot, 'standing').plants).filter(({ wood, up: own }) => wood === 'flowering thicket' && distanceBetween(own, up) * radius < BESIDE);
    const kindsBy = (up) => new Set(bushesBy(up).map(({ kind }) => kind)).size;
    const fullness = (up) => bushesBy(up).length + 3 * kindsBy(up);
    const sights = candidates.map((middle) => {
      const outward = (way, metres) => normalize(add(middle, scale(way, metres / radius)));
      const crowded = (way) => [away, away - 3].reduce((most, metres) => Math.max(most, rises(outward(way, metres))), 0);
      const way = Array.from({ length: 24 }, (_, turn) => rotateAround(anyPerpendicular(middle), middle, turn * 0.2618)).reduce((best, next) => (crowded(next) < crowded(best) ? next : best));
      return { middle, way, outward, worth: fullness(middle) - IN_THE_WAY * crowded(way) };
    });
    const { middle, way, outward } = sights.reduce((best, sight) => (sight.worth > best.worth ? sight : best));
    return { stand: groundAt(outward(way, being), 0.3), facing: scale(way, -1), eye: groundAt(outward(way, away), high), target: groundAt(middle, looksUp) };
  };
  const beforeBridge = ({ bridge: levels, back, up: high, looksUp }) => {
    const inWoods = planet.recipe.trails.bridgesOf(WORLD_SEED).filter(({ level }) => levels.includes(level.name));
    const { up, ahead, long } = inWoods.reduce((best, one) => (rises(one.up) > rises(best.up) ? one : best));
    const along = (metres) => normalize(add(up, scale(ahead, metres / radius)));
    return { stand: groundAt(along(-long / 2 - 1), 0.5), facing: ahead, eye: groundAt(along(-long / 2 - back), high), target: groundAt(along(long / 2), looksUp) };
  };
  const byChalet = ({ eye, toward }) => {
    const { foot, up, ahead, aside } = planet.recipe.chalet.chaletOf(WORLD_SEED);
    const placed = ([x, y, z]) => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));
    return { stand: groundAt(normalize(placed([-16, 0, -20])), 0.3), facing: ahead, eye: placed(eye), target: placed(toward) };
  };
  const onLake = ({ wades, up: high, looksUp }) => {
    const saltAt = (up) => mostOf(planet.recipe.cover.salt, up, planet.seed);
    const lakes = Array.from({ length: SPOTS }, (_, index) => {
      const y = 1 - (2 * index + 1) / SPOTS;
      const wide = Math.sqrt(1 - y * y);
      return [wide * Math.cos(index * 2.399963), y, wide * Math.sin(index * 2.399963)];
    }).filter((up) => saltAt(up) > 0.5);
    const middle = normalize(lakes.reduce(add));
    const inward = cross(middle, anyPerpendicular(middle));
    const outTo = (metres) => normalize(add(middle, scale(inward, -metres / radius)));
    const shore = Array.from({ length: 200 }, (_, step) => step * 10).findLast((metres) => saltAt(outTo(metres)) > 0.5);
    return { stand: groundAt(outTo(shore - wades - BEING_BEHIND), 0.3), facing: inward, eye: groundAt(outTo(shore - wades), high), target: groundAt(outTo(shore - wades - 60), looksUp) };
  };
  const byRiver = ({ up: high, looksUp }) => {
    const { country, netOf, riverAt } = planet.recipe.rivers;
    const calm = netOf(WORLD_SEED).lines.flatMap((line) => line.slice(4, -12).map((point, index) => ({ ...point, next: line[index + 12] })));
    const worth = ({ half, speed, level, next }) => half - 2 * speed - 6 * Math.abs(level - next.level);
    const { at, next } = calm.reduce((best, point) => (worth(point) > worth(best) ? point : best));
    const [from, to] = [at, next.at].map((spot) => directionIn(country, spot));
    const facing = normalize(add(to, scale(from, -1)));
    const water = radius + riverAt(from, WORLD_SEED).level;
    return { stand: groundAt(normalize(add(from, scale(facing, -9 / radius))), 0.3), facing, eye: scale(from, water + high), target: scale(to, water + looksUp) };
  };
  const beforePeak = ({ fromPeak, up: high, looksUp }) => {
    const heightAt = (up) => surfaceRadius(planet, up);
    const peak = Array.from({ length: PEAK_SPOTS }, (_, index) => {
      const [out, turn] = [6000 * Math.sqrt(index / PEAK_SPOTS), index * 2.399963];
      const east = anyPerpendicular(rift.up);
      return normalize(add(rift.up, scale(add(scale(east, Math.cos(turn)), scale(cross(rift.up, east), Math.sin(turn))), out / radius)));
    }).reduce((best, spot) => (heightAt(spot) > heightAt(best) ? spot : best));
    const east = anyPerpendicular(peak);
    const around = Array.from({ length: 48 }, (_, turn) => normalize(add(peak, scale(add(scale(east, Math.cos(turn * 0.1309)), scale(cross(peak, east), Math.sin(turn * 0.1309))), fromPeak / radius))));
    const from = around.reduce((best, spot) => (heightAt(spot) < heightAt(best) ? spot : best));
    const facing = normalize(add(peak, scale(from, -1)));
    return { stand: groundAt(normalize(add(from, scale(facing, 6 / radius))), 0.5), facing, eye: groundAt(from, high), target: groundAt(peak, looksUp) };
  };
  return ({ wood, wanted, onTrail, metresOverSea, atEdge, up: high, looksUp, ...rest }) => {
    if (rest.bridge) return beforeBridge({ ...rest, up: high, looksUp });
    if (rest.chalet) return byChalet(rest.chalet);
    if (rest.river) return byRiver({ up: high, looksUp });
    if (rest.fromPeak) return beforePeak({ ...rest, up: high, looksUp });
    if (rest.water) return onLake({ ...rest, up: high, looksUp });
    if (rest.thicket) return inThicket({ ...rest, up: high, looksUp });
    const inside = (up) => (atEdge ? 60 * openTo(up) * woods.thickness(up) : HABITAT[wood].inside(countryAt(up, radius, planet.seed)));
    const isGrown = (up) => (atEdge ? openTo(up) > 0 && openTo(up) < 0.1 : woods.thickness(up) > 0.85);
    const loss = (up) => (atEdge ? 0 : Math.abs(inside(up) - wanted)) + (isGrown(up) ? 0 : 1000) + (onTrail ? 20 * Math.min(4, woods.trailMetres(up)) : 0) + (metresOverSea ? 12 * Math.abs(surfaceRadius(planet, up) - seaRadiusOf(planet) - metresOverSea) : 0);
    const up = spots.reduce((best, spot) => (loss(spot) < loss(best) ? spot : best));
    const east = anyPerpendicular(up);
    const ways = Array.from({ length: 16 }, (_, turn) => add(scale(east, Math.cos(turn * 0.3927)), scale(cross(up, east), Math.sin(turn * 0.3927))));
    const ahead = (way, metres) => normalize(add(up, scale(way, metres / radius)));
    const score = onTrail ? (way) => -[2, 4, 6].reduce((sum, metres) => sum + woods.trailMetres(ahead(way, metres)), 0) : (way) => inside(ahead(way, 45));
    const way = ways.reduce((best, next) => (score(next) > score(best) ? next : best));
    return { stand: groundAt(ahead(way, -BEING_BEHIND), 0.5), facing: way, eye: groundAt(up, high), target: groundAt(ahead(way, 12), looksUp) };
  };
}

await mkdir(folder, { recursive: true });
const html = await readFile(page);
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS * 2 });
try {
  const world = await browser.newPage();
  world.on('pageerror', ({ message }) => console.log(`[pageerror] ${message}`));
  world.on('console', (message) => message.type() === 'error' && console.log(`[console] ${message.text().slice(0, 600)}`));
  await world.evaluateOnNewDocument(paintTemplePlainly);
  await world.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await world.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  console.log(`ready, ${process.uptime().toFixed(0)} s in`);
  const standpoint = lookAround(await world.evaluate(async (needsCave) => {
    const { up, across, inward, open } = window.ainaion.roots();
    if (needsCave) await open();
    return { up, across, inward };
  }, views.split(',').some((view) => PLACES[view].chalet === undefined)));
  let isLit = false;
  for (const view of views.split(',')) {
    const { stand, facing, eye, target } = standpoint(PLACES[view]);
    for (const hour of hours.split(',')) {
      const { picture, triangles } = await world.evaluate(async ({ stand, facing, eye, target, hour, size, seconds, detail, settles }) => {
        window.ainaion.perchAt(stand, facing);
        window.ainaion.advance(1);
        document.querySelector(`[data-hour="${hour}"]:not([data-place])`).click();
        for (let second = 0; second < seconds; second++) window.ainaion.advance(1);
        window.ainaion.watchFrom(eye, target);
        for (let picture = 0; picture < (settles?.pictures ?? 0); picture++) await window.ainaion.capture(settles.width, settles.height, detail);
        for (let frame = 0; frame < 2; frame++) {
          window.ainaion.advance(1 / 60);
          await window.ainaion.capture(size.width, size.height, detail);
        }
        return { picture: await window.ainaion.capture(size.width, size.height, detail), triangles: window.ainaion.state().triangles };
      }, { stand, facing, eye, target, hour, size: SIZE, seconds: GROWS_FOR, detail: Number(detail), settles: PLACES[view].chalet && !isLit ? LIGHT_SETTLES : undefined });
      isLit ||= PLACES[view].chalet !== undefined;
      await writeFile(`${folder}/${view}-${hour}.png`, Buffer.from(picture.split(',')[1], 'base64'));
      console.log(`${view} at ${hour}: ${triangles ?? '?'} triangles, ${process.uptime().toFixed(0)} s in`);
    }
  }
  const failure = await world.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
  if (failure) throw new Error(failure);
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
