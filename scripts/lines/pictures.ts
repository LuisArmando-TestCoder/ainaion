/** @central One picture for every entry of the menu, arranged from the world's own low-poly forms. A picture names its form, how long one round of its movement takes, whether it turns all the way or only sways, and what moves it when that is not time. To give a new entry its picture, add it here under the entry's group and name. */
import type { Vec3 } from '../../src/engine/math/index.ts';
import { fallingAs, figurePart, flownBy, giant, leaping, sliding, standingStill, walking, wendigo, whale } from './beings.ts';
import type { BodyName } from '../../src/engine/body/index.ts';
import type { CheatHour, CheatPlace } from '../../src/app/cheats.ts';
import type { Switch } from '../../src/app/menu-panel.ts';
import { FLYING_LENS_BODY } from '../../src/engine/world/flying-lens-row.ts';
import { ballsAndEdges, type Movement } from '../../src/app/pictures/line-form.ts';
import { bounds, centred, type Form, joined, listed, moved, moving, placed, placing, standing, strand, strandMoving } from './form.ts';
import { circle, coasts, falling, globe, groundAt, type Ground, meadowUp, moon, placeUp, sea, shapedGround, spreading, star, streak, sun } from './lands.ts';
import { ball, blade, boat, butterfly, drum, flower, furniture, gliderForm, greatShip, hoverboard, medusa, oars, pillar, portal, rock, sanctuary, ship, shipPart, tailward, tree, treeOfLight } from './things.ts';
import { grassOn, on, scattered, stood, strewn, TURN, wave } from './setting.ts';
import { blueTreeOfLight, glowingThreads, greatCavern, hallOfPillars, hangingBoat, hotelInRock, lampsInWater, paintedDome, readingRoom, straightTunnel, sunkenForest, templeInCave } from './deep-lands.ts';
import { PALACE_ROOMS } from './palace-rooms.ts';
import { autumnCrown, beneathRoots, bridgeOf, chaletByLake, palaceAloft, coastInMist, fall, fortress, goldenValley, meeting, peak, plank, spring, stream, tangle } from './voluna-lands.ts';

export interface LinePicture extends Movement {
  readonly form: Form;
}

const picture = (form: Form, { seconds = 6, sways = false, beat = 'time', pitch = 0.3 }: Partial<Movement> = {}): LinePicture => ({ form, seconds, sways, beat, pitch });
const room: Partial<Movement> = { pitch: 0.16, sways: true };
const nightSky = (high: number, size = 0.2): Form => joined(moon([0.42, high, -0.1], size), star([-0.55, high + 0.08, 0.1], 0.07), star([-0.1, high + 0.22, -0.3], 0.05, 0.4), star([-0.8, high - 0.2, -0.2], 0.05, 0.7));

const waterMolecule = (): Form => ballsAndEdges([{ at: [0, 0.16, 0], size: 0.4 }, { at: [0.76, -0.42, 0], size: 0.26 }, { at: [-0.76, -0.42, 0], size: 0.26 }], [[0, 1], [0, 2]], 1);

const roundTheWorld = (): Form => {
  const orbit = (share: number): Vec3 => [0.94 * Math.sin(TURN * share), 0.94 * Math.cos(TURN * share), 0];
  const fallen = strand(listed(10, (share): Vec3 => [0.62 * Math.sin(0.8 * share), 0.94 * Math.cos(0.8 * share) - 0.42 * share ** 2, 0]));
  return joined(globe(0.62), circle([0, 0, 0], 0.94, 40), fallen, moving(ball(0.09, 0.09, 1), (share) => ([x, y, z]) => {
    const [across, up] = orbit(share);
    return [x + across, y + up, z];
  }));
};

const dunes = (): Ground => groundAt(placeUp('sand'), { metres: 34, relief: 3, most: 0.1, shaped: (x, z, height) => height + 0.2 * Math.abs(Math.sin(2.1 * x + 0.9 * z + 0.6)) ** 1.6 - 0.1 });
const meadow = (): Ground => groundAt(meadowUp(), { metres: 30, relief: 4, most: 0.1 });
const snowfield = (): Ground => groundAt(placeUp('snow'), { metres: 40, relief: 3, most: 0.14 });

const sand = (): Form => dunes().form;
const grass = (): Form => {
  const ground = meadow();
  return joined(ground.form, grassOn(ground, 46, 1, 0.34), ...strewn(6, 2.2, 0.2, 0.75).map(([x, z], index) => flower(on(ground, x, z), 0.5 + 0.18 * scattered(index, 9), 5, index / 6)));
};
const snow = (): Form => {
  const ground = snowfield();
  return joined(ground.form, stood(furniture('violet pine', 200), 1.15, ground, 0.28, 0.05), stood(furniture('violet pine', 140), 0.72, ground, -0.5, 0.3, 2), stood(furniture('plum crown', 60), 0.55, ground, -0.12, -0.6, 1), falling(16, 1.5, 0.95, 0.055));
};
const water = (): Form => joined(sea({ rings: 6, tall: 0.09, level: 0.45 }), ...[0.05, -0.35].map((level, index) => circle([0, level, 0], 0.98 - 0.16 * (index + 1), 26, 'y')), ...listed(12, (_, index) => strand([[0.97 * Math.cos((TURN * index) / 12), 0.45, 0.97 * Math.sin((TURN * index) / 12)], [0.66 * Math.cos((TURN * index) / 12), -0.35, 0.66 * Math.sin((TURN * index) / 12)]])));

