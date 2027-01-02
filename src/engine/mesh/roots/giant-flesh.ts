/** @central The giants of the jungle as bodies: every closed skin of bark in the very mesh that is drawn close by, from the trunk and its buttresses to the twigs, stood up as the shader stands them: turned, sized, and with their feet laid along the ground. Whatever comes out of the ground stands still, and a limb with all its branches gives in the wind as far as it is drawn to. What can be touched of a form is prepared with the form itself, beside the picture (felt-giant.ts), and of a tree only the bark round the player is stood up (createNearMesh), a cube a step ahead of them. `asked` counts the triangles looked at so far. */
import { add, distanceBetween, dot, length, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { ballOf, createFooting, createNearMesh, type FeltMesh, FOOTING, isWithin, type LayeredBody, metTowards, type NearMesh, type StandingMesh, together, yielding, type YieldingBody } from '../../mappings/collision/index.ts';
import { type Breeze, mostSwayed, swayedBy } from '../../mappings/swaying/index.ts';
import { BREEZE_STRONGEST, breezeFelt, type FeltAir } from '../../world/breeze.ts';
import { GORGE } from '../../world/roots/gorge.ts';
import { laidOn, LAY_FLOATS, unlaidFrom } from '../../world/roots/ground-lay.ts';
import { isGiant } from '../../world/roots/jungle-trees.ts';
import { ROOTS_WIND } from '../../world/roots/roots-wind.ts';
import { LIGHT_TREE } from '../../world/roots/light-tree.ts';
import type { RootSpace } from '../../world/roots/root-space.ts';
import { carriedByFirst, type Flesh } from '../forest/tree-flesh.ts';
import type { LightTreeBody } from './light-tree-body.ts';
import { type FeltGiant, givenAt } from './felt-giant.ts';
import { type Jungle, JUNGLE_ROW_FLOATS } from './jungle-sown.ts';
import type { GrownJungle } from './jungle-grown.ts';

export const GIANT_FLESH = { square: 16, squares: 1024, folds: 0.7, bends: 0.95 } as const;

const UP: Vec3 = [0, 1, 0];
const STILL: Breeze = { toward: [1, 0, 0], up: UP, strength: 0, beat: 0, seen: [0, 0, 0] };

type Ball = Pick<LayeredBody, 'middle' | 'reach'>;

interface Giant {
  readonly reaches: Ball;
  readonly trunk: StandingMesh;
  readonly branches: YieldingBody;
}

export interface Grown {
  readonly jungle: Pick<Jungle, 'rows' | 'runs' | 'lays'>;
  readonly grown: GrownJungle;
  readonly lightTree: Pick<LightTreeBody, 'felt'>;
}

export interface GiantFlesh extends Flesh {
  readonly topOver: (floor: Vec3, standing: Vec3) => number;
  readonly hides: (at: Vec3) => boolean;
  readonly asked: () => number;
  readonly take: (load: Grown) => void;
}

interface Row {
  readonly foot: Vec3;
  readonly turn: number;
  readonly size: number;
  readonly own: number;
  readonly tall: number;
  readonly uneven: number;
  readonly lay: Float32Array;
}

function rowAt({ rows, lays }: Pick<Jungle, 'rows' | 'lays'>, index: number): Row {
  const [x, y, z, turn, size, own, , , , lies, uneven, tall] = rows.subarray(index * JUNGLE_ROW_FLOATS, (index + 1) * JUNGLE_ROW_FLOATS);
  return { foot: [x!, y!, z!], turn: turn!, size: size!, own: own!, tall: tall!, uneven: uneven!, lay: lays.subarray(lies! * LAY_FLOATS, (lies! + 1) * LAY_FLOATS) };
}

interface Stance {
  readonly foot: Vec3;
  readonly size: number;
  readonly reaches: number;
  readonly shrinks: number;
  readonly back: (at: Vec3) => Vec3;
  readonly forth: (grown: Vec3) => Vec3;
  readonly upright: (grown: Vec3) => Vec3;
}

function stanceOf({ foot, turn, size, uneven, lay }: Row): Stance {
  const [along, aside] = [Math.cos(turn), Math.sin(turn)];
  const turned = ([x, y, z]: Vec3): Vec3 => [x * along - z * aside, y, x * aside + z * along];
  const unturned = ([x, y, z]: Vec3): Vec3 => [x * along + z * aside, y, z * along - x * aside];
  return {
    foot, size, reaches: uneven, shrinks: size * GIANT_FLESH.folds,
    back: (at) => unturned(unlaidFrom(lay, scale(sub(at, foot), 1 / size))),
    forth: (grown) => add(foot, scale(laidOn(lay, turned(grown)), size)),
    upright: (grown) => scale(turned(grown), size),
  };
}

const LIGHT_TREE_STANCE: Stance = (() => {
  const foot: Vec3 = [LIGHT_TREE.at[0], LIGHT_TREE.foot, LIGHT_TREE.at[1]];
  const same = (at: Vec3): Vec3 => at;
  return { foot, size: 1, reaches: 0, shrinks: 1, back: (at) => sub(at, foot), forth: (grown) => add(foot, grown), upright: same };
})();

const ballIn = ({ middle, reach }: Ball, { foot, size, reaches, upright }: Stance): Ball => ({ middle: add(foot, upright(middle)), reach: reach * size + reaches });
const rootsAir = ({ across, inward, worldOf }: RootSpace, { over, seconds }: FeltAir): FeltAir => ({
  seconds,
  over: (place) => {
    const flow = over(worldOf(place));
    const { gain, inRift, sinks } = ROOTS_WIND;
    return scale([dot(flow, across), 0, dot(flow, inward)], gain * (inRift + (1 - inRift) * smoothstep(GORGE.rim - sinks, GORGE.rim, place[1])));
  },
});

export function createGiantFlesh(space: RootSpace, air: FeltAir): GiantFlesh {
  const { square, bends } = GIANT_FLESH;
  const blowing = rootsAir(space, air);
  let giants: readonly Giant[] = [];
  const isNear = ({ middle, reach }: Ball, at: Vec3, within: number): boolean => distanceBetween(middle, at) < reach + within;
  const squares = new Map<number, readonly Giant[]>();
  const nearest = ([x, y, z]: Vec3): readonly Giant[] => {
    const [over, up, ahead] = [Math.floor(x / square), Math.floor(y / square), Math.floor(z / square)];
    const key = ((over + GIANT_FLESH.squares) * 2 * GIANT_FLESH.squares + up + GIANT_FLESH.squares) * 2 * GIANT_FLESH.squares + ahead;
    const known = squares.get(key);
    if (known) return known;
    const middle: Vec3 = [(over + 0.5) * square, (up + 0.5) * square, (ahead + 0.5) * square];
    const near = giants.filter(({ reaches }) => isNear(reaches, middle, square));
    squares.set(key, near);
    return near;
  };
  const tally = { triangles: 0 };
  const standsIn = (felt: FeltMesh, stance: Stance): StandingMesh => {
    const { middle, reach } = ballIn(ballOf(felt), stance);
    return { felt, reaches: { middle: space.worldOf(middle), reach: reach / bends }, shrinks: stance.shrinks * bends, back: (at) => stance.back(space.localOf(at)), forth: (grown) => space.worldOf(stance.forth(grown)) };
  };
  const giantOf = (felt: FeltGiant, stance: Stance, breeze: () => Breeze = () => STILL): Giant => {
    const [trunk, crown] = [standsIn(felt.still, stance), standsIn(felt.loose, stance)];
    const farthest = mostSwayed(felt.gives * stance.size, BREEZE_STRONGEST) / bends;
    const resting = createNearMesh(() => [crown], tally);
    const branches = yielding({ ...crown.reaches, outside: resting.outside }, {
      farthest,
      most: () => (farthest * breeze().strength) / BREEZE_STRONGEST,
      shiftAt: (rest) => {
        const grown = crown.back(rest);
        const [x, y, z] = swayedBy(stance.upright(grown), givenAt(felt, grown, tally) * stance.size, breeze());
        return add(scale(space.up, y), add(scale(space.across, x), scale(space.inward, z)));
      },
    });
    const reach = Math.max(trunk.reaches.reach, distanceBetween(trunk.reaches.middle, crown.reaches.middle) + crown.reaches.reach + farthest);
    return { trunk, branches, reaches: { middle: trunk.reaches.middle, reach } };
  };
  const trunksAhead = (): NearMesh => createNearMesh((middle, reach) => giants.map(({ trunk }) => trunk).filter(({ reaches }) => isNear(reaches, middle, reach)), tally);
  let trunks = trunksAhead();
  const everywhere = { middle: space.up, reach: Infinity };
  const gathered = new WeakMap<readonly Giant[], LayeredBody>();
  const giantsAt = (at: Vec3): LayeredBody => {
    const near = nearest(at);
    const known = gathered.get(near);
    if (known) return known;
    const crowns = together(near.map(({ branches }) => branches));
    const marks = (from: Vec3) => ({ every: FOOTING.marksEvery, first: length(from) % FOOTING.marksEvery });
    const whole: LayeredBody = {
      ...everywhere,
      outside: (place, within) => {
        const toTrunks = trunks.outside(place, within);
        return toTrunks <= 0 ? toTrunks : Math.min(toTrunks, crowns.outside(place, within));
      },
      meets: (from, way, reach) => {
        const onTrunks = trunks.meets(from, way, reach);
        return metTowards(crowns, from, way, onTrunks ?? reach, marks(from)) ?? onTrunks;
      },
    };
    gathered.set(near, whole);
    return whole;
  };
  const footing = createFooting(giantsAt);
  let stoodAt: Vec3 = space.up;
  return {
    take({ jungle, grown, lightTree }) {
      const sown = jungle.runs.flatMap(({ kind, form, first, count }) => (isGiant(kind) ? Array.from({ length: count }, (_, index) => {
        const row = rowAt(jungle, first + index);
        const { foot, turn, tall, own } = row;
        return giantOf(grown.get(kind)![form]!.felt!, stanceOf(row), breezeFelt({ foot, up: UP, calmly: [Math.cos(turn), 0, Math.sin(turn)], tall, own }, blowing));
      }) : []));
      squares.clear();
      giants = [giantOf(lightTree.felt, LIGHT_TREE_STANCE), ...sown];
      trunks = trunksAhead();
    },
    holds: (at) => isWithin(giantsAt(at), at),
    hides: (at) => isWithin(trunks, at),
    freeAt: (at, within) => giantsAt(at).outside(at, within),
    carries: (at) => carriedByFirst(nearest(at).map(({ branches }) => branches))(at),
    topOver: (floor, standing) => {
      if (distanceBetween(standing, stoodAt) > 0) trunks.layRound(standing);
      stoodAt = standing;
      return footing.topOver(floor, standing);
    },
    asked: () => tally.triangles,
  };
}
