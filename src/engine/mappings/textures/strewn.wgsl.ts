/** @central Single things that lie loose on a surface: pebbles, straw, twigs, fallen crumbs, coarse grains. Each thing is one flat or domed oval with a size, a turn, a bend and a colour of its own, so no two are the same and none is a bump of the ground. Space is cut into cubes of `metres`; a cube holds one thing at most, lying on the surface that passes its middle and never reaching out of the cube, so one look finds it. `rough` chips its rim, pits its face and lets earth cling to its foot, so a stone is no polished bead; the chips are cut from the block of lumps and cost one look where such a thing lies and none beside it; a shader without that block asks for a kit that is not `chipped`. `long` and `wide` are half its size as shares of the cube, `stands` its height, `share` how many cubes hold one, and `heeds` lets that share listen to the place as any layer does (heeds.ts). `paints` are two colours it lies between, as shares of the colour of the ground, so stones belong to their planet. Things are laid in the order of the list, later ones on top. A list must repeat within the metres a place is counted in (`strewnRepeatsIn`). It needs hash3, the block of `lumps` and the Spot of material-grammar.wgsl.ts. */
import type { Vec3 } from '../../math/vec3.ts';
import { f, vec3 } from '../../math/wgsl-values.ts';
import { type Heed, heededWgsl } from './heeds.ts';

export interface StrewnThing {
  readonly name: string;
  readonly like: string;
  readonly metres: number;
  readonly long: number;
  readonly wide: number;
  readonly stands: number;
  readonly share: number;
  readonly bends: number;
  readonly rough?: number;
  readonly paints: readonly [Vec3, Vec3];
  readonly heeds?: readonly Heed[];
  readonly alone?: number;
}

export interface StrewnThings {
  readonly hears?: readonly string[];
  readonly salt: number;
  readonly things: readonly StrewnThing[];
}

export const STREWN = { strays: 0.2, lifted: 0.15, longest: 0.25, smallest: 0.5, facets: 0.4, shadeTo: 1.7, shades: 0.5, chips: { metres: 0.8, rim: 0.5, face: 0.55, pits: 0.9 }, clings: [0.35, 1] } as const;

const S = STREWN;

export const strewnRepeatsIn = ({ things }: StrewnThings, metres: number): boolean => things.every((thing) => Math.abs(metres / thing.metres - Math.round(metres / thing.metres)) < 1e-6 * (metres / thing.metres) && Math.max(thing.long, thing.wide) <= S.longest);

export const strewnKitWgsl = ({ chipped = true }: { readonly chipped?: boolean } = {}): string => `
struct Strewn {
  leans: vec3f,
  covers: f32,
  own: f32,
  shades: f32,
  pitted: f32,
  earthy: f32,
}

const NOTHING_STREWN = Strewn(vec3f(0.0), 0.0, 0.0, 0.0, 0.0, 0.0);

struct Laid {
  paint: vec3f,
  covers: f32,
  leans: vec3f,
  shades: f32,
  earthy: f32,
}

fn strewnIn(spot: Spot, out: vec3f, metres: f32, half: vec2f, stands: f32, bends: f32, rough: f32, cells: i32, salt: u32, share: f32) -> Strewn {
  let pixel = pixelOf(spot.across, spot.down);
  let seen = stillSeen(2.0 * metres * half.x, pixel);
  if (seen <= 0.0) {
    return NOTHING_STREWN;
  }
  let place = spot.at / metres;
  let home = floor(place);
  if (abs(dot(place - home - 0.5, out)) > ${f(S.lifted + (S.strays * Math.sqrt(3)) / 2)}) {
    return NOTHING_STREWN;
  }
  let h = hash3(((vec3i(home) % cells) + cells) % cells, salt);
  let own = f32(h >> 24u) / 255.0;
  let middle = home + 0.5 + (vec3f(f32(h & 31u), f32((h >> 5u) & 31u), f32((h >> 10u) & 31u)) / 31.0 - 0.5) * ${f(S.strays)};
  let off = place - middle;
  let lifted = dot(off, out);
  if (own >= share || abs(lifted) > ${f(S.lifted)}) {
    return NOTHING_STREWN;
  }
  let first = normalize(cross(out, select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(out.y) > 0.7)));
  let turn = f32((h >> 15u) & 511u) * ${f((2 * Math.PI) / 512)};
  let along = first * cos(turn) + cross(out, first) * sin(turn);
  let aside = cross(out, along);
  let each = fract(own * 571.3);
  let size = half * mix(${f(S.smallest)}, 1.0, each);
  let x = dot(off, along) / size.x;
  let y = dot(off, aside) / size.y + (x * x - 0.4) * bends * (each - 0.5) * 2.0;
  let faces = max(abs(x + 0.35 * y), abs(y - 0.35 * x));
  let round = mix(length(vec2f(x, y)), faces, ${f(S.facets)} * step(half.x, 2.0 * half.y));
  if (round > ${f(S.shadeTo)}) {
    return NOTHING_STREWN;
  }
  var chips = vec4f(0.0, 0.0, 0.0, 0.5);${chipped ? `
  if (rough > 0.0) {
    chips = lumpsAt(off, pixel / metres, half.x * ${f(S.chips.metres)}, vec3f(own, each, 0.0) * 7.0);
  }` : ''}
  let pitted = rough * (0.5 - chips.w);
  let reach = round + ${f(S.chips.rim)} * pitted;
  let blur = clamp(pixel / (metres * size.y), 0.05, 0.9);
  let covers = (1.0 - smoothstep(1.0 - blur, 1.0 + blur, reach)) * seen;
  let falls = (along * x / size.x + aside * y / size.y) * stands / sqrt(max(1.15 - reach * reach, 0.1)) + chips.xyz * (rough * ${f(S.chips.face)} * stands);
  return Strewn(falls, covers, each, (1.0 - smoothstep(0.8, ${f(S.shadeTo)}, reach)) * (1.0 - covers) * seen, pitted, rough * smoothstep(${f(S.clings[0])}, ${f(S.clings[1])}, reach + 1.2 * pitted));
}
`;

const laidWgsl = ({ hears, salt }: StrewnThings, wraps: number) => ({ name, metres, long, wide, stands, share, bends, rough = 0, paints, heeds, alone }: StrewnThing, index: number): string => `
  let ${name} = strewnIn(spot, out, ${metres.toFixed(6)}, vec2f(${f(long)}, ${f(wide)}), ${f(stands)}, ${f(bends)}, ${f(rough)}, ${Math.round(wraps / metres)}, ${salt + index}u, ${f(share)} * ${heededWgsl(heeds, [], hears, alone)});
  laid = Laid(mix(laid.paint, mix(${vec3(paints[0])}, ${vec3(paints[1])}, fract(${name}.own * 37.7)) * (1.0 - ${f(S.chips.pits)} * ${name}.pitted), ${name}.covers), max(laid.covers, ${name}.covers), mix(laid.leans, ${name}.leans, ${name}.covers), max(laid.shades * (1.0 - ${name}.covers), ${name}.shades), mix(laid.earthy, ${name}.earthy, ${name}.covers));`;

export const strewnWgsl = (name: string, strewn: StrewnThings, wraps: number): string => `
fn ${name}(spot: Spot, out: vec3f${(strewn.hears ?? []).map((each) => `, ${each}: f32`).join('')}) -> Laid {
  var laid = Laid(vec3f(1.0), 0.0, vec3f(0.0), 0.0, 0.0);${strewn.things.map(laidWgsl(strewn, wraps)).join('')}
  return laid;
}
`;