const wood = (): Form => {
  const ground = meadow();
  return joined(ground.form, stood(tree('weeper', 3, { boughs: 5, clumps: 8 }), 1.5, ground, 0.3, -0.12), stood(tree('leaner', 14, { boughs: 4, clumps: 6 }), 1.05, ground, -0.5, 0.3, 1), grassOn(ground, 18, 4, 0.16));
};
const giantForest = (): Form => {
  const ground = meadow();
  const trunks = [[-0.72, -0.3, 1.5], [-0.3, -0.5, 1.6], [0.16, -0.36, 1.7], [0.6, -0.42, 1.55]] as const;
  return joined(ground.form, ...trunks.map(([x, z, tall], index) => stood(tree('crown', 5 + index, { boughs: 4, clumps: 5 }), tall, ground, x, z)), stood(tree('leaner', 21, { boughs: 4, clumps: 5 }), 0.5, ground, -0.1, 0.35), grassOn(ground, 16, 6, 0.14));
};
const prairie = (): Form => {
  const ground = groundAt(meadowUp(), { metres: 90, relief: 6, most: 0.1, shaped: (x, z, height) => height + 0.17 * Math.sin(2.4 * z + 0.9 * x + 0.5) + 0.06 * Math.sin(5.2 * z - 1.4 * x) });
  return joined(ground.form, grassOn(ground, 60, 6, 0.13));
};
const jungle = (): Form => {
  const ground = meadow();
  const globe = [-0.85, -0.6, -0.3, 0, 0.3, 0.6, 0.85].map((high) => circle([-0.34, 0.72 + 0.4 * high, -0.6], 0.4 * Math.sqrt(1 - high * high), 32, 'y'));
  const fern = (x: number, z: number, tall: number): Form => {
    const [footX, footY, footZ] = on(ground, x, z);
    return joined(strand([[footX, footY, footZ], [footX, footY + tall, footZ]]), ...listed(9, (_, index) => strand(listed(8, (share): Vec3 => {
      const turn = (TURN * index) / 9;
      return [footX + Math.cos(turn) * share * tall * 0.8, footY + tall * (1 + 0.45 * Math.sin(2.2 * share) - 0.75 * share * share), footZ + Math.sin(turn) * share * tall * 0.8];
    }))));
  };
  return joined(ground.form, ...globe, stood(tree('crown', 14, { boughs: 5, clumps: 8 }), 1.35, ground, 0.34, -0.1), fern(-0.42, 0.3, 0.42), fern(0.18, 0.62, 0.3), fern(-0.7, -0.15, 0.3), grassOn(ground, 16, 6, 0.14));
};
const trail = (): Form => {
  const winding = (z: number): number => 0.34 * Math.sin(2.6 * z + 0.4);
  const ground = groundAt(meadowUp(), { metres: 30, relief: 4, most: 0.1, shaped: (x, z, height) => height - 0.07 * Math.exp(-(((x - winding(z)) / 0.2) ** 2)) });
  const edge = (side: number): Form => strand(listed(16, (share) => {
    const z = 1.88 * (share - 0.5);
    const x = winding(z) + side * 0.17;
    return on(ground, x, z, -0.012);
  }));
  const beside = strewn(34, 3, 0.1, 0.92).filter(([x, z]) => Math.abs(x - winding(z)) > 0.27);
  return joined(ground.form, edge(1), edge(-1), ...listed(7, (share, index) => {
    const z = 1.7 * (share - 0.5);
    return placed(circle([0, 0, 0], 0.06, 6, 'y'), { at: on(ground, winding(z) + 0.05 * (index % 2 === 0 ? 1 : -1), z, -0.015) });
  }), ...beside.map(([x, z], index) => blade(on(ground, x, z), 0.26 + 0.14 * scattered(index, 3), 0.3, TURN * scattered(index, 5), scattered(index, 6))), stood(tree('sapling', 8, { boughs: 4, clumps: 5 }), 0.9, ground, -0.6, -0.35));
};
const sandGrass = (): Form => {
  const ground = dunes();
  return joined(ground.form, ...strewn(7, 1.3, 0.1, 0.8).map(([x, z], tuft) => joined(...listed(9, (_, index) => blade(on(ground, x, z), 0.42 + 0.3 * scattered(index, tuft), 0.55, (TURN * index) / 9, tuft / 7, 0.12)))));
};
const canyon = (): Form => {
  const ground = shapedGround((x, z) => 0.14 * Math.min(1, Math.abs(x + 0.2 * Math.sin(3 * z)) * 2.4) - 0.1, 5);
  return joined(ground.form, stood(rock('mesa', 0, 150), 0.95, ground, 0.52, 0.12), stood(rock('butte', 1, 120), 1.1, ground, -0.52, -0.22, 1), stood(rock('spire', 0, 90), 0.85, ground, -0.4, 0.55, 2));
};
const WOUND = { turns: 2.1, treads: 44, foot: 0.46, neck: 0.21, tall: 1.12, wide: 0.17, high: 0.15, railEvery: 4 } as const;
const stairway = (): Form => {
  const treadAt = (share: number, side: number, over = 0): Vec3 => {
    const [turn, out] = [TURN * WOUND.turns * share + 0.7, WOUND.neck + (WOUND.foot - WOUND.neck) * (1 - share) ** 2 + side * WOUND.wide];
    return [out * Math.cos(turn), WOUND.tall * share + over, out * Math.sin(turn)];
  };
  const treads = listed(WOUND.treads, (share) => strand([treadAt(share, 0), treadAt(share, 1)]));
  const edges = [0, 1].map((side) => strand(listed(WOUND.treads * 2, (share) => treadAt(share, side))));
  const posts = listed(Math.floor(WOUND.treads / WOUND.railEvery), (_, index) => (index * WOUND.railEvery) / (WOUND.treads - 1)).map((share) => strand([treadAt(share, 1), treadAt(share, 1, WOUND.high)]));
  return joined(placed(standing(rock('butte', 1, 150), 1.18), { at: [0, 0, 0], size: 1 }), ...treads, ...edges, ...posts, strand(listed(WOUND.treads * 2, (share) => treadAt(share, 1, WOUND.high))));
};
const mountain = (): Form => {
  const ground = groundAt(placeUp('rock'), { metres: 60, relief: 3, most: 0.16 });
  return joined(ground.form, stood(rock('bluff', 0, 150), 1.15, ground, 0.1, -0.15), stood(rock('pillar', 0, 110), 1.4, ground, -0.42, 0.05, 1), stood(rock('pillar', 2, 90), 0.95, ground, 0.62, 0.28, 2), stood(rock('pillar', 1, 70), 0.62, ground, -0.15, 0.62, 3), ...strewn(5, 0.6, 0.72, 0.9).map(([x, z], index) => stood(tree('sapling', 3, { boughs: 0, clumps: 4 }), 0.3, ground, x, z, index)));
};
const temple = (): Form => {
  const ground = groundAt(placeUp('rock'), { metres: 60, relief: 3, most: 0.1 });
  const tier = (high: number, wide: number, tall: number): Form => joined(circle([0, high, 0], wide, 4, 'y'), circle([0, high + tall, 0], wide * 0.86, 4, 'y'), circle([0, high + tall * 1.05, 0], wide * 1.4, 4, 'y'), circle([0, high + tall * 1.5, 0], wide * 0.4, 4, 'y'));
  const slope = Array.from({ length: 6 }, (_, ring) => circle([0, 0.02 + ring * 0.075, 0], 0.95 - ring * 0.115, 48, 'y'));
  const rails = [-0.05, 0.05].map((side) => strand(listed(24, (share): Vec3 => [side, 0.03 + 0.4 * share, 0.96 - 0.62 * share])));
  const treads = listed(18, (share) => strand([[-0.05, 0.03 + 0.4 * share, 0.96 - 0.62 * share], [0.05, 0.03 + 0.4 * share, 0.96 - 0.62 * share]]));
  return joined(ground.form, ...slope, ...rails, ...treads, tier(0.4, 0.27, 0.13), tier(0.6, 0.18, 0.12), tier(0.78, 0.1, 0.1));
};
const sierra = (): Form => {
  const ground = shapedGround((x, z) => 0.34 * Math.max(0, 1 - 1.9 * Math.abs(Math.sin(1.7 * z + 0.5 * Math.sin(2 * x)))) * (1 - 0.6 * x * x) + 0.06 * Math.sin(7 * x + 2 * z) - 0.1, 5);
  const stripe = (from: number): Form => strand(listed(22, (share): Vec3 => on(ground, 1.7 * (share - 0.5), from + 0.3 * (share - 0.5) + 0.08 * Math.sin(9 * share), -0.012)));
  const rail = (side: number, high: number): Form => strand(listed(16, (share, index): Vec3 => on(ground, 0.12 * Math.sin(5 * share) + side * 0.1, 1.5 * (share - 0.5), -high * (0.8 + 0.4 * scattered(index, side + 2)))));
  const posts = (side: number): readonly Form[] => listed(16, (share, index) => {
    const foot = on(ground, 0.12 * Math.sin(5 * share) + side * 0.1, 1.5 * (share - 0.5));
    return strand([foot, [foot[0] + 0.02 * (scattered(index, 4) - 0.5), foot[1] + 0.15 * (0.8 + 0.4 * scattered(index, side + 2)), foot[2]]]);
  });
  return joined(ground.form, ...[-0.62, -0.38, -0.14, 0.14, 0.36, 0.6].map(stripe), rail(1, 0.13), rail(-1, 0.13), ...posts(1), ...posts(-1));
};
const tundra = (): Form => {
  const ground = groundAt(placeUp('gravel'), { metres: 40, relief: 4, most: 0.16 });
  return joined(ground.form, ...strewn(15, 0.9, 0.12, 0.86).map(([x, z], index) => stood(rock('boulder', index % 3, 24 + 12 * (index % 2)), 0.1 + 0.16 * scattered(index, 2), ground, x, z, index)), grassOn(ground, 14, 7, 0.1));
};
const boulders = (): Form => {
  const ground = groundAt(placeUp('rock'), { metres: 40, relief: 3, most: 0.1 });
  return joined(ground.form, stood(rock('boulder', 0, 190), 0.95, ground, 0.08, 0), stood(rock('boulder', 1, 70), 0.36, ground, -0.66, 0.36, 1), stood(rock('boulder', 2, 50), 0.24, ground, 0.42, 0.72, 2));
};

