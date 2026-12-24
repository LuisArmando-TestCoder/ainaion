/** @central The cloths and the chimes of the great hall as triangles. A cloth takes the shape that physics found for it and gets smooth normals; its colour slot carries where on the cloth a point lies, in metres across and along, and which weave it is, so the pattern is painted in the picture and not stored. Fringe and rods are added here. */
import { cross, normalize, sub, type Vec3 } from '../math/vec3.ts';
import { CHIME, CHIMES, CLOTHS, type Drape, HANGINGS, hungAt, tubeLength } from '../world/hangings.ts';
import { smoothTurned, stick, WORK_MATTERS, WORK_PAINT, type Works } from './work-shapes.ts';
import { inHall } from './temple-shell.ts';

const { across, spacing, wide, fringe, rod } = HANGINGS;
const WEAVE = WORK_MATTERS.indexOf('weave');
export const longestCloth = 16;

export function hangCloths(works: Works, drapes: readonly Drape[]): void {
  for (const cloth of CLOTHS) {
    const drape = drapes[cloth.cut];
    if (!drape) continue;
    const { rows, points } = drape;
    const columns = across + 1;
    const at = (row: number, column: number): Vec3 => {
      const spot = (Math.min(rows - 1, Math.max(0, row)) * columns + Math.min(across, Math.max(0, column))) * 3;
      return hungAt(cloth, [points[spot]!, points[spot + 1]!, points[spot + 2]!]);
    };
    const normalAt = (row: number, column: number): Vec3 => normalize(cross(sub(at(row + 1, column), at(row - 1, column)), sub(at(row, column + 1), at(row, column - 1))));
    const own = cloth.weave + ((rows - 1) * spacing) / longestCloth;
    const corner = (row: number, column: number): void => {
      works.data.push(...at(row, column), ...normalAt(row, column), (column / across - 0.5) * wide, row * spacing, own, WEAVE);
    };
    for (let row = 0; row + 1 < rows; row++) for (let column = 0; column < across; column++) for (const [down, right] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) corner(row + down, column + right);
    for (let thread = 0; thread <= across * 2; thread++) {
      const [from, to] = [at(rows - 1, Math.floor(thread / 2)), at(rows - 1, Math.ceil(thread / 2))];
      const top: Vec3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
      stick(works, top, [top[0], top[1] - fringe, top[2]], 0.008, thread % 2 === 0 ? WORK_PAINT.gold : WORK_PAINT.oxblood, 'silk', 3);
    }
    const bend = rows - 1 - Math.round(HANGINGS.tail / spacing);
    for (const row of [0, bend]) {
      const middle = at(row, across / 2);
      const reach = wide / 2 + 0.1;
      const end = (sign: number): Vec3 => (cloth.axis === 'front' ? [middle[0], middle[1] + rod, middle[2] + sign * reach] : [middle[0] + sign * reach, middle[1] + rod, middle[2]]);
      stick(works, end(-1), end(1), rod, WORK_PAINT.gold, 'gold', 8);
      if (row === 0) for (const sign of [-0.8, 0.8]) stick(works, end(sign), [end(sign)[0], 10, end(sign)[2]], 0.012, WORK_PAINT.gold, 'gold', 4);
    }
  }
}

export function hangChimes(works: Works): void {
  for (const { at: [front, height, side], cord } of CHIMES) {
    const { tubes, ring, reach, disc, sail } = CHIME;
    stick(works, [front, height, side], [front, height + cord, side], 0.006, WORK_PAINT.gold, 'gold', 4);
    smoothTurned(works, inHall, [front, side], [[height - 0.03, 0], [height - 0.03, disc], [height, disc], [height + 0.03, disc * 0.5], [height + 0.06, 0]], 18, WORK_PAINT.lacquer, 'lacquer');
    for (let tube = 0; tube < tubes; tube++) {
      const turn = (tube / tubes) * 2 * Math.PI;
      const [x, z] = [front + Math.cos(turn) * ring, side + Math.sin(turn) * ring];
      const top = height - 0.12;
      stick(works, [x, height - 0.03, z], [x, top, z], 0.0025, WORK_PAINT.gold, 'gold', 3);
      smoothTurned(works, inHall, [x, z], [[top - tubeLength(tube), 0.001], [top - tubeLength(tube), reach], [top, reach], [top, 0.001]], 10, [0.78, 0.8, 0.84], 'chime');
    }
    stick(works, [front, height - 0.03, side], [front, height - sail, side], 0.0025, WORK_PAINT.gold, 'gold', 3);
    smoothTurned(works, inHall, [front, side], [[height - 0.47, 0.001], [height - 0.47, ring * 0.62], [height - 0.44, ring * 0.62], [height - 0.44, 0.001]], 14, WORK_PAINT.timber, 'wood');
    smoothTurned(works, inHall, [front, side], [[height - sail - 0.13, 0], [height - sail - 0.07, 0.05], [height - sail, 0.001]], 5, WORK_PAINT.jade, 'silk');
  }
}
