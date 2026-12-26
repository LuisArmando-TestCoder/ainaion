/** @central The empty ship as company: sent up it climbs over the clouds and stays near without coming low, called it lands beside the being with its tail toward him, nothing it does jumps, and nothing of it is drawn while it cannot be seen. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type CompanyHands, createShipCompany, type ShipCompany } from '../src/app/ship-company.ts';
import { anyInView, ballsOf, GREAT_PIECE_FLOATS, packPieces } from '../src/engine/gpu/great-ship-pass.ts';
import { PUFF_FLOATS } from '../src/engine/gpu/shaders/plume.wgsl.ts';
import { puffsInView } from '../src/engine/gpu/plume-pass.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { facingTurn } from '../src/engine/math/pose.ts';
import { add, cross, distanceBetween, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/vec3.ts';
import { COMPANY, groundMetres } from '../src/engine/physics/ship-company.ts';
import { type Craft, type FlightSpace, noseOf, standingCraft, topOf } from '../src/engine/physics/spaceflight.ts';
import { GREAT_PIECES, GREAT_SHIP } from '../src/engine/world/great-ship.ts';

const STEP = 1 / 60;
const SEA = 425;
const ground = (direction: Vec3): number => 432 + 5 * Math.sin(direction[0] * 9) * Math.cos(direction[2] * 7);
const space: FlightSpace = { surfaceRadius: ground, seaRadius: SEA, rooms: [] };
const land = { isFree: () => true, isOpenWay: () => true, groundRadius: ground, seaRadius: SEA };
const HOME: Vec3 = normalize([0.2, 1, 0.1]);
const FORWARD: Vec3 = normalize(tangentPart([1, 0, 0], HOME));
const walkedTo = (metres: number): Vec3 => normalize(rotateAround(HOME, normalize(cross(HOME, FORWARD)), metres / 420));
const standing = (direction: Vec3): Vec3 => scale(direction, ground(direction));
const parkedAt = (direction: Vec3): Craft => standingCraft({ at: scale(direction, ground(direction) + GREAT_SHIP.standsAt), turn: facingTurn(tangentPart([0, 0, 1], direction), direction) });

interface Flight { readonly craft: Craft; readonly company: ShipCompany; readonly seconds: number }

function flown(company: ShipCompany, from: Craft, seconds: number, hands: (t: number) => Partial<CompanyHands>, until: (company: ShipCompany) => boolean = () => false, watch: (craft: Craft, before: Craft, t: number) => void = () => undefined): Flight {
  let craft = from;
  let t = 0;
  for (; t < seconds && !until(company); t += STEP) {
    const before = craft;
    craft = company.step(craft, { calls: false, mayCall: true, being: standing(HOME), forward: FORWARD, hatch: 0, ...hands(t) }, STEP);
    watch(craft, before, t);
  }
  return { craft, company, seconds: t };
}
const once = (t: number): Partial<CompanyHands> => ({ calls: t === 0 });
const sentUp = (watch?: (craft: Craft, before: Craft) => void): Flight => flown(createShipCompany(land, space), parkedAt(walkedTo(12)), 60, once, (company) => company.stage() === 'above', watch);

test('sent up, it leaves smoothly, reaches its height soon, and stays over the being without coming low', () => {
  let [hardest, fastestTurn] = [0, 0];
  const watch = (craft: Craft, before: Craft): void => {
    hardest = Math.max(hardest, distanceBetween(craft.velocity, before.velocity) / STEP);
    fastestTurn = Math.max(fastestTurn, distanceBetween(noseOf(craft), noseOf(before)) / STEP);
  };
  const { craft, company, seconds } = sentUp(watch);
  assert.equal(company.stage(), 'above');
  assert.ok(seconds < 22, `${seconds.toFixed(1)} s to climb`);
  let [nearest, farthest, lowest] = [Infinity, 0, Infinity];
  flown(company, craft, 240, (t) => ({ being: standing(walkedTo(t * 5)) }), undefined, (now, before, t) => {
    watch(now, before);
    if (t < 30) return;
    const away = groundMetres(now.at, walkedTo(t * 5));
    [nearest, farthest, lowest] = [Math.min(nearest, away), Math.max(farthest, away), Math.min(lowest, length(now.at) - SEA)];
  });
  assert.ok(lowest > COMPANY.height - 25, `came as low as ${lowest.toFixed(0)} m`);
  assert.ok(farthest < COMPANY.ringMetres * 1.7 && nearest > COMPANY.ringMetres * 0.4, `${nearest.toFixed(0)} to ${farthest.toFixed(0)} m away`);
  assert.ok(hardest < 90, `${hardest.toFixed(0)} m/s²`);
  assert.ok(fastestTurn < 1.6, `${fastestTurn.toFixed(2)} rad/s`);
});

test('called, it comes down beside him, tail toward him, and stands level', () => {
  const { craft, company } = sentUp();
  const above = flown(company, craft, 40, () => ({}));
  let hardest = 0;
  const down = flown(company, above.craft, 60, once, (now) => now.stage() === 'ground', (now, before, t) => {
    if (t > STEP && now.mode !== 'standing') hardest = Math.max(hardest, distanceBetween(now.velocity, before.velocity) / STEP);
  });
  const being = standing(HOME);
  assert.equal(down.craft.mode, 'standing');
  assert.ok(down.seconds > 8 && down.seconds < 26, `${down.seconds.toFixed(1)} s to come down`);
  const metres = distanceBetween(down.craft.at, being);
  assert.ok(metres > 20 && metres < 45, `${metres.toFixed(0)} m away`);
  assert.ok(dot(noseOf(down.craft), normalize(sub(down.craft.at, being))) > 0.85, 'its tail is not toward him');
  assert.ok(dot(topOf(down.craft), normalize(down.craft.at)) > 0.97);
  assert.ok(hardest < 90, `${hardest.toFixed(0)} m/s²`);
});

test('left on the other side of the world, or lost by a leap of the being, it is soon there', () => {
  const called = flown(createShipCompany(land, space), parkedAt(scale(HOME, -1)), STEP / 2, once);
  const far = flown(called.company, called.craft, 60, () => ({}), (company) => company.stage() === 'ground');
  assert.ok(groundMetres(far.craft.at, HOME) < 60 && far.seconds < 32, `${far.seconds.toFixed(1)} s`);
  const { craft, company } = sentUp();
  const lost = flown(company, craft, 25, () => ({ being: standing(scale(HOME, -1)) }));
  assert.ok(groundMetres(lost.craft.at, scale(HOME, -1)) < COMPANY.ringMetres * 2);
});

test('with no open ground, or from a place without sky, it stays up and says so', () => {
  const { craft, company } = sentUp();
  const after = flown(company, craft, 1, (t) => ({ calls: t === 0, mayCall: false }));
  assert.equal(company.stage(), 'above');
  assert.ok(company.foundNoGround());
  assert.ok(length(after.craft.at) - SEA > COMPANY.height - 25);
});

test('called again while it comes, it goes back up; an open hatch keeps it on the ground', () => {
  const { craft, company } = sentUp();
  const coming = flown(company, craft, 3, once);
  assert.equal(company.stage(), 'coming');
  flown(company, coming.craft, 40, once, (now) => now.stage() === 'above');
  assert.equal(company.stage(), 'above');
  assert.equal(flown(createShipCompany(land, space), parkedAt(walkedTo(12)), 8, (t) => ({ calls: t === 0, hatch: 0.5 })).craft.mode, 'standing');
});

test('nothing of the ship is drawn out of sight, and all of it counts when it is in sight', () => {
  const at = scale(walkedTo(110), SEA + COMPANY.height);
  const pose = { at, turn: facingTurn(FORWARD, HOME), size: GREAT_SHIP.size };
  const pieces = new Float32Array(GREAT_PIECE_FLOATS);
  packPieces(GREAT_PIECES.map(({ centre }) => ({ pose: { ...pose, at: add(at, centre) }, tone: 1, heat: 0, power: 1, isPrinted: false })), pieces);
  const balls = ballsOf(pieces);
  assert.equal(balls.length, GREAT_PIECES.length);
  const camera = scale(HOME, ground(HOME) + 3);
  const lens = (target: Vec3, eye = camera): { camera: Vec3; viewProjection: ReturnType<typeof multiply> } => ({ camera: eye, viewProjection: multiply(perspectiveReversedInfinite(1, 1.7, 0.1), lookAt(eye, target, normalize(eye))) });
  assert.ok(anyInView(balls, lens(at)));
  assert.ok(!anyInView(balls, lens(add(camera, FORWARD))), 'looking level');
  assert.ok(!anyInView(balls, lens(add(camera, scale(FORWARD, -1)))), 'looking away');
  assert.ok(!anyInView(balls, lens(at, scale(HOME, -430))), 'behind the planet');
  packPieces([], pieces);
  assert.equal(ballsOf(pieces).length, 0);
  const puffs = new Float32Array(PUFF_FLOATS);
  puffs.set([...at, 0.5, 0, 3, 0]);
  assert.ok(puffsInView(puffs, 1, lens(at)));
  assert.ok(!puffsInView(puffs, 1, lens(add(camera, scale(FORWARD, -1)))) && !puffsInView(puffs, 0, lens(at)));
});