const rocking = (form: Form, deep = 0.035): Form => moving(form, (share) => {
  const [roll, high] = [0.07 * wave(share), deep * wave(share + 0.2)];
  return ([x, y, z]) => [x * Math.cos(roll) - y * Math.sin(roll), x * Math.sin(roll) + y * Math.cos(roll) + high, z];
});
const rowing = (scale = 0.42): Form => rocking(placed(joined(boat(), oars()), { size: scale }));
const gliding = (): Form => placed(centred(joined(gliderForm(() => 1), flownBy(300)), 2.5), { turn: 0.7 });
const unfolding = (): Form => placed(centred(gliderForm((share) => 0.62 - 0.5 * Math.cos(TURN * share)), 2.4), { turn: 0.7 });
const rushed = (long: number): Form => joined(...listed(9, (share, index) => strandMoving((time) => {
  const [across, back] = [1.5 * (share - 0.5), 0.5 * wave(share * 3.7)];
  const high = ((time + index * 0.37) % 1) * 2.2 - 1.1;
  return [[across, high, back], [across, high + long, back]];
})));
const freeFall = (): Form => joined(placed(centred(fallingAs('spread'), 1.7), { pitch: 1.2, turn: 0.6 }), rushed(0.32));
const boatOut = (): Form => joined(sea({ rings: 5, tall: 0.05 }), placed(rowing(0.43), { at: [0, 0.09, 0], turn: 0.7 }));

const garden = (): Form => {
  const ground = shapedGround((x, z) => 0.03 * Math.cos(Math.sqrt(x * x + z * z) * 9), 4);
  const petal = listed(8, (_, index) => (TURN * index) / 8);
  return joined(ground.form, circle([0, 0.05, 0], 0.3, 20, 'y'), circle([0, 0.05, 0], 0.62, 32, 'y'), placed(moved(standing(furniture('garden gate', 160), 1), (point) => point), { at: [0, 0.02, 0.05], turn: Math.PI / 2, size: 1.05 }), ...petal.map((turn, index) => flower([0.78 * Math.cos(turn), 0, 0.78 * Math.sin(turn)], 0.24, 5, index / 8)), ...[0.9, -0.9].map((x, index) => rocking(placed(standing(furniture('pond lantern', 50), 0.2), { at: [x * 0.45, 0.04, 0.42 - index * 0.8] }), 0.02)));
};
const columns = (): Form => {
  const ground = dunes();
  const tall = (size: number, isBroken = false): Form => placed(pillar(size, isBroken), { size: 0.24 });
  const at = (form: Form, x: number, z: number, turn = 0): Form => placed(form, { at: on(ground, x, z, 0.03), turn });
  return joined(ground.form, at(tall(5), 0.42, -0.2), at(tall(5), -0.12, -0.5), at(tall(4.6), -0.6, -0.08), at(tall(2.2, true), 0.1, 0.42, 1), at(placed(drum(1.7), { size: 0.24 }), -0.42, 0.55, 0.6), at(placed(drum(1), { size: 0.24 }), 0.52, 0.5, 2.1));
};
const gateIn = (ground: Ground, ...around: readonly Form[]): Form => joined(ground.form, stood(portal(), 1.3, ground, 0, 0), ...around);
const meadowGate = (): Form => {
  const ground = meadow();
  return gateIn(ground, grassOn(ground, 34, 1, 0.24, 0.16, 0.35), ...strewn(5, 1.1, 0.5, 0.85).map(([x, z], index) => flower(on(ground, x, z), 0.36, 5, index / 5)));
};
const snowGate = (): Form => {
  const ground = snowfield();
  return gateIn(ground, stood(furniture('violet pine', 140), 0.85, ground, 0.68, -0.3), stood(furniture('violet pine', 140), 0.6, ground, -0.68, 0.25, 2), falling(14, 1.5, 0.95, 0.055));
};

