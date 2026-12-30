/** @central How a meadow settles into smooth land with distance, its tresses as well as its colours. The clumps that stand on far ground and the ground itself both ask here, by the same metres from the lens, so neither keeps a shade that the other has lost and no dark tuft is left on smooth land. A meadow without `smooths` keeps its tresses until they are too fine to see. */
import type { MeadowPaint } from '../../world/meadow-paint.ts';
import { SILK } from '../../world/silk.ts';
import { f } from './wgsl-values.ts';

type Smoothing = Pick<MeadowPaint, 'smooths'>;

export const smoothedWgsl = ({ smooths }: Smoothing, place: string): string => (smooths ? `smoothstep(${smooths.lens.map(f).join(', ')}, distance(${place}, frame.camera.xyz))` : '0.0');

export const settledShadeWgsl = (meadow: Smoothing, shade: string, place: string): string => (meadow.smooths ? `mix(${shade}, ${f(SILK.meanShade)}, ${smoothedWgsl(meadow, place)})` : shade);
