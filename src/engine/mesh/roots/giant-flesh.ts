/** @central The giants of the jungle as bodies: every closed skin of bark in the very mesh that is drawn close by, from the trunk and its buttresses to the twigs, stood up as the shader stands them: turned, sized, and with their feet laid along the ground. Whatever comes out of the ground stands still, and a limb with all its branches gives in the wind as far as it is drawn to. One form is worked out once, when somebody first comes near a tree of it. */
import { add, distanceBetween, dot, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { mappedPatiently, type Patient } from '../../math/patience.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { carried, createFooting, createGathering, isWithin, type DrawnMesh, type LayeredBody, skinOf, type SkinSpan, skinsIn, together, yielding, type YieldingBody } from '../../mappings/collision/index.ts';
import { type Breeze, mostSwayed, swayedBy } from '../../mappings/swaying/index.ts';
import { BREEZE_STRONGEST, breezeFelt, type FeltAir } from '../../world/breeze.ts';
import { GORGE } from '../../world/roots/gorge.ts';
import { laidOn, LAY_FLOATS, unlaidFrom } from '../../world/roots/ground-lay.ts';
import { type GiantKind, isGiant, planTree } from '../../world/roots/jungle-trees.ts';
import { ROOTS_WIND } from '../../world/roots/roots-wind.ts';
import { LIGHT_TREE } from '../../world/roots/light-tree.ts';
import type { RootSpace } from '../../world/roots/root-space.ts';
import { carriedByFirst, type Flesh, type WoodBodies, type YieldingWood } from '../forest/tree-flesh.ts';
import type { LightTreeBody } from './light-tree-body.ts';
import { type GiantSways, giantSways } from './giant-sways.ts';
import { type Jungle, JUNGLE_ROW_FLOATS } from './jungle-sown.ts';
import type { GrownJungle } from './jungle-grown.ts';
import { JUNGLE_MATTER, JUNGLE_VERTEX_FLOATS, MATTER_STEP, type PlantBody, TREE_SWAYS } from './plant-body.ts';
import { growLimbs } from './tree-limbs.ts';
import { trunkOf } from './tree-trunk.ts';

export const GIANT_FLESH = { square: 16, folds: 0.7, bends: 0.95, branch: 24, rootedUnder: 1, stride: 100 } as const;

const FLOAT = 4;
const PAINT_AT = 7;
const SIGNED = 127;
const UP: Vec3 = [0, 1, 0];
const STILL: Breeze = { toward: [1, 0, 0], up: UP, strength: 0, beat: 0, seen: [0, 0, 0] };

interface GiantWood extends WoodBodies {
  readonly whole: LayeredBody;
}

interface Giant {
  readonly stance: Stance;
  readonly reaches: LayeredBody;
  readonly trunk: LayeredBody;
  readonly branches: readonly YieldingBody[];
}

export interface Grown {
  readonly jungle: Pick<Jungle, 'rows' | 'runs' | 'lays'>;
  readonly grown: GrownJungle;
  readonly lightTree: Pick<LightTreeBody, 'near'>;
}

export interface GiantFlesh extends Flesh {
  readonly topOver: (floor: Vec3, standing: Vec3) => number;
  readonly hides: (at: Vec3) => boolean;
  readonly takePatiently: (load: Grown) => Patient<void>;
}

function swaysOf(kind: GiantKind, form: number): GiantSways['givesAt'] {
  let givesAt: GiantSways['givesAt'] | undefined;
  return (at) => {
    if (!givesAt) {
      const plan = planTree(kind, form);
      const trunk = trunkOf(plan);
      givesAt = giantSways(growLimbs(plan, trunk), trunk, plan.recipe.forks).givesAt;
    }
    return givesAt(at);
  };
}

interface Skin {
  readonly body: LayeredBody;
  readonly gives: number;
}

function* skinsOf({ vertices, triangles }: PlantBody): Patient<readonly Skin[]> {
  const mesh: DrawnMesh = { metres: new Float32Array(vertices), floats: JUNGLE_VERTEX_FLOATS, triangles };
  const [bytes, small] = [new Uint8Array(vertices), new Int8Array(vertices)];
  const isBark = (corner: number): boolean => Math.floor(bytes[(corner * JUNGLE_VERTEX_FLOATS + PAINT_AT) * FLOAT]! / MATTER_STEP) === JUNGLE_MATTER.bark;
  const loosest = ({ from, to }: SkinSpan): number => triangles.subarray(from, to).reduce((most, corner) => Math.max(most, small[(corner * JUNGLE_VERTEX_FLOATS + PAINT_AT) * FLOAT - 1]!), 0);
  const isRooted = ({ from, to }: SkinSpan): boolean => triangles.subarray(from, to).some((corner) => mesh.metres[corner * JUNGLE_VERTEX_FLOATS + 1]! < GIANT_FLESH.rootedUnder);
  return yield* mappedPatiently(skinsIn(mesh, isBark), (span): Skin => ({ body: skinOf(mesh, span), gives: isRooted(span) ? 0 : (loosest(span) / SIGNED) * TREE_SWAYS.span }), GIANT_FLESH.stride);
}

const branchesOf = (skins: readonly Skin[]): readonly (readonly Skin[])[] => Array.from({ length: Math.ceil(skins.length / GIANT_FLESH.branch) }, (_, index) => skins.slice(index * GIANT_FLESH.branch, (index + 1) * GIANT_FLESH.branch));

function* woodOf(kind: GiantKind, form: number, body: PlantBody): Patient<GiantWood> {
  const skins = yield* skinsOf(body);
  const givesAt = swaysOf(kind, form);
  const still = together(skins.filter(({ gives }) => gives === 0).map((skin) => skin.body));
  const branches = branchesOf(skins.filter(({ gives }) => gives > 0)).map((branch): YieldingWood => ({ body: together(branch.map((skin) => skin.body)), most: Math.max(...branch.map(({ gives }) => gives)), givesAt }));
  return { still, yielding: branches, whole: together([still, ...branches.map((branch) => branch.body)]) };
}

function* stillWoodOf(body: PlantBody): Patient<GiantWood> {
  const still = together((yield* skinsOf(body)).map((skin) => skin.body));
  return { still, yielding: [], whole: still };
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
  readonly wayBack: (way: Vec3) => Vec3;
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
    wayBack: (way) => scale(unturned(way), 1 / size),
    upright: (grown) => scale(turned(grown), size),
  };
}

