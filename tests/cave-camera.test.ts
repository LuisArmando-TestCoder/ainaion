/** @central In the caves the camera follows without a cut: whatever way he runs or jumps along the way, neither he nor the eye springs from one frame to the next, never comes to stand inside him or in the rock, and always sees him. Every joint stays a real place beside his hips. Add a place to PLACES when the view cuts somewhere new. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFollowCamera } from '../src/app/follow-camera.ts';
import { createViewHeading } from '../src/app/view-heading.ts';
import { JOINTS } from '../src/engine/body/anatomy.ts';
import { add, distanceBetween, hurried, length, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createCaverns, createSimulation, type Ground, headingToward, PACES, type WalkerIntent } from '../src/engine/physics/index.ts';
import { caveFloorAt, caveSiteNear, caveSpace, FIRST_HOME, layCaveFloorPatiently, planCave, planGallery, PLANET, shapeCave, type Sight, wayPoints } from '../src/engine/world/index.ts';

const TICK = 1 / 60;
const FRAMES = 300;
const SETTLED_AFTER = 20;
const TURNS_BY = { gain: 8, most: 3 } as const;
const MOST = { cut: 0.85, hisStep: 0.3, limbFromHips: 1.3 } as const;
const LEAST = { fromHim: 0.5 } as const;
const PLACES = [0.05, 0.1, 0.18, 0.26, 0.32, 0.4, 0.48, 0.55, 0.63, 0.7, 0.78, 0.86, 0.95] as const;

const plan = planCave();
const shape = shapeCave(plan);
const floor = hurried(layCaveFloorPatiently(shape));
const site = caveSiteNear(FIRST_HOME, { radiusAt: () => PLANET.radius, sea: 0, mountains: [], rockAt: () => 0, isFree: () => true });
const space = caveSpace(site, shape.bounds);
const land: Ground = { under: () => ({ radius: PLANET.radius }), sea: 0 };
const openSky: Sight = { clearShare: () => 1, clear: () => true };
const caverns = createCaverns(space, shape, planGallery());
caverns.open(floor);
const sight = caverns.sight(openSky);
const way = wayPoints(plan);

const GAITS: Readonly<Record<string, (frame: number) => Pick<WalkerIntent, 'forward' | 'jump'>>> = {
  walking: () => ({ forward: PACES.walk }),
  sprinting: () => ({ forward: PACES.sprint }),
  jumping: (frame) => ({ forward: PACES.jog, jump: frame % 50 < 4 }),
};

function follow(place: number, gait: (frame: number) => Pick<WalkerIntent, 'forward' | 'jump'>): void {
  const from = Math.round(place * (way.length - 2));
  const [x, y, z] = way[from]!;
  let next = from + 1;
  const start = space.worldOf([x, caveFloorAt(floor, x, z) ?? y, z]);
  const wantedAt = (at: Vec3): Vec3 => {
    const [hereX, , hereZ] = space.localOf(at);
    while (next < way.length - 1 && Math.hypot(way[next]![0] - hereX, way[next]![2] - hereZ) < 1) next += 1;
    return normalize(tangentPart(add(scale(space.across, way[next]![0] - hereX), scale(space.inward, way[next]![2] - hereZ)), normalize(at)));
  };
  const facing = wantedAt(start);
  const simulation = createSimulation(land, start, facing, undefined, undefined, undefined, undefined, caverns);
  const camera = createFollowCamera(sight, 1);
  const view = createViewHeading(facing);
  let before: Vec3 | null = null;
  let wasAt = simulation.walker().position;
  for (let frame = 0; frame < FRAMES; frame++) {
    const walker = simulation.walker();
    const turn = Math.max(-TURNS_BY.most, Math.min(TURNS_BY.most, headingToward(walker, wantedAt(walker.position)) * TURNS_BY.gain));
    simulation.step({ ...gait(frame), turn }, TICK);
    const [now, body] = [simulation.walker(), simulation.body()];
    const looking = frame === 0 ? facing : normalize(sub(camera.pose().target, camera.pose().eye));
    camera.update(now, { heading: view.step(now, looking, false, TICK), yaw: 0, pitch: 0, zoom: 1, resting: false, carriedBy: simulation.climbing.now()?.carriedBy, overSteps: simulation.overSteps() }, TICK);
    const { eye, target } = camera.pose();
    for (const joint of JOINTS) {
      const metres = distanceBetween(body[joint], body.pelvis);
      assert.ok(Number.isFinite(length(body[joint])) && metres < MOST.limbFromHips, `the ${joint} is ${metres.toFixed(2)} m from his hips in frame ${frame}`);
    }
    const hisStep = distanceBetween(now.position, wasAt);
    assert.ok(hisStep < MOST.hisStep, `he himself sprang ${hisStep.toFixed(2)} m in frame ${frame}`);
    wasAt = now.position;
    const besideHim = sub(eye, now.position);
    if (before && frame > SETTLED_AFTER) {
      const cut = distanceBetween(besideHim, before);
      assert.ok(cut < MOST.cut, `the eye sprang ${cut.toFixed(2)} m in frame ${frame}`);
    }
    before = besideHim;
    assert.ok(distanceBetween(eye, target) > LEAST.fromHim, `the eye stands ${distanceBetween(eye, target).toFixed(2)} m from his chest in frame ${frame}`);
    assert.equal(sight.clearShare(target, eye), 1, `rock hides him in frame ${frame}`);
  }
}

for (const place of PLACES) {
  for (const [name, gait] of Object.entries(GAITS)) test(`${name} from ${place} along the way, the camera never cuts`, () => follow(place, gait));
}