const swim = (size: number, turn = Math.PI / 2, at: Vec3 = [0, 0, 0], target?: number): Form => placed(whale(target), { size, turn, at });
const beforeSun = (): Form => joined(sun([0, 0, -0.55], 0.62, { rays: 14, from: 1.16, to: 1.5 }), swim(1.75));
const flying = (form: Form, at: Vec3, size: number, phase: number, roll = 0): Form => moving(placed(form, { size, roll }), (share) => ([x, y, z]) => [x + at[0], y + at[1] + 0.05 * wave(share + phase), z + at[2]]);
const craft = (least: number): Form => centred(tailward(ship(least)), 1.25);
const fleet = (): Form => joined(flying(craft(2), [0, 0, 0.28], 1.05, 0), flying(craft(3.4), [0.62, 0.5, -0.4], 0.6, 0.3, 0.2), flying(craft(3.4), [-0.62, 0.42, -0.45], 0.6, 0.6, -0.2));
const formation = (): Form => joined(...[[0, 0.7], [0.48, 0.18], [-0.48, 0.18], [0.94, -0.36], [-0.94, -0.36]].map(([x, z], index) => flying(craft(3.4), [x!, 0.05 * index, z!], 0.62, index / 5)));
const stunt = (): Form => {
  const loop = (share: number): Vec3 => [0.12 * wave(share), 0.72 * Math.sin(TURN * share), 0.72 * Math.cos(TURN * share)];
  const looping = moving(placed(craft(2.6), { size: 0.8 }), (share) => {
    const [turn, middle] = [TURN * share, loop(share)];
    return ([x, y, z]) => {
      const [ahead, up] = [z, y];
      return [x + middle[0], middle[1] + ahead * Math.cos(turn) - up * Math.sin(turn), middle[2] - ahead * Math.sin(turn) - up * Math.cos(turn)];
    };
  }, 24);
  return joined(looping, ...[-0.16, 0.16].map((side) => strand(listed(40, (share) => {
    const [x, y, z] = loop(share);
    return [x + side, y, z];
  }), true)));
};
const crash = (): Form => {
  const pieces = (['hull', 'engines', 'port', 'starboard'] as const).flatMap((name, index) => [1, -1].map((side) => ({ form: placed(tailward(shipPart(name)), { size: 0.055, turn: side > 0 ? 0.5 : Math.PI + 0.3 }), side, index })));
  return joined(...pieces.map(({ form, side, index }) => {
    const { middle } = bounds(form);
    return moving(form, (share) => {
      const apart = 0.18 + 0.12 * (0.5 - 0.5 * Math.cos(TURN * share));
      const tumble = 0.16 * wave(share + index * 0.21);
      return ([x, y, z]) => {
        const [px, py] = [x - middle[0], y - middle[1]];
        return [middle[0] * 1.5 + px * Math.cos(tumble) - py * Math.sin(tumble) + side * apart * 1.3, middle[1] + px * Math.sin(tumble) + py * Math.cos(tumble) + (index - 1.5) * apart * 0.7 * side, z + side * 0.24 + (index % 2) * apart * side];
      };
    });
  }), ...listed(9, (_, index) => {
    const turn = (TURN * index) / 9 + 0.2;
    return strandMoving((share) => [0.16, 0.34 + 0.1 * wave(share + index * 0.37)].map((far): Vec3 => [far * Math.cos(turn), far * Math.sin(turn), 0.1 * Math.cos(index * 2)]));
  }));
};
const shoal = (): Form => joined(placed(medusa('blossom', 9), { size: 0.62, at: [0.1, 0.35, 0.05], roll: 0.12 }), placed(medusa('ember', 6, 0.35), { size: 0.32, at: [-0.74, 0.62, -0.3], roll: -0.2 }), placed(medusa('rose', 5, 0.7), { size: 0.26, at: [0.82, -0.32, 0.35], roll: 0.16 }));

const crossing = (count: number, wide: number, low: number, high: number, size: number): Form => joined(...listed(count, (_, index) => {
  const [turn, height, out] = [(TURN * index) / count + scattered(index, 1), low + (high - low) * scattered(index, 2), wide * (0.75 + 0.35 * scattered(index, 3))];
  return moving(butterfly({ beats: 3 }), (share) => {
    const heading = turn + 0.32 * wave(share + scattered(index, 4));
    const [at, facing]: [Vec3, number] = [[out * Math.cos(heading), height + 0.07 * wave(2 * share + index * 0.3), out * Math.sin(heading)], -heading];
    return ([x, y, z]) => [at[0] + size * (x * Math.cos(facing) + z * Math.sin(facing)), at[1] + size * (y + 0.35 * x), at[2] + size * (z * Math.cos(facing) - x * Math.sin(facing))];
  });
}));
const fluttering = (): Form => {
  const ground = meadow();
  return joined(ground.form, ...strewn(7, 0.8, 0.15, 0.8).map(([x, z], index) => flower(on(ground, x, z), 0.42 + 0.16 * scattered(index, 4), 5, index / 7)), crossing(7, 0.62, 0.55, 1.15, 1.5), placed(butterfly({ beats: 1 }), { size: 2.6, at: [0.05, 0.84, 0.1], pitch: 0.4, turn: 0.6 }));
};

const horizon = (): Ground => shapedGround((x, z) => 0.05 * Math.sin(3 * x + 1) * Math.cos(2.4 * z), 4);
const bar = (y: number, from: number, to: number, z = -0.35): Form => strandMoving((share) => [from, to].map((x, end): Vec3 => [x + 0.05 * wave(share + y + end * 0.1), y, z]));
const overHead = (...sky: readonly Form[]): Form => joined(horizon().form, ...sky);
const above = (turn: number): boolean => Math.sin(turn) > -0.05;
const dawn = (): Form => overHead(sun([0, 0.12, -0.5], 0.36, { rays: 16, from: 1.3, to: 2.1, only: above }), strandMoving((share) => [[-0.06, 0.98, 0], [0, 1.1 + 0.05 * wave(share), 0], [0.06, 0.98, 0]]), strandMoving((share) => [[0, 0.86, 0], [0, 1.1 + 0.05 * wave(share), 0]]));
const noon = (): Form => overHead(sun([0, 0.98, 0], 0.3, { rays: 12, from: 1.35, to: 2 }), stood(tree('sapling', 8, { boughs: 4, clumps: 5 }), 0.46, horizon(), 0, 0));
const dusk = (): Form => overHead(sun([0, 0.22, -0.5], 0.4, { rays: 0 }), bar(0.32, -0.8, 0.5), bar(0.46, -0.45, 0.85), bar(0.62, -0.7, 0.3), bar(0.78, -0.2, 0.62));
const midnight = (): Form => overHead(moon([0.05, 0.85, 0], 0.36), star([-0.62, 0.95, 0], 0.09), star([0.66, 1.12, 0], 0.07, 0.3), star([-0.42, 0.5, 0.1], 0.05, 0.6), star([0.62, 0.55, -0.2], 0.06, 0.8));
const saltFlat = (): Form => {
  const above = joined(standing(standingStill(360), 0.8), placed(sun([0.5, 0.5, -0.5], 0.17, { rays: 10, from: 1.4, to: 1.9 }), { size: 1, at: [0, 0, 0] }));
  const plates = [[0, 0], ...listed(6, (_, index) => [0.5 * Math.cos((TURN * index) / 6), 0.5 * Math.sin((TURN * index) / 6)])];
  return joined(above, moving(above, () => ([x, y, z]) => [x, -y, z]), circle([0, 0, 0], 0.98, 64, 'y'), ...plates.map(([x, z]) => strand(listed(7, (_, corner): Vec3 => [x! + 0.289 * Math.cos((TURN * (corner + 0.5)) / 6), 0, z! + 0.289 * Math.sin((TURN * (corner + 0.5)) / 6)]))));
};
const valley = (): Form => {
  const ground = shapedGround((x, z) => 0.62 * Math.min(1, Math.abs(x) * 1.25) ** 1.7 * (0.8 + 0.2 * Math.cos(3 * z + x)) - 0.22, 6);
  const mist = (level: number, z: number, phase: number): Form => strandMoving((share) => listed(12, (along): Vec3 => {
    const x = (along - 0.5) * (0.62 + level * 1.5);
    return [x, level + 0.02 * wave(share + phase + along * 1.4), z];
  }));
  return joined(ground.form, sun([0, 0.42, -0.86], 0.25, { rays: 12, from: 1.35, to: 2.2, only: above }), ...[[0.62, 0.1], [0.8, -0.35], [-0.68, -0.05], [-0.8, 0.4], [0.5, 0.62]].map(([x, z], index) => stood(tree('crown', 14, { boughs: 0, clumps: 5 }), 0.42, ground, x!, z!, index)), ...[-0.4, 0, 0.4].flatMap((z, index) => [mist(0.02, z, index * 0.3), mist(0.1, z + 0.12, index * 0.3 + 0.5)]));
};

