/** @central The poncho: its stripes fill its width, its net reads the sewn cloth without a gap, its fringe thins evenly, and it fits both bodies. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BODIES, BODY_NAMES, createSkinning, fleshOf, wornFrame } from '../src/engine/body/index.ts';
import { GRAVITY } from '../src/engine/gravity/index.ts';
import { FRINGE, fringeAlong, hemmedSheet, tasselsLeft, thinnedFringe } from '../src/engine/mappings/geometry/index.ts';
import { PIECES, PONCHO, PONCHO_EDGES, PONCHO_STRIPES, ponchoCut, sizeFor, PONCHO_WOVEN } from '../src/engine/world/garments/poncho.ts';
import { COLLAR, collarOn } from '../src/engine/world/garments/collar.ts';
import { distanceBetween } from '../src/engine/math/index.ts';
import { createWornCloths } from '../src/engine/world/garments/worn-cloths.ts';
import { PONCHO_STRIDE, PONCHO_NET, ponchoNet } from '../src/engine/world/garments/poncho-net.ts';

const close = (a: number, b: number, by: number): boolean => Math.abs(a - b) <= by;

test('the stripes reach from the neck to the cuff', () => {
  const wide = PONCHO_STRIPES.reduce((sum, stripe) => sum + stripe.wide, 0);
  assert.ok(wide >= PONCHO.reach && wide < PONCHO.reach + PONCHO.fringe);
});

for (const body of Object.values(BODIES)) {
  test(`the two pieces meet along their seams on a body ${body.stature} metres tall, and the net goes on over them`, () => {
    const size = sizeFor(body);
    const { cell, panels, seams } = ponchoCut(size);
    for (const { from, to, long } of seams) {
      for (const along of [0, long / 2, long]) {
        const [a, b] = [panels[from.panel]!.laid(0, from.start + along), panels[to.panel]!.laid(panels[to.panel]!.wide, to.start + along)];
        assert.ok(a.every((value, axis) => close(value, b[axis]!, 1e-9)));
      }
    }
    const places = panels.flatMap((_, panel) => Array.from({ length: PONCHO_NET.rows + 1 }, (__, row) => Array.from({ length: PONCHO_NET.columns + 1 }, (___, column) => ({ panel, across: column * cell, down: row * cell }))).flat());
    const flat = places.flatMap(({ panel, across, down }) => [across - panel * panels[1]!.wide, down, 0]);
    const net = ponchoNet(places, size)(flat);
    for (let panel = 0; panel < 2; panel++) {
      for (let row = 0; row < PONCHO_STRIDE.rows; row++) {
        for (let column = 0; column < PONCHO_STRIDE.columns; column++) {
          const point = ((panel * PONCHO_STRIDE.rows + row) * PONCHO_STRIDE.columns + column) * 4;
          assert.ok(close(net[point]!, (column - PONCHO_NET.rim) * cell - panel * panels[1]!.wide, 1e-5));
          assert.ok(close(net[point + 1]!, (row - PONCHO_NET.rim) * cell, 1e-5));
        }
      }
    }
  });
}

test('every corner of the woven cloth lies on the loom, and its hem closes the two faces', () => {
  for (const piece of PONCHO_WOVEN) {
    const { corners, triangles } = hemmedSheet(piece, 0.05);
    assert.ok(corners.every(([across, down, rim]) => across >= 0 && across <= PIECES.wide && down >= 0 && down <= PIECES.tall && rim >= 0 && rim <= 1));
    assert.ok(corners.filter(([, , rim]) => rim === 0).length > 0);
    assert.ok(triangles.flat().every((corner) => corner < corners.length));
  }
});

test('a fringe seen from afar halves its tassels again and again, and stays as wide in all', () => {
  const tassels = fringeAlong(PONCHO_EDGES[0]!, PONCHO.tassels.apart);
  for (let halved = 1; halved <= FRINGE.mostHalved; halved++) assert.ok(close(tasselsLeft(tassels, halved), tassels.length / 2 ** halved, 3));
  assert.equal(thinnedFringe(PONCHO.tassels.wide, 1e-6), 0);
  assert.equal(thinnedFringe(PONCHO.tassels.wide, 1), FRINGE.mostHalved);
});

test('a poncho hangs from the shoulders of both bodies, and is let go when it is taken off', () => {
  const moved = createWornCloths();
  const wearers = BODY_NAMES.map((body, who) => {
    const { rest } = BODIES[body];
    const bones = createSkinning(BODIES[body]).boneDualQuaternions(rest);
    return { who, body, around: { gravity: [0, -GRAVITY, 0], wind: [0, 0, 0], limbs: fleshOf(body, bones), bodies: [], wearer: wornFrame(rest), pins: collarOn(body, bones), pixel: 0.02 } } as const;
  });
  for (const { body, net } of moved({ passed: 0, wearers })) {
    const heights = Array.from(net).filter((_, place) => place % 4 === 1);
    const shoulders = BODIES[body].rest.shoulderL[1] - BODIES[body].rest.pelvis[1];
    assert.ok(Math.max(...heights) > shoulders, `the poncho slid off the shoulders of the ${body} body`);
  }
  assert.equal(moved({ passed: 1 / 60, wearers: wearers.slice(0, 1) }).length, 1);
  assert.equal(moved({ passed: 1 / 60, wearers: [] }).length, 0);
});

test('the collar lies close round the neck of both bodies, as long as its cloth', () => {
  for (const body of BODY_NAMES) {
    const { rest } = BODIES[body];
    const held = collarOn(body, createSkinning(BODIES[body]).boneDualQuaternions(rest));
    const cell = PONCHO.cell * sizeFor(BODIES[body]);
    assert.ok(held.every(([x, , z]) => Math.hypot(x - rest.neck[0], z - rest.neck[2]) < 0.11));
    for (const side of [0, 1]) {
      const along = [held[0]!, ...held.slice(1 + side * COLLAR.cells, 1 + (side + 1) * COLLAR.cells)];
      along.slice(1).forEach((at, before) => assert.ok(close(distanceBetween(at, along[before]!), cell, 0.01)));
    }
  }
});
