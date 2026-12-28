import { add, cross, distanceBetween, dot, length, normalize, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { gradientNoise3 } from '../world/noise.ts';
import { blockedBy, leeFrom, OPEN_AIR, SHELTER, type Shelter, type ShelteredPlace, shutWithin } from '../world/shelter.ts';
import { PLANET } from '../world/terrain-params.ts';
import { anchorAt, directionOfCell, movedAnchor, northOf, PREVAILING, WIND, windSpeedAt, WIND_CELL_FLOATS, WIND_FLOATS, WIND_MIDDLE, windCellOf, type Cell, type WindAnchor } from '../world/wind-params.ts';

const N = WIND.cells;
const LAST = N - 1;
const COUNT = N * N;
const H = WIND.cellMetres;
const POST = WIND.postCells;
const POSTS = N / POST + 3;
const POST_METRES = POST * H;
const LEE_POSTS = [1, 2, 4];
const BEARINGS = SHELTER.bearings;

export interface Mover {
  readonly position: Vec3;
  readonly velocity: Vec3;
}

export interface WindField {
  readonly step: (mover: Mover, seconds: number) => void;
  readonly at: (position: Vec3) => Vec3;
  readonly over: (position: Vec3) => Vec3;
  readonly calmAt: (position: Vec3) => number;
  readonly aloft: () => Vec3;
  readonly anchor: () => WindAnchor;
  readonly cells: () => Float32Array;
  readonly blowHard: (hard: boolean) => void;
  readonly blowingHard: () => boolean;
}

export type HeightAt = (direction: Vec3) => number;
export type Blast = (position: Vec3) => Vec3;

const NO_BLAST: Blast = () => [0, 0, 0];

type Fill = (x: number, y: number) => number;

const indexOf = (x: number, y: number): number => y * N + x;
const onEdge = (x: number, y: number): boolean => x === 0 || y === 0 || x === LAST || y === LAST;
const turned = (u: number, v: number, bearing: number): Cell => {
  const angle = (2 * Math.PI * bearing) / BEARINGS;
  return [u * Math.cos(angle) - v * Math.sin(angle), u * Math.sin(angle) + v * Math.cos(angle)];
};
const clampCell = (value: number): number => Math.min(LAST, Math.max(0, value));

function scrolled(field: Float32Array, east: number, north: number, fill: Fill): Float32Array {
  const next = new Float32Array(COUNT);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const fromX = x + east;
      const fromY = y + north;
      const kept = fromX >= 0 && fromX < N && fromY >= 0 && fromY < N;
      next[indexOf(x, y)] = kept ? field[indexOf(fromX, fromY)]! : fill(x, y);
    }
  }
  return next;
}

function sampled(field: Float32Array, x: number, y: number): number {
  const cellX = Math.min(LAST - 1, Math.floor(clampCell(x)));
  const cellY = Math.min(LAST - 1, Math.floor(clampCell(y)));
  const partX = clampCell(x) - cellX;
  const partY = clampCell(y) - cellY;
  const low = field[indexOf(cellX, cellY)]! * (1 - partX) + field[indexOf(cellX + 1, cellY)]! * partX;
  const high = field[indexOf(cellX, cellY + 1)]! * (1 - partX) + field[indexOf(cellX + 1, cellY + 1)]! * partX;
  return low * (1 - partY) + high * partY;
}

function limited(value: number): number {
  return Math.min(WIND.fastest, Math.max(-WIND.fastest, value));
}

export function divergenceOf(u: Float32Array, v: Float32Array, x: number, y: number): number {
  return (u[indexOf(x + 1, y)]! - u[indexOf(x - 1, y)]! + v[indexOf(x, y + 1)]! - v[indexOf(x, y - 1)]!) / (2 * H);
}