const running = (): Form => standing(walking(6.4), 1.7);
const strolling = (at: Vec3, tall: number, speed: number, turn = 0): Form => placed(standing(walking(speed, 420), tall), { at, turn });
const reaching = (): Form => joined(strolling([-0.42, 0, 0], 1.6, 1.5), strolling([0.42, 0, 0], 1.6, 1.5, Math.PI));
const together = (): Form => joined(strolling([-0.55, 0, 0.1], 1.45, 1.4), strolling([0, 0, -0.2], 1.6, 1.4), strolling([0.55, 0, 0.1], 1.4, 1.4));
const blowing = (): Form => {
  const ground = meadow();
  const bent = moving(placed(standing(tree('sapling', 8, { boughs: 6, clumps: 6 }), 1.25), { at: on(ground, 0, 0, 0.01) }), (share) => ([x, y, z]) => [x + (0.34 + 0.07 * wave(share)) * Math.max(0, y) ** 1.7, y - 0.12 * Math.max(0, y) ** 2, z]);
  return joined(ground.form, bent, grassOn(ground, 22, 1, 0.2, 0.3), ...listed(8, (share, index) => streak((along) => [2.2 * (along - 0.5), 0.02 + 0.8 * share + 0.09 * Math.sin(along * 7 + index), 0.7 * Math.cos(index * 2.4)], index * 5, 0.34)));
};
const rays = (): Form => joined(sun([0, 0, -0.4], 0.42, { rays: 18, from: 1.25, to: 2.3 }), swim(0.85, Math.PI / 2, [0, -0.02, 0.35], 220));
const eyes = (): Form => {
  const head = centred(figurePart('^(head|neck)', 300), 1.15);
  const far = [[0.46, 0.34], [-0.46, 0.34], [-0.46, -0.26], [0.46, -0.26]].map(([x, y]): Vec3 => [x!, y!, 1.35]);
  return joined(head, strand(far, true), ...far.map((corner) => strand([[0, 0.12, 0.42], corner])));
};
const sound = (): Form => joined(placed(centred(figurePart('^(head|neck)', 260), 1.05), { at: [0, 0, 0] }), ...[0, Math.PI].flatMap((middle) => [0, 4, 8].map((phase) => spreading([0, 0.05, 0], 0.5, 1.15, phase, middle, 0.62))));
const dial = (): Form => {
  const at = (turn: number, far: number): Vec3 => [far * Math.cos(turn), far * Math.sin(turn), 0];
  const [from, sweep] = [Math.PI * 1.25, -Math.PI * 1.5];
  return joined(strand(listed(37, (share) => at(from + sweep * share, 1))), strand(listed(37, (share) => at(from + sweep * share, 0.92))), ...listed(25, (share, index) => strand([at(from + sweep * share, 0.88), at(from + sweep * share, index % 4 === 0 ? 0.7 : 0.8)])), circle([0, 0, 0.02], 0.09, 12));
};
const needle = (across: (share: number) => number, count = 13): Form => ({ ...strand([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], true), frames: listed(count, (share) => {
  const turn = Math.PI * (1.25 - 1.5 * across(share));
  const [ahead, beside]: [Vec3, Vec3] = [[Math.cos(turn), Math.sin(turn), 0], [-Math.sin(turn), Math.cos(turn), 0]];
  const at = (far: number, aside: number): Vec3 => [ahead[0] * far + beside[0] * aside, ahead[1] * far + beside[1] * aside, 0.04];
  return [at(0.8, 0), at(0, 0.055), at(-0.16, 0), at(0, -0.055)];
}) });

const loopArrow = (size: number): Form => {
  const at = (turn: number, out = size, high = 0): Vec3 => [out * Math.cos(turn), high, out * Math.sin(turn)];
  const [from, to] = [0.4, TURN - 0.35];
  const line = (out: number): Form => strand(listed(40, (share) => at(from + (to - from) * share, out)));
  return joined(line(size), line(size * 0.9), strand([at(from), at(from, size * 0.9)]), strand([at(to, size * 0.78), at(to, size * 1.12), at(to + 0.28, size * 0.95)], true));
};
const again = (): Form => joined(globe(0.62), coasts(0.64), moving(placed(loopArrow(1), { pitch: 0.28 }), (share) => ([x, y, z]) => [x * Math.cos(TURN * share) + z * Math.sin(TURN * share), y, z * Math.cos(TURN * share) - x * Math.sin(TURN * share)], 24));
const world = (): Form => joined(globe(0.94), coasts(0.97));
const clock = (): Form => {
  const at = (share: number): Vec3 => [-1.12 * Math.sin(TURN * share), -1.12 * Math.cos(TURN * share), 0];
  return joined(globe(0.62), coasts(0.64), circle([0, 0, 0], 1.12, 48), moving(sun([0, 0, 0], 0.17, { rays: 8, from: 1.4, to: 2 }), (share) => ([x, y, z]) => [x + at(share)[0], y + at(share)[1], z], 24));
};

