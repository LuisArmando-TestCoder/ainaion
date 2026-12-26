/** @central The body of a bat with its wings spread flat, in metres for a bat of BAT_MESH.span, nose along z and wings along x. A corner carries what it is: `own.x` is how much it glows, for the eyes, and `own.y` is 1 on the wings, which the shader beats and folds at the wrist. WING says where the joints of the right wing are, so that the shader can draw the fingers in the skin. */
import { add, type Vec3 } from '../../math/vec3.ts';
import { flat, newGrowth, tube, turned } from './growth-shapes.ts';

export const BAT_MESH = { span: 0.52, sides: 7 } as const;

type Flat = readonly [x: number, z: number];

export const BAT_WING = {
  shoulder: [0.022, 0.024],
  elbow: [0.088, -0.004],
  wrist: [0.135, 0.056],
  thumb: [0.142, 0.075],
  tips: [[0.26, 0.004], [0.214, -0.078], [0.142, -0.098]],
  scallops: [[0.226, -0.034], [0.171, -0.07], [0.084, -0.072]],
  hip: [0.018, -0.07],
} as const satisfies Record<string, Flat | readonly Flat[]>;

export function batMesh(): Float32Array<ArrayBuffer> {
  const growth = newGrowth();
  const { shoulder, elbow, wrist, thumb, tips, scallops, hip } = BAT_WING;
  tube(growth, [[0.092, 0.004, 0.004], [0.084, 0.012, 0.006], [0.066, 0.021, 0.008], [0.046, 0.018, 0.004], [0.026, 0.026, 0], [-0.012, 0.028, -0.002], [-0.05, 0.018, -0.002], [-0.078, 0.004, 0]].map(([z, radius, y]) => ({ at: [0, y!, z!] as Vec3, radius: radius!, glow: 0, loose: 0 })), BAT_MESH.sides);
  for (const hand of [-1, 1]) {
    const root: Vec3 = [hand * 0.012, 0.022, 0.06];
    const [tip, inner, outer] = [add(root, [hand * 0.013, 0.036, -0.008]), add(root, [-hand * 0.008, 0.002, -0.004]), add(root, [hand * 0.012, -0.004, 0.002])];
    flat(growth, [inner, outer, tip], [0, 0, 0], [0, 0, 0], [0, 0.3, 0.95]);
    turned(growth, [hand * 0.0115, 0.014, 0.0815], [{ radius: 0, y: -0.0042, glow: 1 }, { radius: 0.0042, y: 0, glow: 1 }, { radius: 0, y: 0.0042, glow: 1 }], 5);
    const spread = ([x, z]: Flat): Vec3 => [hand * x, 0, z];
    const skin = (...corners: readonly [Flat, Flat, Flat]): void => flat(growth, corners.map(spread) as unknown as [Vec3, Vec3, Vec3], [0, 0, 0], [1, 1, 1], [0, 1, 0]);
    const edge: readonly Flat[] = tips.flatMap((at, index) => [at, scallops[index]!]);
    edge.slice(1).forEach((at, index) => skin(wrist, edge[index]!, at));
    skin(wrist, edge.at(-1)!, elbow);
    skin(elbow, edge.at(-1)!, hip);
    skin(elbow, hip, shoulder);
    skin(wrist, elbow, shoulder);
    skin(wrist, thumb, [wrist[0] - 0.008, wrist[1]]);
  }
  return new Float32Array(growth.data);
}