export function createWindField(heightAt: HeightAt, start: Vec3, seed: number, blast: Blast = NO_BLAST, shelter: Shelter = OPEN_AIR, radius: number = PLANET.radius): WindField {
  const ballUnder = (position: Vec3): number => {
    const ground = heightAt(normalize(position));
    return ground > WIND.otherBall * radius ? ground : radius;
  };
  const landedAt = (position: Vec3): WindAnchor => anchorAt(position, PREVAILING, ballUnder(position));
  let anchor = landedAt(start);
  let speed: number = WIND.breeze;
  let hard = false;
  let elapsed = 0;
  let tick = 0;
  let owed = 0;
  let u: Float32Array = new Float32Array(COUNT);
  let v: Float32Array = new Float32Array(COUNT);
  let drift: Cell = [0, 0];
  const posts = new Float32Array(POSTS * POSTS);
  const postLee = new Float32Array(POSTS * POSTS);
  const lee = new Float32Array(COUNT);
  const shut = new Float32Array(COUNT);
  const around = new Float32Array(BEARINGS);
  let mover: Vec3 = scale(normalize(start), heightAt(normalize(start)));
  let moverLee = 0;
  const heights = new Float32Array(COUNT);
  const pressure = new Float32Array(COUNT);
  const source = new Float32Array(COUNT);
  const wanted = new Float32Array(COUNT);
  const beforeU = new Float32Array(COUNT);
  const beforeV = new Float32Array(COUNT);
  const packed = new Float32Array(WIND_FLOATS);
  const blasted = new Float32Array(WIND_FLOATS);

  const postAt = (x: number, y: number): number => posts[y * POSTS + x]!;
  const leeAt = (x: number, y: number): number => postLee[y * POSTS + x]!;
  const measureGround = (): void => {
    drift = [0, 0];
    for (let y = 0; y < POSTS; y++) for (let x = 0; x < POSTS; x++) posts[y * POSTS + x] = heightAt(directionOfCell(anchor, [(x - 1) * POST, (y - 1) * POST]));
    const [againstU, againstV] = upwind();
    const clampPost = (value: number): number => Math.min(POSTS - 1, Math.max(0, Math.round(value)));
    for (let y = 0; y < POSTS; y++) {
      for (let x = 0; x < POSTS; x++) {
        const here = postAt(x, y);
        postLee[y * POSTS + x] = leeFrom((bearing) => {
          const [u, v] = turned(againstU, againstV, bearing);
          return LEE_POSTS.reduce((most, away) => Math.max(most, blockedBy(postAt(clampPost(x + u * away), clampPost(y + v * away)) - here, away * POST_METRES)), 0);
        });
      }
    }
  };
  const upwind = (): Cell => {
    const flat = normalize(tangentPart(PREVAILING, anchor.centre));
    return [-dot(flat, anchor.east), -dot(flat, northOf(anchor))];
  };
  const blockedToward = (bearing: number): number => {
    const up = normalize(mover);
    const feet = Math.max(length(mover), heightAt(up));
    const against = normalize(tangentPart(scale(PREVAILING, -1), up));
    const [ahead, aside] = turned(1, 0, bearing);
    const way = add(scale(against, ahead), scale(cross(up, against), aside));
    return SHELTER.nearMetres.reduce<number>((most, metres) => Math.max(most, blockedBy(heightAt(normalize(add(mover, scale(way, metres)))) - feet, metres)), 0);
  };
  const lookAround = (seconds: number): void => {
    const bearing = tick % BEARINGS;
    around[bearing] = blockedToward(bearing);
    moverLee += (leeFrom((each) => around[each]!) - moverLee) * (1 - Math.exp(-seconds / SHELTER.feelsSeconds));
  };
  const placesNear = (): readonly ShelteredPlace[] =>
    shelter.places().filter(({ floor, middle, reach }) => floor !== undefined && dot(normalize(middle), anchor.centre) > Math.cos((reach + N * H) / anchor.radius));
  const shutRow = (y: number, near: readonly ShelteredPlace[]): void => {
    for (let x = 0; x < N; x++) {
      let most = 0;
      if (near.length > 0) {
        const direction = directionOfCell(anchor, [x, y]);
        for (const place of near) most = Math.max(most, shutWithin(place, scale(direction, place.floor!)));
      }
      shut[indexOf(x, y)] = most;
    }
  };
  const shutAll = (): void => {
    const near = placesNear();
    for (let y = 0; y < N; y++) shutRow(y, near);
  };
  const spreadBlast = (): void => {
    const [east, north] = [anchor.east, northOf(anchor)];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const pushed = blast(scale(directionOfCell(anchor, [x, y]), anchor.radius));
        blasted[indexOf(x, y) * WIND_CELL_FLOATS] = dot(pushed, east);
        blasted[indexOf(x, y) * WIND_CELL_FLOATS + 1] = dot(pushed, north);
      }
    }
  };
  const spreadGround = (): void => {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const alongX = (x + drift[0]) / POST + 1;
        const alongY = (y + drift[1]) / POST + 1;
        const postX = Math.floor(alongX);
        const postY = Math.floor(alongY);
        const low = postAt(postX, postY) + (postAt(postX + 1, postY) - postAt(postX, postY)) * (alongX - postX);
        const high = postAt(postX, postY + 1) + (postAt(postX + 1, postY + 1) - postAt(postX, postY + 1)) * (alongX - postX);
        heights[indexOf(x, y)] = low + (high - low) * (alongY - postY);
        const leeLow = leeAt(postX, postY) + (leeAt(postX + 1, postY) - leeAt(postX, postY)) * (alongX - postX);
        const leeHigh = leeAt(postX, postY + 1) + (leeAt(postX + 1, postY + 1) - leeAt(postX, postY + 1)) * (alongX - postX);
        lee[indexOf(x, y)] = leeLow + (leeHigh - leeLow) * (alongY - postY);
      }
    }
  };
  const aloftLocal = (): Cell => {
    const flat = tangentPart(PREVAILING, anchor.centre);
    return [dot(flat, anchor.east) * speed, dot(flat, northOf(anchor)) * speed];
  };

  const settle = (): void => {
    const [aloftU, aloftV] = aloftLocal();
    u.fill(aloftU);
    v.fill(aloftV);
    for (let bearing = 0; bearing < BEARINGS; bearing++) around[bearing] = blockedToward(bearing);
    moverLee = leeFrom((bearing) => around[bearing]!);
    measureGround();
    spreadGround();
    spreadBlast();
    shutAll();
  };

  const follow = (position: Vec3): void => {
    if (Math.abs(ballUnder(position) / anchor.radius - 1) > WIND.sameBall) {
      anchor = landedAt(position);
      settle();
      return;
    }
    const cell = windCellOf(anchor, normalize(position));
    const east = Math.trunc(cell[0] - WIND_MIDDLE);
    const north = Math.trunc(cell[1] - WIND_MIDDLE);
    if (east === 0 && north === 0) return;
    if (Math.abs(east) >= N / 2 || Math.abs(north) >= N / 2 || dot(normalize(position), anchor.centre) < 0.5) {
      anchor = landedAt(position);
      settle();
      return;
    }
    anchor = movedAnchor(anchor, east, north);
    const [aloftU, aloftV] = aloftLocal();
    u = scrolled(u, east, north, () => aloftU);
    v = scrolled(v, east, north, () => aloftV);
    drift = [drift[0] + east, drift[1] + north];
    if (Math.abs(drift[0]) >= POST || Math.abs(drift[1]) >= POST) measureGround();
    spreadGround();
    spreadBlast();
    shutAll();
  };

  const gustAt = (x: number, y: number): number => {
    const place = scale(directionOfCell(anchor, [x, y]), anchor.radius);
    const carried = add(place, scale(PREVAILING, -speed * WIND.gustDrift * elapsed));
    const size = 1 / WIND.gustMetres;
    return gradientNoise3(carried[0] * size, carried[1] * size, carried[2] * size, seed) * WIND.gustSource * (speed / WIND.breeze);
  };

  const refreshGusts = (): void => {
    for (let y = (tick / WIND.stepEvery) % WIND.gustSlices; y < N; y += WIND.gustSlices) {
      for (let x = 0; x < N; x++) source[indexOf(x, y)] = gustAt(x, y);
    }
  };

  const flowAt = ([x, y]: Cell, calm: number): Vec3 => add(scale(anchor.east, sampled(u, x, y) * (1 - calm)), scale(northOf(anchor), sampled(v, x, y) * (1 - calm)));

  const leeAround = (position: Vec3, [x, y]: Cell): number => {
    const above = length(position) - sampled(heights, x, y);
    const reached = 1 - smoothstep(SHELTER.leeFadesFrom, SHELTER.leeGoneAt, above);
    const beside = Math.max(0, 1 - distanceBetween(position, mover) / SHELTER.nearReach);
    return Math.max(sampled(lee, x, y) * reached, moverLee * beside);
  };

  const force = (mover: Mover, seconds: number): void => {
    const [aloftU, aloftV] = aloftLocal();
    const mixing = 1 - Math.exp(-WIND.mixing * seconds);
    for (let i = 0; i < COUNT; i++) {
      u[i] = u[i]! + (aloftU - u[i]!) * mixing;
      v[i] = v[i]! + (aloftV - v[i]!) * mixing;
    }
    const [moverX, moverY] = windCellOf(anchor, normalize(mover.position));
    const stirring = Math.min(1, length(mover.velocity) / WIND.wakeFullSpeed) * (1 - Math.exp(-WIND.wakeRate * seconds));
    const moverU = dot(mover.velocity, anchor.east) * WIND.wakeShare;
    const moverV = dot(mover.velocity, northOf(anchor)) * WIND.wakeShare;
    const reach = Math.ceil(WIND.wakeMetres / H);
    for (let y = Math.max(1, Math.round(moverY) - reach); y <= Math.min(LAST - 1, Math.round(moverY) + reach); y++) {
      for (let x = Math.max(1, Math.round(moverX) - reach); x <= Math.min(LAST - 1, Math.round(moverX) + reach); x++) {
        const away = Math.sqrt((x - moverX) ** 2 + (y - moverY) ** 2) * H;
        const drag = Math.max(0, 1 - away / WIND.wakeMetres) * stirring;
        const i = indexOf(x, y);
        u[i] = u[i]! + (moverU - u[i]!) * drag;
        v[i] = v[i]! + (moverV - v[i]!) * drag;
      }
    }
  };

  const advect = (seconds: number): void => {
    beforeU.set(u);
    beforeV.set(v);
    const cellsPerSecond = seconds / H;
    for (let y = 1; y < LAST; y++) {
      for (let x = 1; x < LAST; x++) {
        const i = indexOf(x, y);
        const fromX = x - beforeU[i]! * cellsPerSecond;
        const fromY = y - beforeV[i]! * cellsPerSecond;
        u[i] = sampled(beforeU, fromX, fromY);
        v[i] = sampled(beforeV, fromX, fromY);
      }
    }
  };

  const climbAt = (x: number, y: number): number => {
    const limit = WIND.steepestGrade;
    const gradeX = Math.min(limit, Math.max(-limit, (heights[indexOf(x + 1, y)]! - heights[indexOf(x - 1, y)]!) / (2 * H)));
    const gradeY = Math.min(limit, Math.max(-limit, (heights[indexOf(x, y + 1)]! - heights[indexOf(x, y - 1)]!) / (2 * H)));
    const i = indexOf(x, y);
    return (u[i]! * gradeX + v[i]! * gradeY) / WIND.layerDepth;
  };

  const project = (): void => {
    for (let y = 1; y < LAST; y++) {
      for (let x = 1; x < LAST; x++) {
        const i = indexOf(x, y);
        wanted[i] = (divergenceOf(u, v, x, y) - source[i]! - climbAt(x, y)) * (2 * H) * (2 * H);
      }
    }
    pressure.fill(0);
    for (let pass = 0; pass < WIND.relaxations; pass++) {
      for (let y = 1; y < LAST; y++) {
        for (let x = 1; x < LAST; x++) {
          const around = pressure[indexOf(Math.max(0, x - 2), y)]! + pressure[indexOf(Math.min(LAST, x + 2), y)]! + pressure[indexOf(x, Math.max(0, y - 2))]! + pressure[indexOf(x, Math.min(LAST, y + 2))]!;
          pressure[indexOf(x, y)] = (around - wanted[indexOf(x, y)]!) / 4;
        }
      }
    }
    for (let y = 1; y < LAST; y++) {
      for (let x = 1; x < LAST; x++) {
        const i = indexOf(x, y);
        u[i] = limited(u[i]! - (pressure[indexOf(x + 1, y)]! - pressure[indexOf(x - 1, y)]!) / (2 * H));
        v[i] = limited(v[i]! - (pressure[indexOf(x, y + 1)]! - pressure[indexOf(x, y - 1)]!) / (2 * H));
      }
    }
  };

  const holdEdges = (): void => {
    const [aloftU, aloftV] = aloftLocal();
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (!onEdge(x, y)) continue;
        u[indexOf(x, y)] = aloftU;
        v[indexOf(x, y)] = aloftV;
      }
    }
  };

  settle();
  return {
    step: (moving, seconds) => {
      mover = moving.position;
      elapsed += seconds;
      owed += seconds;
      tick += 1;
      follow(mover);
      lookAround(seconds);
      shutRow(tick % N, placesNear());
      if (tick % WIND.stepEvery !== 0) return;
      const target = hard ? WIND.gale : windSpeedAt(elapsed, seed);
      speed += (target - speed) * (1 - Math.exp(-owed / WIND.rampSeconds));
      refreshGusts();
      force(moving, owed);
      advect(owed);
      holdEdges();
      project();
      owed = 0;
    },
    at: (position) => {
      const cell = windCellOf(anchor, normalize(position));
      return scale(add(flowAt(cell, leeAround(position, cell)), blast(position)), 1 - shelter.shutAt(position));
    },
    calmAt: (position) => 1 - (1 - leeAround(position, windCellOf(anchor, normalize(position)))) * (1 - shelter.shutAt(position)),
    over: (position) => {
      const cell = windCellOf(anchor, normalize(position));
      return scale(add(flowAt(cell, sampled(lee, cell[0], cell[1])), blast(position)), 1 - Math.max(sampled(shut, cell[0], cell[1]), shelter.hollowAt(position)));
    },
    aloft: () => scale(tangentPart(PREVAILING, anchor.centre), speed),
    anchor: () => anchor,
    cells: () => {
      for (let i = 0; i < COUNT; i++) {
        const [blows, open] = [1 - lee[i]!, 1 - shut[i]!];
        packed[i * WIND_CELL_FLOATS] = (u[i]! * blows + blasted[i * WIND_CELL_FLOATS]!) * open;
        packed[i * WIND_CELL_FLOATS + 1] = (v[i]! * blows + blasted[i * WIND_CELL_FLOATS + 1]!) * open;
      }
      return packed;
    },
    blowHard: (blowing) => {
      hard = blowing;
    },
    blowingHard: () => hard,
  };
}