const LIGHT_TREE_STANCE: Stance = (() => {
  const foot: Vec3 = [LIGHT_TREE.at[0], LIGHT_TREE.foot, LIGHT_TREE.at[1]];
  const same = (at: Vec3): Vec3 => at;
  return { foot, size: 1, reaches: 0, shrinks: 1, back: (at) => sub(at, foot), forth: (grown) => add(foot, grown), wayBack: same, upright: same };
})();

const standsAs = (body: LayeredBody, { foot, size, reaches, shrinks, back, upright }: Stance): LayeredBody => carried(body, { middle: add(foot, upright(body.middle)), reach: body.reach * size + reaches, shrinks, back });

function blownBranches({ yielding: branches }: GiantWood, { size, wayBack, upright }: Stance, breeze: () => Breeze): readonly YieldingBody[] {
  return branches.map(({ body, most, givesAt }) => {
    const farthest = mostSwayed(most * size, BREEZE_STRONGEST) / size;
    return yielding(body, {
      farthest,
      most: () => (farthest * breeze().strength) / BREEZE_STRONGEST,
      shiftAt: (rest) => wayBack(swayedBy(upright(rest), givesAt(rest) * size, breeze())),
    });
  });
}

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
  const felt = rootsAir(space, air);
  let giants: readonly Giant[] = [];
  const squares = new Map<string, readonly Giant[]>();
  const nearest = (at: Vec3): readonly Giant[] => {
    const local = space.localOf(at);
    const cube = local.map((metres) => Math.floor(metres / square));
    const key = cube.join();
    const known = squares.get(key);
    if (known) return known;
    const middle = cube.map((each) => (each + 0.5) * square) as unknown as Vec3;
    const near = giants.filter(({ reaches }) => distanceBetween(reaches.middle, middle) < reaches.reach + square * Math.sqrt(3));
    squares.set(key, near);
    return near;
  };
  const inWorld = (body: LayeredBody): LayeredBody => carried(body, { middle: space.worldOf(body.middle), reach: body.reach / bends, shrinks: bends, back: space.localOf });
  const giantOf = (wood: GiantWood, stance: Stance, breeze: () => Breeze = () => STILL): Giant => ({ stance, reaches: standsAs(wood.whole, stance), trunk: wood.still, branches: blownBranches(wood, stance, breeze) });
  const trunkOfGiant = ({ trunk, stance }: Giant): LayeredBody => inWorld(standsAs(trunk, stance));
  const giantsAt = createGathering(nearest, trunkOfGiant, ({ branches, stance }) => inWorld(standsAs(together(branches), stance)));
  const trunksAt = createGathering(nearest, trunkOfGiant);
  return {
    *takePatiently({ jungle, grown, lightTree }) {
      const woods = new Map<GiantKind, GiantWood[]>();
      for (const [kind, forms] of grown) {
        if (!isGiant(kind)) continue;
        for (const [form, { bodies }] of forms.entries()) {
          const wood = yield* woodOf(kind, form, bodies.whole);
          woods.set(kind, [...(woods.get(kind) ?? []), wood]);
          yield;
          isWithin(wood.still, UP);
          yield;
        }
      }
      const sown = jungle.runs.flatMap(({ kind, form, first, count }) => (isGiant(kind) ? Array.from({ length: count }, (_, index) => {
        const row = rowAt(jungle, first + index);
        const { foot, turn, tall, own } = row;
        return giantOf(woods.get(kind)![form]!, stanceOf(row), breezeFelt({ foot, up: UP, calmly: [Math.cos(turn), 0, Math.sin(turn)], tall, own }, felt));
      }) : []));
      const shining = yield* stillWoodOf(lightTree.near);
      squares.clear();
      giants = [giantOf(shining, LIGHT_TREE_STANCE), ...sown];
    },
    holds: (at) => isWithin(giantsAt(at), at),
    hides: (at) => isWithin(trunksAt(at), at),
    freeAt: (at, within) => giantsAt(at).outside(at, within),
    carries: (at) => {
      const local = space.localOf(at);
      for (const { branches, stance } of nearest(at)) {
        const place = carriedByFirst(branches)(stance.back(local));
        if (place) return () => space.worldOf(stance.forth(place()));
      }
      return undefined;
    },
    topOver: createFooting(giantsAt).topOver,
  };
}