const arrow = (from: Vec3, to: Vec3, wide: number, phase = 0): Form => strandMoving((share) => {
  const push = 0.07 * wave(share + phase);
  const along: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const at = (far: number, aside: number): Vec3 => [from[0] + along[0] * (far + push) - along[2] * aside * wide, from[1] + along[1] * (far + push), from[2] + along[2] * (far + push) + along[0] * aside * wide + (along[1] !== 0 ? aside * wide * along[1] : 0)];
  return [at(0.55, 1), at(1, 0), at(0.55, -1)];
});
const move = (): Form => joined(placed(standing(walking(1.5), 1.35), { at: [0, 0, 0] }), circle([0, 0, 0], 0.5, 30, 'y'), ...[0, 1, 2, 3].map((side) => {
  const turn = (side * Math.PI) / 2;
  return arrow([0.55 * Math.sin(turn), 0, 0.55 * Math.cos(turn)], [0.95 * Math.sin(turn), 0, 0.95 * Math.cos(turn)], 0.5, 0);
}));
const pace = (): Form => joined(placed(standing(walking(1.2, 300), 1.2), { at: [-0.44, 0, -0.44] }), placed(standing(walking(3.6, 300), 1.2), { at: [0.44, 0, 0.44] }));
const jump = (): Form => joined(moving(standing(leaping(), 1.5), (share) => ([x, y, z]) => [x, y + 0.5 * Math.sin(Math.PI * Math.min(1, share * 1.25)), z]), circle([0, 0, 0], 0.5, 26, 'y'), circle([0, 0, 0], 0.3, 20, 'y'));
const slide = (): Form => {
  const slope = (z: number): number => -0.34 * z;
  const lean = Math.atan(0.34);
  return joined(placed(moving(sliding(), () => ([x, y, z]) => [x, y, z], 12), { at: [0, slope(0) + 0.05, 0], pitch: lean }), ...[-0.32, 0.32].map((x) => strand([[x, slope(-1.1), -1.1], [x, slope(1.1), 1.1]])), ...[0, 4, 8].map((phase, index) => streak((along) => [(index - 1) * 0.42, slope(1.2 * (0.2 - along)) + 0.14 + 0.12 * index, 1.2 * (0.2 - along)], phase, 0.3, 3)));
};
const streaming = (): Form => joined(...listed(34, (_, index) => {
  const [turn, far] = [2.4 * index, 0.25 + 0.75 * scattered(index, 5)];
  return streak((along) => [Math.cos(turn) * far * along ** 1.6, Math.sin(turn) * far * along ** 1.6, 0.9 * along], index * 5, 0.34, 4);
}));
const hovering = (): Form => {
  const rides = (share: number): number => 0.045 * wave(share);
  const [rider, deck] = [sliding(), hoverboard()];
  return joined(moving(joined(rider, deck), (share) => ([x, y, z]) => [x, y + rides(share), z], 12), ...[0, 3, 6, 9].map((phase, index) => streak((along) => [(index - 1.5) * 0.3, 0.05 + 0.16 * index, 1.3 * (0.3 - along)], phase, 0.34, 3)));
};
const dig = (): Form => {
  const ground = shapedGround((x, z) => {
    const out = Math.sqrt(x * x + z * z);
    return out < 0.42 ? -0.42 * (1 - (out / 0.42) ** 2) : 0.17 * Math.exp(-(((out - 0.56) / 0.13) ** 2));
  }, 8);
  return joined(ground.form, ...listed(10, (_, index) => {
    const turn = (TURN * index) / 10;
    return streak((along) => [Math.cos(turn) * 0.75 * along, 1.9 * along * (1.05 - along) - 0.1, Math.sin(turn) * 0.75 * along], index * 5, 0.22, 4);
  }));
};
const hand = (): Form => joined(placed(centred(figurePart('^(hand|thumb|index|middle|ring|pinky).*R$', 420), 1.7), { roll: 1.25 }), star([0, 1.02, 0], 0.14), star([0.28, 0.9, 0.1], 0.07, 0.4), star([-0.26, 0.92, -0.1], 0.07, 0.7));
const faster = (): Form => joined(placed(craft(2), { size: 1.7 }), ...listed(16, (_, index) => {
  const pair = index % 8;
  const [turn, out] = [pair * 2.39996 + (index < 8 ? 0 : Math.PI), 0.34 + 0.3 * scattered(pair, 1)];
  return streak((along) => [out * Math.cos(turn), out * Math.sin(turn) * 0.8, 1.3 - 2.6 * along], pair * 5, 0.5, 2);
}));
const look = (): Form => {
  const lid = (side: number): Form => strandMoving((share) => listed(17, (along): Vec3 => [2 * along - 1, side * (0.52 - 0.08 * Math.max(0, wave(share))) * Math.sin(Math.PI * along) ** 0.9, 0.25 * Math.sin(Math.PI * along)]));
  const iris = moving(joined(circle([0, 0, 0.3], 0.34, 24), circle([0, 0, 0.34], 0.15, 16), ...listed(12, (_, index) => strand([[0.17 * Math.cos((TURN * index) / 12), 0.17 * Math.sin((TURN * index) / 12), 0.34], [0.31 * Math.cos((TURN * index) / 12), 0.31 * Math.sin((TURN * index) / 12), 0.3]]))), (share) => ([x, y, z]) => [x + 0.2 * wave(share), y, z]);
  return joined(lid(1), lid(-1), iris);
};
const lensAloft = (): Form => {
  const { glass, ring, light } = FLYING_LENS_BODY;
  const bowl = (side: number, turn: number): Form => strand(listed(13, (along): Vec3 => {
    const out = ring.radius * (2 * along - 1);
    return [out * Math.cos(turn), out * Math.sin(turn), side * Math.max(0, Math.sqrt(glass.curve ** 2 - out * out) - glass.apart)];
  }));
  const held = joined(...[-1, 1].map((side) => circle([0, 0, side * ring.thick], ring.radius + ring.thick, 28)), ...[-1, 1].flatMap((side) => [0, 1, 2].map((third) => bowl(side, (Math.PI * third) / 3))));
  const shining = moving(circle([0, 0, 0], light.radius, 32), (share) => placing({ turn: TURN * share }));
  return placed(joined(held, shining), { size: 1 / light.radius });
};
const rise = (): Form => joined(placed(globe(0.72), { at: [0, -0.62, 0] }), moving(placed(standing(standingStill(260), 0.62), { at: [0, 0.35, 0] }), (share) => ([x, y, z]) => [x, y + 0.08 * wave(share), z]), ...[0, 6].map((phase) => streak((along) => [phase === 0 ? 0.3 : -0.3, 0.2 + 0.9 * along, 0], phase, 0.35, 3)), ...[0, 1].map((step) => strandMoving((share) => [[-0.13, 1.12 + step * 0.13, 0], [0, 1.22 + step * 0.13, 0], [0.13, 1.12 + step * 0.13, 0]].map(([x, y, z]): Vec3 => [x!, y! + 0.05 * wave(share), z!]))));

