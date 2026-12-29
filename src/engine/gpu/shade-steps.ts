/** @central How far a shadow may move before its picture is drawn anew, so that nobody sees it step. Two things hide a step: a pixel, which covers more ground the farther the nearest spot that reads the picture lies from the lens, and the soft edge every shadow has, in which a short step is only a slight change of brightness. Near the lens the edge hides more, far away the pixel does, and one passes smoothly into the other. */
import type { Mat4 } from '../math/mat4.ts';
import { turnKeepingShadows } from '../world/sun-lens.ts';
import { TREE_SHADE } from './shaders/tree-shade.wgsl.ts';

const { reaches, pixels, blurTexels, handsOver, unseen } = TREE_SHADE;
const READ_FROM = [0, reaches[0] * handsOver] as const;

export const pixelAngle = (viewProjection: Mat4, picturePixels: number): number => 2 / (Math.hypot(viewProjection[1]!, viewProjection[5]!, viewProjection[9]!) * picturePixels);

export const softEdge = (layer: number): number => ((2 * reaches[layer]!) / pixels) * (2 * blurTexels + 1);

export const nearestRead = (layer: number, lensAway: number): number => Math.max(0, READ_FROM[layer]! - lensAway, lensAway - reaches[layer]!);

export const unseenStep = (layer: number, lensAway: number, angle: number): number => Math.hypot(unseen.shareOfEdge * softEdge(layer), unseen.pixels * angle * nearestRead(layer, lensAway));

export const unseenTurn = (layer: number, sunHeight: number, lensAway: number, angle: number): number =>
  turnKeepingShadows(sunHeight, { metres: unseenStep(layer, lensAway, angle), tall: unseen.tall, leastDegrees: unseen.leastDegrees }, unseen.mostDegrees);
