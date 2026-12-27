/** @central The thin edge of another colour where one material of the ground gives way to the next. Every material reacts in its own way: sand turns damp and dark, grass dries to straw, rock takes on moss, snow turns blue as it thins, salt blushes, and earth beside a path darkens. MATERIAL_BORDERS is the whole table and holds for every planet; a recipe may bring its own `borders` for the materials it wants otherwise. `tint` multiplies the colour of the ground, `strength` says how much of that shows, and `strongestAt` is how much of the material is left where it shows most, from 0 to 1. */
export const BORDERED_MATERIALS = ['sand', 'rock', 'meadow', 'snow', 'salt', 'path'] as const;

export type BorderedMaterial = (typeof BORDERED_MATERIALS)[number];

export interface MaterialBorder {
  readonly tint: readonly [number, number, number];
  readonly strength: number;
  readonly strongestAt: number;
}

export const MATERIAL_BORDERS: Readonly<Record<BorderedMaterial, MaterialBorder>> = {
  sand: { tint: [0.62, 0.52, 0.44], strength: 0.45, strongestAt: 0.55 },
  rock: { tint: [0.62, 0.95, 0.5], strength: 0.4, strongestAt: 0.5 },
  meadow: { tint: [1.5, 1.18, 0.7], strength: 0.32, strongestAt: 0.62 },
  snow: { tint: [0.7, 0.88, 1.12], strength: 0.45, strongestAt: 0.4 },
  salt: { tint: [1.12, 0.8, 0.76], strength: 0.4, strongestAt: 0.35 },
  path: { tint: [0.58, 0.5, 0.42], strength: 0.5, strongestAt: 0.4 },
};

const f = (value: number): string => value.toFixed(4);

export function borderShare({ strength, strongestAt }: MaterialBorder, weight: number): number {
  const side = weight < strongestAt ? weight / strongestAt : (1 - weight) / (1 - strongestAt);
  const share = Math.max(0, Math.min(1, side));
  return strength * share * share * (3 - 2 * share);
}

export const materialBordersWgsl = (own: Partial<typeof MATERIAL_BORDERS> = {}): string => `
fn borderShare(weight: f32, strength: f32, strongestAt: f32) -> f32 {
  return strength * smoothstep(0.0, 1.0, select((1.0 - weight) / (1.0 - strongestAt), weight / strongestAt, weight < strongestAt));
}

fn bordered(albedo: vec3f, ${BORDERED_MATERIALS.map((material) => `${material}: f32`).join(', ')}) -> vec3f {
  var tint = vec3f(1.0);
${BORDERED_MATERIALS.map((material) => {
    const { tint, strength, strongestAt } = own[material] ?? MATERIAL_BORDERS[material];
    return `  tint *= mix(vec3f(1.0), vec3f(${tint.map(f).join(', ')}), borderShare(${material}, ${f(strength)}, ${f(strongestAt)}));`;
  }).join('\n')}
  return albedo * tint;
}
`;
