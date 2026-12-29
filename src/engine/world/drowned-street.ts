/** @central The drowned street: two rows of garden lamp posts that walk down into a lake, each pair sunk deeper than the last, until the lanterns rest just above the water. The lake lies where the sun truly sets, or the lanterns would not all come down. Nothing explains the street. Every post carries a garden lantern, which leaves it by day and settles back and lights at dusk, exactly as in the gardens (floating-lanterns.ts). The posts listed here are what the garden scatter draws, what stops a being, and what a boat keeps clear of. DROWNED_STREET holds the place and the rows. */
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { KeptClear } from './moorings.ts';
import { surfaceRadius, type Planet } from './planet.ts';
import { STREET_LAMP } from './street-lamp.ts';
import { PLANET } from './terrain-params.ts';

export const DROWNED_STREET = {
  from: [-0.528932, 0.61115, -0.588835],
  heading: Math.PI / 2,
  firstMetres: 13,
  everyMetres: 6.5,
  pairs: 6,
  halfWide: 2.7,
  sinksMore: 0.7,
  leans: 0.05,
  solidMetres: 0.25,
  keepsHullsOff: 0.65,
  seenFrom: 4,
} as const;

const D = DROWNED_STREET;

export interface StreetPost {
  readonly direction: Vec3;
  readonly root: Vec3;
  readonly up: Vec3;
}

interface Axes {
  readonly ahead: Vec3;
  readonly aside: Vec3;
}

function axesAt(up: Vec3, turn: number): Axes {
  const east = normalize(cross([0, 1, 0], up));
  const ahead = add(scale(east, Math.cos(turn)), scale(cross(up, east), Math.sin(turn)));
  return { ahead, aside: cross(up, ahead) };
}

export function alongStreet(metres: number, aside: number): Vec3 {
  const start = normalize(D.from);
  const axes = axesAt(start, D.heading);
  return normalize(add(scale(start, PLANET.radius), add(scale(axes.ahead, metres), scale(axes.aside, aside))));
}

export function streetPostsOn(planet: Planet): readonly StreetPost[] {
  return Array.from({ length: D.pairs * 2 }, (_, index) => {
    const pair = Math.floor(index / 2);
    const direction = alongStreet(D.firstMetres + pair * D.everyMetres, index % 2 ? D.halfWide : -D.halfWide);
    const sunk = (D.sinksMore * pair) / (D.pairs - 1);
    const lean = scale(axesAt(direction, index * 1.7).ahead, D.leans * Math.sin(index * 2.4));
    return { direction, root: scale(direction, surfaceRadius(planet, direction) - sunk), up: normalize(add(direction, lean)) };
  });
}

export function streetView(): { readonly at: Vec3; readonly toward: Vec3 } {
  const at = alongStreet(D.seenFrom, 0);
  return { at, toward: sub(alongStreet(D.firstMetres + D.pairs * D.everyMetres, 0), at) };
}

export interface StreetSolid {
  readonly topAt: (direction: Vec3) => number;
  readonly keptClear: readonly KeptClear[];
}

export function createStreetSolid(planet: Planet): StreetSolid {
  const posts = streetPostsOn(planet).map(({ direction, root }) => ({ direction, top: dot(root, direction) + STREET_LAMP.lanternFoot }));
  const middle = alongStreet(D.firstMetres + ((D.pairs - 1) * D.everyMetres) / 2, 0);
  const farthest = Math.cos((D.pairs * D.everyMetres) / PLANET.radius);
  const touches = Math.cos(D.solidMetres / PLANET.radius);
  return {
    topAt: (direction) => (dot(direction, middle) < farthest ? -Infinity : posts.find((post) => dot(post.direction, direction) > touches)?.top ?? -Infinity),
    keptClear: posts.map(({ direction }) => ({ up: direction, metres: D.keepsHullsOff })),
  };
}

const f = (value: number): string => value.toFixed(5);
const vectors = (name: string, items: readonly Vec3[]): string => `const ${name} = array<vec3f, ${items.length}>(${items.map((item) => `vec3f(${item.map(f).join(', ')})`).join(', ')});`;

export function drownedStreetWgsl(posts: readonly StreetPost[], cellUnder: (direction: Vec3) => readonly number[]): string {
  return `
const STREET_CELLS = array<vec3i, ${posts.length}>(${posts.map(({ direction }) => `vec3i(${cellUnder(direction).join(', ')})`).join(', ')});
${vectors('STREET_ROOTS', posts.map(({ root }) => root))}
${vectors('STREET_UPS', posts.map(({ up }) => up))}

fn emitStreetLamp(site: SolidCell) {
  for (var index = 0; index < ${posts.length}; index++) {
    let root = STREET_ROOTS[index];
    if (all(site.cell == STREET_CELLS[index]) && distance(root, params.reference.xyz) < REACH) {
      let own = unitOf(site.traits >> 16u);
      let biome = rulingBiome(biomeAt(root, normalize(root)));
      emit(u32(LAMP_POST), root, STREET_UPS[index], own, biome, ${f(D.heading)}, 1.0);
      emit(LANTERN, root, STREET_UPS[index], own, biome, ${f(D.heading)}, 1.0);
    }
  }
}
`;
}