const caveMouth = (): Form => {
  const ribs = listed(5, (_, row) => {
    const [size, z] = [1 - 0.17 * row, 0.7 - 0.36 * row];
    return strand(listed(19, (__, step): Vec3 => {
      const turn = Math.PI * (step / 18);
      const rough = 1 + 0.1 * Math.sin(5 * turn + row * 1.9) * Math.sin(turn);
      return [0.95 * size * rough * Math.cos(turn), 1.25 * size * rough * Math.sin(turn) - 0.45, z];
    }));
  });
  const spikes = listed(5, (_, index) => {
    const [x, tall] = [-0.52 + 0.26 * index, 0.16 + 0.2 * scattered(index, 3)];
    const top = 0.66 - 0.75 * x * x;
    return strand([[x - 0.05, top, 0.5], [x, top - tall, 0.5], [x + 0.05, top, 0.5]]);
  });
  const lights = [[-0.62, -0.38, 0.45], [0.5, -0.36, 0.1], [-0.36, -0.32, -0.3], [0.2, -0.28, -0.6]].map(([x, y, z], index) => star([x!, y!, z!], 0.12 - 0.02 * index, index / 4));
  return joined(...ribs, ...spikes, ...lights);
};
const stoneRoots = (): Form => {
  const root = (which: number): Form => {
    const from = (TURN * which) / 7;
    const turns = 0.45 + 0.35 * scattered(which, 5);
    const wide = 0.62 + 0.36 * scattered(which, 6);
    return strand(listed(22, (_, step): Vec3 => {
      const share = step / 21;
      const [turn, out] = [from + TURN * turns * share, 0.1 + wide * share ** 1.3];
      return [out * Math.cos(turn), 1.05 - 1.85 * share ** 0.85, out * Math.sin(turn)];
    }));
  };
  const joins = listed(8, (_, which) => {
    const [from, high, out] = [(TURN * which) / 8 + 0.3, 0.45 - 1.05 * scattered(which, 7), 0.32 + 0.3 * scattered(which, 8)];
    return strand(listed(9, (__, step): Vec3 => {
      const share = step / 8;
      return [out * Math.cos(from + share * 1.1), high + 0.17 * Math.sin(Math.PI * share), out * Math.sin(from + share * 1.1)];
    }));
  });
  return joined(...listed(7, (_, which) => root(which)), ...joins, circle([0, -0.8, 0], 0.98, 28));
};
const whiteRooms = (): Form => {
  const frame = (size: number, z: number): Form => strand([[-size, -0.7 * size, z], [size, -0.7 * size, z], [size, 0.7 * size, z], [-size, 0.7 * size, z], [-size, -0.7 * size, z]]);
  const depths = [[1, 0.9], [0.72, 0.1], [0.52, -0.6], [0.38, -1.2]] as const;
  const edges = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => strand(depths.map(([size, z]): Vec3 => [x! * size, 0.7 * y! * size, z])));
  const work = (side: number, from: number, to: number): Form => {
    const at = (share: number, high: number): Vec3 => [side * (1 - 0.28 * share), high * (1 - 0.28 * share), 0.9 - 0.8 * share];
    return strand([at(from, -0.28), at(to, -0.28), at(to, 0.36), at(from, 0.36), at(from, -0.28)]);
  };
  return joined(...depths.map(([size, z]) => frame(size, z)), ...edges, work(-1, 0.25, 0.75), work(1, 0.25, 0.75), star([0, 0.04, -1.2], 0.16));
};

const inNight = (form: Form, high: number): Form => joined(form, nightSky(high));
const land = { pitch: 0.36, seconds: 5 } as const;
const overWater = { pitch: 0.24, seconds: 5, sways: true } as const;
const sky = { pitch: 0.14, sways: true } as const;
const alive = { pitch: 0.12 } as const;

type Pictured<Name extends string = string> = Readonly<Record<Name, () => LinePicture>>;

