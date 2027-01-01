/** @central The one way a shader gets water. It names a water of WATER_SKINS and how that water lies, and is handed the whole stack: the layers of its skin, its foam down to the bubbles, and how it gathers the sun on its bed. `level` water lies in metres of its own room, `ball` water round a planet, `carried` water runs along a bed. The functions are called after the water: `seaSkinOnBall`, `riverSkin`, `lagoonSkinFocus`. A shader that mirrors, drowns or ripples a water without asking here is refused by the lint rule `ainaion/worn-water`, so every water that is added later wears its layers from the start. */
import { GRAVITY } from '../gravity/pull.ts';
import { FROTH_WGSL, SEEN_FROM_AFAR_WGSL, SUN_NET_WGSL, WATER_CELLS_WGSL, WATER_SKIN_WGSL, WATER_SKINS, waterCarriedWgsl, waterFocusOnBallWgsl, waterFocusWgsl, waterOnBallWgsl, waterSkinWgsl } from '../mappings/textures/index.ts';

export interface WornWater {
  readonly lies: 'level' | 'ball' | 'carried';
  readonly measures?: boolean;
  readonly focuses?: Readonly<Record<string, number>>;
}

export const wornWaterWgsl = (water: keyof typeof WATER_SKINS, { lies, measures = true, focuses = {} }: WornWater): string => {
  const name = `${water}Skin`;
  const grammar = WATER_SKINS[water];
  const isBall = lies === 'ball';
  return [
    measures ? SEEN_FROM_AFAR_WGSL : '',
    WATER_SKIN_WGSL,
    WATER_CELLS_WGSL,
    FROTH_WGSL,
    Object.keys(focuses).length > 0 ? SUN_NET_WGSL : '',
    lies === 'carried' ? waterCarriedWgsl(name, grammar, GRAVITY) : waterSkinWgsl(name, grammar, GRAVITY),
    isBall ? waterOnBallWgsl(name) : '',
    ...Object.entries(focuses).flatMap(([on, from]) => [waterFocusWgsl(`${name}${on}`, grammar, GRAVITY, from), isBall ? waterFocusOnBallWgsl(`${name}${on}`) : '']),
  ].join('\n');
};
