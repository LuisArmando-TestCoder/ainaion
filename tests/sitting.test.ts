/** @central Every place to sit can be used: the being finds its way to it from wherever the help is shown, sits down without passing through the seat or bending a joint too far, rests, and gets up clear of it at any movement. The staff on its back stays out of the seat, and the camera comes to rest on the view. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFollowCamera } from '../src/app/follow-camera.ts';
import { createSeatHint, RESTING_HELP } from '../src/app/resting.ts';
import { steerIntent, STILL } from '../src/app/steering.ts';
import { createViewHeading } from '../src/app/view-heading.ts';
import { JOINTS, LIMB } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { add, cross, distanceBetween, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { besideSeat, createGliding, createSeating, createSimulation, createTimbers, type Ground, type Simulation } from '../src/engine/physics/index.ts';
import { buildPlanet, isLowSeat, type RestingPlace, restingPlacesOf, SHRINE, surfaceRadius, templeOn, templeTopAt, withGalleries } from '../src/engine/world/index.ts';

const STEP = 1 / 60;
const planet = buildPlanet(7);
const temple = templeOn(planet)!;
const places = restingPlacesOf(temple);
const land: Ground = { under: (direction) => ({ radius: Math.max(surfaceRadius(planet, direction), templeTopAt(temple, direction)) }) };
const work = withGalleries({ decks: [], pieces: [], sites: [], loose: [], feet: [], swaying: 0 }, temple);
const bench = places.find(({ half }) => half === SHRINE.bench.half)!;
const cushion = places.find(isLowSeat)!;

interface Visit {
  readonly simulation: Simulation;
  readonly place: RestingPlace;
  readonly pass: (seconds: number, ahead?: number, each?: () => void) => void;
}

function visit(place: RestingPlace, [across, out]: readonly [number, number], hasStaff = false, met?: Simulation): Visit {
  const up = normalize(place.at);
  const gliding = createGliding(null);
  if (hasStaff) gliding.give();
  const simulation = met ?? createSimulation(land, up, undefined, undefined, undefined, createTimbers(work), gliding, undefined, createSeating(() => places));
  simulation.teleport(normalize(add(place.at, add(scale(cross(up, place.faces), across), scale(place.faces, out)))), place.faces);
  const pass = (seconds: number, ahead = 0, each: () => void = () => undefined): void => {
    for (let t = 0; t < seconds; t += STEP) {
      simulation.step(steerIntent({ ...STILL, ahead }, place.faces, simulation.walker()), STEP);
      each();
    }
  };
  pass(0.3);
  return { simulation, place, pass };
}

function seated(visited: Visit, each?: () => void): number {
  const { simulation, pass } = visited;
  assert.ok(simulation.tendAtHand(), 'the being could not go to the seat');
  let seconds = 0;
  while (simulation.seating.share() < 1 && seconds < 14) {
    pass(STEP / 2, 0, each);
    seconds += STEP;
  }
  assert.equal(simulation.seating.share(), 1, `not seated after ${seconds.toFixed(1)} s, ${besideSeat(visited.place, simulation.walker().position).map((metres) => metres.toFixed(2)).join(', ')}`);
  return seconds;
}

test('the temple has seats of both kinds, each with a view and room for the legs', () => {
  assert.ok(places.filter(isLowSeat).length >= 20 && places.filter((place) => !isLowSeat(place)).length >= 35);
  for (const { at, faces } of places) assert.ok(Math.abs(dot(faces, normalize(at))) < 1e-9 && Math.abs(Math.hypot(...faces) - 1) < 1e-9);
});

test('wherever the help is shown round a seat, the being gets there and sits down without a leap', () => {
  const simulation = createSimulation(land, normalize(bench.at), undefined, undefined, undefined, createTimbers(work), createGliding(null), undefined, createSeating(() => places));
  let tried = 0;
  places.forEach((place, index) => {
    const beside = place.half + 0.9;
    const starts = [[0, 1.4], [0.3, -1.2], [beside, 0.2], [-beside, 0.2]] as const;
    for (const start of [starts[index % 2]!, starts[2 + (index % 2)]!]) {
      const visited = visit(place, start, false, simulation);
      const [x, y, z] = besideSeat(place, simulation.walker().position);
      if (Math.abs(y) > 0.4 || Math.hypot(x - start[0], z - start[1]) > 0.3 || !simulation.atHand()) continue;
      let before = simulation.body().pelvis;
      const seconds = seated(visited, () => {
        assert.ok(distanceBetween(simulation.body().pelvis, before) < 0.04, `${index} from ${start.join(', ')} leaps ${distanceBetween(simulation.body().pelvis, before).toFixed(2)} m at ${simulation.seating.share().toFixed(2)}, ${besideSeat(place, simulation.walker().position).map((metres) => metres.toFixed(2)).join(', ')}`);
        before = simulation.body().pelvis;
      });
      assert.ok(seconds < 9.5, `${index} from ${start.join(', ')} took ${seconds.toFixed(1)} s`);
      tried += 1;
    }
  });
  assert.ok(tried > 80, `${tried} ways`);
});

test('sitting down and getting up never bends a joint too far, never jumps, and never passes through the seat', () => {
  for (const place of [bench, cushion]) {
    const visited = visit(place, [0, 1.4]);
    const { simulation, pass } = visited;
    let before = simulation.body();
    const watch = (): void => {
      const body = simulation.body();
      const isSeated = simulation.seating.isSeated();
      const stepped = before;
      before = body;
      if (!isSeated) return;
      for (const joint of JOINTS) assert.ok(distanceBetween(body[joint], stepped[joint]) < 0.09, `${joint} jumps at ${simulation.seating.share().toFixed(2)}`);
      if (simulation.seating.share() > 0.3) assert.ok(worstExcess(body).degrees < 3, `${worstExcess(body).limit.pivot} bent ${worstExcess(body).degrees.toFixed(1)} degrees too far`);
      for (const joint of JOINTS) {
        const [x, y, z] = besideSeat(place, body[joint]);
        const isOver = Math.abs(z) < place.deep - 0.02 && Math.abs(x) < Math.max(place.half, place.deep * 0.6);
        if (isOver && simulation.seating.share() > 0.45) assert.ok(y > place.tall - 0.03, `${joint} is ${(place.tall - y).toFixed(2)} m inside the seat`);
        assert.ok(y > 0, `${joint} is in the floor`);
      }
    };
    seated(visited, watch);
    pass(4, 0, watch);
    const [, high] = besideSeat(place, simulation.body().pelvis);
    assert.ok(high - place.tall > 0.1 && high - place.tall < 0.45, `the hips rest ${(high - place.tall).toFixed(2)} m over the seat`);
    pass(3, 1, watch);
    assert.ok(!simulation.seating.isSeated());
  }
});

test('on a bench the feet stay flat where they are, and the hands lie on the thighs', () => {
  const visited = visit(bench, [0.4, 1.3]);
  seated(visited);
  const body = visited.simulation.body();
  for (const side of ['L', 'R'] as const) {
    assert.ok(Math.abs(besideSeat(bench, body[`ankle${side}`])[1] - LIMB.ankleHeight) < 0.02);
    const [hip, knee, wrist] = [body[`hip${side}`], body[`knee${side}`], body[`wrist${side}`]];
    const along = dot(sub(wrist, hip), normalize(sub(knee, hip)));
    assert.ok(along > 0.1 && along < 0.4);
    assert.ok(distanceBetween(wrist, add(hip, scale(normalize(sub(knee, hip)), along))) < 0.17);
  }
});

test('any movement gets the being up, but keys still held from the walk do not', () => {
  const visited = visit(bench, [0, 1.4]);
  const { simulation, pass } = visited;
  assert.ok(simulation.tendAtHand());
  pass(1.2, 1);
  pass(9);
  assert.equal(simulation.seating.share(), 1);
  pass(20);
  assert.equal(simulation.seating.share(), 1, 'it stays as long as nobody moves');
  assert.ok(!simulation.turnWings() && !simulation.turnStaff());
  pass(0.1, 1);
  pass(2.5);
  assert.ok(!simulation.seating.isSeated() && simulation.isOnFoot());
  const [x, , z] = besideSeat(bench, simulation.walker().position);
  assert.ok(Math.abs(x) > bench.half || Math.abs(z) > bench.deep, 'it stands clear of the bench');
  const from = simulation.walker().position;
  pass(1, 1);
  assert.ok(distanceBetween(from, simulation.walker().position) > 0.4, 'it walks on');
  const other = visit(bench, [0, 1.4]);
  seated(other);
  assert.ok(other.simulation.tendAtHand(), 'the same key gets it up');
  other.pass(2);
  assert.ok(!other.simulation.seating.isSeated());
});

test('the staff on the back stays out of the seat and off the floor', () => {
  for (const place of [bench, cushion]) {
    const visited = visit(place, [0, 1.4], true);
    const { simulation, pass } = visited;
    assert.ok(simulation.turnStaff());
    pass(3.2);
    assert.equal(simulation.gliding.stage(), 'hand');
    seated(visited);
    pass(1);
    assert.equal(simulation.gliding.stage(), 'back');
    for (const { from, to, radius } of simulation.gliding.rods()) for (const end of [from, to]) assert.ok(besideSeat(place, end)[1] > place.tall + radius, `${besideSeat(place, end)[1]}`);
  }
});

test('setting the being down elsewhere leaves the seat', () => {
  const visited = visit(cushion, [0, 1.2]);
  seated(visited);
  visited.simulation.teleport(normalize(bench.at));
  visited.pass(0.2);
  assert.ok(!visited.simulation.seating.isSeated());
});

test('the camera turns to the view, opens and lets one look around', () => {
  const visited = visit(bench, [0, 1.4]);
  const { simulation, place } = visited;
  const up = normalize(place.at);
  const view = createViewHeading(scale(place.faces, -1));
  const camera = createFollowCamera({ clearShare: () => 1, clear: () => true }, 0.5);
  seated(visited);
  camera.update(simulation.walker(), { heading: scale(place.faces, -1), yaw: 0, pitch: 0, zoom: 0.5, resting: false }, 0);
  let heading: Vec3 = place.faces;
  const look = (seconds: number, looking: boolean): void => {
    for (let t = 0; t < seconds; t += STEP) {
      const { eye, target } = camera.pose();
      heading = view.step(simulation.walker(), normalize(tangentPart(sub(target, eye), up)), looking, STEP, undefined, simulation.seating.faces());
      camera.update(simulation.walker(), { heading, yaw: 0, pitch: 0, zoom: 0.5, resting: true, seated: true }, STEP);
    }
  };
  look(12, false);
  assert.ok(dot(heading, place.faces) > 0.99, 'it looks where the seat looks');
  assert.ok(camera.pose().fieldOfView > 1, 'it opens');
  assert.ok(camera.states().includes('seat') && !camera.states().includes('rest'));
});

test('the help says how to sit when a seat is in reach, how to get up at first, and then leaves the view alone', () => {
  const hint = createSeatHint();
  assert.equal(hint.step(false, null, 1), 'none');
  assert.equal(hint.step(false, { does: 'sit' }, 1), 'sit');
  assert.equal(hint.step(false, { does: 'put' }, 1), 'put');
  assert.equal(hint.step(true, null, 1), 'rise');
  assert.equal(hint.step(true, null, RESTING_HELP.shownFor), 'none');
});