export const PICTURES = {
  place: {
    sand: () => picture(sand(), land),
    grass: () => picture(grass(), land),
    wood: () => picture(wood(), land),
    path: () => picture(trail(), land),
    'sand-grass': () => picture(sandGrass(), land),
    canyon: () => picture(canyon(), land),
    mountain: () => picture(mountain(), land),
    temple: () => picture(temple(), land),
    sierra: () => picture(sierra(), land),
    roots: () => picture(beneathRoots(stoneRoots()), { pitch: 0.1, sways: true }),
    fortress: () => picture(fortress(), { pitch: 0.24, sways: true }),
    'stone-bridge': () => picture(bridgeOf('stone'), overWater),
    'arched-bridge': () => picture(bridgeOf('arched'), overWater),
    'railed-bridge': () => picture(bridgeOf('railed'), overWater),
    'plank-bridge': () => picture(plank(), { ...land, sways: true }),
    waterfall: () => picture(fall(), { ...land, pitch: 0.2, sways: true }),
    spring: () => picture(spring(), land),
    river: () => picture(stream(), { ...land, pitch: 0.5 }),
    estuary: () => picture(meeting(), { ...land, pitch: 0.6 }),
    'golden-valley': () => picture(goldenValley(), { ...land, sways: true }),
    chalet: () => picture(chaletByLake(), { ...land, sways: true }),
    airship: () => picture(palaceAloft(), { ...land, sways: true }),
    'airship-terrace': () => picture(PALACE_ROOMS['airship-terrace'](), room),
    'airship-throne': () => picture(PALACE_ROOMS['airship-throne'](), room),
    'airship-gallery': () => picture(PALACE_ROOMS['airship-gallery'](), room),
    'airship-rotunda': () => picture(PALACE_ROOMS['airship-rotunda'](), room),
    'airship-observatory': () => picture(PALACE_ROOMS['airship-observatory'](), room),
    'airship-promenade': () => picture(PALACE_ROOMS['airship-promenade'](), room),
    'airship-lobby': () => picture(PALACE_ROOMS['airship-lobby'](), room),
    'airship-ramp': () => picture(PALACE_ROOMS['airship-ramp'](), room),
    'airship-beneath': () => picture(PALACE_ROOMS['airship-beneath'](), room),
    'autumn-crown': () => picture(autumnCrown(), { ...land, sways: true }),
    'misty-coast': () => picture(coastInMist(), { ...land, sways: true }),
    thicket: () => picture(tangle(), land),
    peak: () => picture(peak(), land),
    stairs: () => picture(stairway(), { ...land, pitch: 0.22 }),
    rift: () => picture(stoneRoots(), { pitch: 0.2 }),
    jungle: () => picture(jungle(), land),
    'giant-forest': () => picture(giantForest(), land),
    prairie: () => picture(prairie(), land),
    cave: () => picture(caveMouth(), { pitch: 0.14, sways: true }),
    gallery: () => picture(whiteRooms(), { pitch: 0.06, sways: true }),
    'story-dome': () => picture(paintedDome(), { pitch: 0.2, seconds: 9 }),
    hotel: () => picture(hotelInRock(), { pitch: 0.16, sways: true }),
    library: () => picture(readingRoom(), { pitch: 0.16, sways: true }),
    'great-cave': () => picture(greatCavern(), { pitch: 0.14, sways: true }),
    'blue-tree': () => picture(blueTreeOfLight(), { pitch: 0.2, seconds: 9 }),
    'cave-temple': () => picture(templeInCave(), { pitch: 0.16, sways: true }),
    'stone-boat': () => picture(hangingBoat(), { pitch: -0.1, sways: true }),
    glowworms: () => picture(glowingThreads(), { pitch: 0.06, sways: true }),
    doline: () => picture(sunkenForest(), land),
    tunnel: () => picture(straightTunnel(), { pitch: 0.06, sways: true }),
    'temple-hall': () => picture(hallOfPillars(), { pitch: 0.12, sways: true }),
    'drowned-street': () => picture(lampsInWater(), { ...land, sways: true }),
    snow: () => picture(snow(), { ...land, seconds: 8 }),
    gravel: () => picture(tundra(), land),
    rock: () => picture(boulders(), land),
    water: () => picture(water(), land),
    boat: () => picture(boatOut(), { ...land, pitch: 0.62 }),
    glider: () => picture(gliding(), { seconds: 6, pitch: -0.95, sways: true }),
    'sky-fall': () => picture(freeFall(), { pitch: 0.2, seconds: 1.6, sways: true }),
    salt: () => picture(saltFlat(), { pitch: 0.2, sways: true }),
    evening: () => picture(valley(), { pitch: 0.3, sways: true }),
    garden: () => picture(garden(), land),
    ruins: () => picture(sanctuary(), { pitch: 0.5 }),
    pillars: () => picture(columns(), land),
    portal: () => picture(meadowGate(), { ...land, pitch: 0.24, sways: true }),
    'far-portal': () => picture(snowGate(), { ...land, pitch: 0.24, seconds: 8, sways: true }),
    tree: () => picture(treeOfLight(), { pitch: 0.1, seconds: 9 }),
    monster: () => picture(wendigo(), { ...alive, seconds: 3 }),
    giant: () => picture(giant(), { ...alive, seconds: 9 }),
    'giant-climb': () => picture(joined(placed(giant(620), { size: 1.9 }), placed(standing(standingStill(160), 0.34), { at: [0.72, -0.9, 0.4] })), { ...alive, seconds: 9 }),
    'giant-back': () => picture(joined(placed(giant(520), { size: 1.7, at: [0, -0.25, 0] }), placed(standing(standingStill(180), 0.42), { at: [0, 0.62, 0] })), { ...alive, seconds: 9 }),
    'whale-back': () => picture(joined(swim(1.75), placed(standing(standingStill(200), 0.5), { at: [0, 0.2, 0.1] })), { ...sky, seconds: 9 }),
    'little-giant': () => picture(joined(standing(standingStill(420), 1.7), placed(giant(520), { size: 1.25, at: [0.95, 0, 0.35] })), { ...alive, seconds: 5 }),
    nightwings: () => picture(fluttering(), { pitch: 0.24, seconds: 4 }),
    'nightwing-giant': () => picture(joined(placed(giant(420), { size: 2 }), crossing(12, 1, 0.5, 1.9, 1.5)), { ...alive, seconds: 9 }),
    'whale-rays': () => picture(beforeSun(), { ...sky, seconds: 9 }),
    medusas: () => picture(shoal(), { pitch: 0.1, seconds: 5 }),
    ships: () => picture(fleet(), { pitch: 0.62 }),
    'ship-formation': () => picture(formation(), { pitch: 0.8 }),
    'ship-stunt': () => picture(stunt(), { pitch: 0.2, seconds: 8 }),
    'ship-crash': () => picture(crash(), { pitch: 0.6, seconds: 7 }),
    'great-ship': () => picture(tailward(greatShip()), { pitch: 0.65 }),
  },
  night: {
    sand: () => picture(inNight(sand(), 1.15), { ...land, sways: true }),
    water: () => picture(inNight(sea({ rings: 5, tall: 0.09 }), 0.75), { ...land, sways: true }),
    snow: () => picture(inNight(snow(), 1.35), { ...land, seconds: 8, sways: true }),
    grass: () => picture(inNight(grass(), 1.05), { ...land, sways: true }),
  },
  hour: { dawn: () => picture(dawn(), sky), noon: () => picture(noon(), sky), dusk: () => picture(dusk(), sky), midnight: () => picture(midnight(), sky) },
  cheat: {
    sprint: () => picture(running(), { ...alive, seconds: 1.6 }),
    wind: () => picture(blowing(), { ...land, sways: true, seconds: 3 }),
    rays: () => picture(rays(), { ...sky, seconds: 7 }),
    eyes: () => picture(eyes(), { pitch: 0.12 }),
    sound: () => picture(sound(), { ...sky, seconds: 3 }),
    speed: () => picture(joined(dial(), needle((share) => 0.55 + 0.2 * Math.sin(TURN * share) * Math.cos(Math.PI * share))), sky),
    streaks: () => picture(streaming(), { ...alive, seconds: 1.4 }),
    company: () => picture(together(), { ...alive, seconds: 2 }),
  },
  act: { resume: () => picture(joined(standing(walking(1.5, 620), 1.7), circle([0, 0, 0], 0.6, 32, 'y')), { ...alive, seconds: 2 }), restart: () => picture(again(), { pitch: 0.42, seconds: 9 }), visit: () => picture(reaching(), { ...alive, seconds: 2 }), laboratory: () => picture(waterMolecule(), { pitch: 0.24 }), classroom: () => picture(roundTheWorld(), { pitch: 0.42, seconds: 5, sways: true }) },
  body: { female: () => picture(standing(standingStill(620, 'female'), 1.6), { ...alive, seconds: 7.3 }), male: () => picture(standing(standingStill(620, 'male'), 1.7), { ...alive, seconds: 7.3 }) },
  key: {
    laboratory: () => picture(waterMolecule(), { pitch: 0.24 }),
    move: () => picture(move(), { pitch: 0.34, seconds: 1.9 }),
    sprint: () => picture(running(), { ...alive, seconds: 1.6 }),
    jump: () => picture(jump(), { pitch: 0.16, seconds: 2.4 }),
    slide: () => picture(slide(), { pitch: 0.16, seconds: 1.6 }),
    pace: () => picture(pace(), { ...alive, seconds: 1.7 }),
    dig: () => picture(dig(), { pitch: 0.5, seconds: 2.6 }),
    use: () => picture(hand(), { ...alive, seconds: 4 }),
    hyperdrive: () => picture(faster(), { pitch: 0.55, seconds: 1.4, sways: true }),
    boat: () => picture(rowing(), { pitch: 0.7, seconds: 5 }),
    portal: () => picture(portal(), { pitch: 0.16, seconds: 4 }),
    board: () => picture(hovering(), { pitch: 0.16, seconds: 3 }),
    glider: () => picture(unfolding(), { pitch: 1.1, seconds: 5, sways: true }),
    lens: () => picture(lensAloft(), { ...sky, seconds: 5 }),
    look: () => picture(look(), { ...sky, seconds: 5 }),
    rise: () => picture(rise(), { ...alive, seconds: 4 }),
  },
  picture: {
    clock: () => picture(clock(), { beat: 'hour', sways: true, pitch: 0.12 }),
    speedometer: () => picture(joined(dial(), needle((share) => share)), { beat: 'pace', sways: true, pitch: 0.08 }),
    world: () => picture(world(), { pitch: 0.3 }),
  },
} as const satisfies { readonly place: Pictured<CheatPlace>; readonly hour: Pictured<CheatHour>; readonly cheat: Pictured<Switch>; readonly night: Pictured; readonly act: Pictured; readonly body: Pictured<BodyName>; readonly key: Pictured; readonly picture: Pictured };
