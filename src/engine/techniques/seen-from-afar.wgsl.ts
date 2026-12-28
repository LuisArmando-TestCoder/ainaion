/** @central How anything stays in the picture from every distance. Nothing goes because it is far: each stage of a thing hands over to a simpler one that already wears its colours, and every detail of true size `metres` settles into its own mean before a pixel is too wide to show it. `stillSeen` is that share, 1 while the detail can be told apart and 0 once only its mean is left; `SEEN_FROM_AFAR.until` names how wide a pixel may grow, as a share of the detail, before it starts to settle and when it has. Multiply what a detail adds around its mean by it, never the thing itself, so what is left from afar is the thing without its detail and not a hole. */
import { smoothstep } from '../math/smoothstep.ts';
import { f } from '../math/wgsl-values.ts';

export const SEEN_FROM_AFAR = { until: [0.35, 0.9] } as const;

const [SETTLES, SETTLED] = SEEN_FROM_AFAR.until;

export const stillSeen = (metres: number, metresPerPixel: number): number => 1 - smoothstep(SETTLES, SETTLED, metresPerPixel / metres);

export const SEEN_FROM_AFAR_WGSL = `
fn stillSeen(metres: f32, metresPerPixel: f32) -> f32 {
  return 1.0 - smoothstep(${f(SETTLES)}, ${f(SETTLED)}, metresPerPixel / metres);
}
`;
