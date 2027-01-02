/** @central The stone guardian that sits at the foot of the great temple's stairway, half lion and half dog, in its own metres: it looks along x, stands up along y, and its paws rest at nought. `partsAt` gives the plain masses a mason roughs out of the block, and `GUARDIAN` lists what the chisel left on them, each layer a formula that says how much of its height a spot has (mappings/geometry/carved.ts). */
import { gradientNoise3 } from '../math/noise.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { cross, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { blended, type Carving, ellipsoid, limb } from '../mappings/geometry/index.ts';

interface GuardianParts {
  readonly body: number;
  readonly tail: number;
  readonly mane: number;
  readonly head: number;
}

const MANE = { at: [0.1, 0.98, 0], reach: [0.29, 0.34, 0.31], curls: 96, wide: 0.078, turns: 2.1 } as const;
const TAIL = { at: [-0.55, 0.84, 0], locks: 5, rises: 4.5 } as const;
const SWIRLS = [{ at: [-0.04, 0.24, 0.34], out: [-0.1, 0.25, 1], wide: 0.185, turns: 1.7 }, { at: [0.16, 0.6, 0.22], out: [0.35, 0.1, 1], wide: 0.15, turns: 1.6 }] as const;
const PAWS = [{ x: 0.37, side: 0.15, wide: 0.076 }, { x: 0.1, side: 0.27, wide: 0.1 }] as const;
const TOES = 3;
const FULL_TURN = 2 * Math.PI;
const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));

function partsAt([x, y, z]: Vec3): GuardianParts {
  const side = Math.abs(z);
  let body = ellipsoid(x + 0.16, y - 0.34, z, [0.36, 0.34, 0.27]);
  body = blended(body, limb(x, y, z, [-0.1, 0.4, 0], [0.16, 0.78, 0], 0.23), 0.16);
  body = blended(body, limb(x, y, side, [0.2, 0.62, 0.14], [0.27, 0.06, 0.15], 0.085), 0.08);
  body = blended(body, limb(x, y, side, [0.27, 0.05, 0.15], [0.37, 0.05, 0.15], 0.075), 0.05);
  body = blended(body, limb(x, y, side, [-0.14, 0.26, 0.24], [0.1, 0.07, 0.27], 0.11), 0.08);
  const tail = blended(limb(x, y, z, [-0.44, 0.3, 0], [-0.54, 0.72, 0], 0.09), ellipsoid(x + 0.55, y - 0.84, z, [0.13, 0.19, 0.11]), 0.08);
  const mane = ellipsoid(x - MANE.at[0], y - MANE.at[1], z, MANE.reach);
  let head = blended(ellipsoid(x - 0.27, y - 1.06, z, [0.22, 0.2, 0.2]), ellipsoid(x - 0.46, y - 1, z, [0.13, 0.1, 0.14]), 0.07);
  head = blended(head, ellipsoid(x - 0.44, y - 0.88, z, [0.12, 0.045, 0.12]), 0.02);
  head = blended(head, ellipsoid(x - 0.57, y - 1.05, z, [0.045, 0.04, 0.06]), 0.03);
  head = blended(head, ellipsoid(x - 0.41, y - 1.17, side - 0.1, [0.08, 0.045, 0.07]), 0.03);
  head = blended(head, ellipsoid(x - 0.16, y - 1.28, side - 0.17, [0.08, 0.11, 0.05]), 0.04);
  return { body, tail, mane, head };
}

const wholeOf = ({ body, tail, mane, head }: GuardianParts): number => blended(blended(blended(body, tail, 0.06), mane, 0.07), head, 0.04);

const shareOf = (part: number, others: number): number => smoothstep(-0.01, 0.035, others - part);
const onMane = ({ body, tail, mane, head }: GuardianParts): number => shareOf(mane, Math.min(body, tail, head));
const onTail = ({ body, tail }: GuardianParts): number => shareOf(tail, body);
const onBody = ({ body, tail, mane, head }: GuardianParts): number => shareOf(body, Math.min(tail, mane, head));
const onHead = ({ mane, head }: GuardianParts): number => shareOf(head, mane);

const mirrored = ([x, y, z]: Vec3): Vec3 => [x, y, Math.abs(z)];
const swell = (spot: Vec3, at: Vec3, [a, b, c]: Vec3): number => {
  const far = ((spot[0] - at[0]) / a) ** 2 + ((spot[1] - at[1]) / b) ** 2 + ((spot[2] - at[2]) / c) ** 2;
  return far < 1 ? (1 - far) ** 2 * (1 + 2 * far) : 0;
};

interface Curled {
  readonly far: number;
  readonly angle: number;
}

interface Disc {
  readonly out: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
}

function discFacing(way: Vec3): Disc {
  const out = normalize(way);
  const right = normalize(cross(out, Math.abs(out[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]));
  return { out, right, up: cross(right, out) };
}

const curlOf = ({ right, up }: Disc, off: Vec3, wide: number): Curled => {
  const [across, over] = [dot(off, right), dot(off, up)];
  return { far: Math.hypot(across, over) / wide, angle: Math.atan2(over, across) };
};

const CURLS: readonly Disc[] = Array.from({ length: MANE.curls }, (_, nth) => {
  const height = 1 - (2 * nth + 1) / MANE.curls;
  const round = Math.sqrt(1 - height * height);
  return discFacing([round * Math.cos(nth * GOLDEN_TURN), height, round * Math.sin(nth * GOLDEN_TURN)]);
});
const SWIRL_DISCS = SWIRLS.map(({ out }) => discFacing(out));

function nearestCurl(spot: Vec3): Curled {
  const way = normalize(sub(spot, MANE.at).map((each, axis) => each / MANE.reach[axis]!) as unknown as Vec3);
  const curl = CURLS.reduce((best, each) => (dot(each.out, way) > dot(best.out, way) ? each : best));
  return curlOf(curl, scale(sub(way, curl.out), (MANE.reach[0] + MANE.reach[1]) / 2), MANE.wide);
}

const dome = (far: number): number => Math.sqrt(Math.max(0, 1 - far * far));
const coiled = ({ far, angle }: Curled, turns: number): number => 0.5 + 0.5 * Math.cos(angle - FULL_TURN * turns * far);
const lockRidge = ([x, y, z]: Vec3, count: number, sways: number): number => 0.5 + 0.5 * Math.cos(Math.atan2(z, x - TAIL.at[0]) * count + sways * Math.sin((y - 0.5) * TAIL.rises));

const swirls = (spot: Vec3, heightOf: (curl: Curled, turns: number) => number): number => SWIRLS.reduce((sum, { at, wide, turns }, nth) => {
  const off = sub(mirrored(spot), at);
  const curl = curlOf(SWIRL_DISCS[nth]!, off, wide);
  return curl.far < 1 && Math.abs(dot(off, SWIRL_DISCS[nth]!.out)) < wide ? sum + heightOf(curl, turns) * smoothstep(1, 0.5, curl.far) : sum;
}, 0);

const toes = ([x, y, z]: Vec3): number => PAWS.reduce((sum, paw) => {
  const aside = (Math.abs(z) - paw.side) / paw.wide;
  const ahead = smoothstep(paw.x - 0.03, paw.x + 0.03, x) * smoothstep(0.17, 0.1, y);
  return Math.abs(aside) < 1 ? sum + ahead * Math.sqrt(Math.abs(Math.sin((aside * TOES * Math.PI) / 2))) : sum;
}, 0);

const MOUTH = { y: 0.925, from: 0.44, tooth: 0.036 } as const;
const teeth = ([x, y, z]: Vec3): number => {
  const along = Math.atan2(z, x - MOUTH.from + 0.06) * 0.15;
  return swell([y, 0, 0], [MOUTH.y, 0, 0], [0.024, 1, 1]) * smoothstep(MOUTH.from, MOUTH.from + 0.04, x) * Math.sqrt(Math.abs(Math.sin((along * Math.PI) / MOUTH.tooth)));
};

export const GUARDIAN: Carving<GuardianParts> = {
  partsAt,
  wholeOf,
  low: [-0.84, -0.1, -0.52],
  high: [0.8, 1.52, 0.52],
  layers: [
    { name: 'curl', like: 'the snails of hair a mane is cut into', made: 'proud', stands: 0.042, cut: (spot, parts) => (onMane(parts) > 0 ? onMane(parts) * dome(nearestCurl(spot).far) : 0) },
    { name: 'plume', like: 'locks that run up the tail like fire', made: 'proud', stands: 0.034, cut: (spot, parts) => onTail(parts) * lockRidge(spot, TAIL.locks, 1.6) },
    { name: 'swirl', like: 'the curled fur on shoulder and haunch', made: 'proud', stands: 0.026, cut: (spot, parts) => onBody(parts) * swirls(spot, () => 1) },
    { name: 'brow', like: 'a heavy brow that scowls', made: 'proud', stands: 0.04, cut: (spot, parts) => onHead(parts) * (swell(mirrored(spot), [0.45, 1.24, 0.1], [0.09, 0.06, 0.11]) + 0.7 * swell(mirrored(spot), [0.54, 1.02, 0.085], [0.07, 0.05, 0.06])) },
    { name: 'coil', like: 'the groove that winds into each curl', made: 'fine', stands: 0.014, cut: (spot, parts) => {
      const share = onMane(parts);
      if (share <= 0) return 0;
      const curl = nearestCurl(spot);
      return share * smoothstep(1, 0.8, curl.far) * coiled(curl, MANE.turns);
    } },
    { name: 'ring', like: 'the groove that winds the fur of shoulder and haunch', made: 'fine', stands: -0.014, cut: (spot, parts) => onBody(parts) * swirls(spot, (curl, turns) => 1 - coiled(curl, turns)) },
    { name: 'strand', like: 'single strands within a lock', made: 'fine', stands: 0.008, cut: (spot, parts) => onTail(parts) * lockRidge(spot, TAIL.locks * 3, 4.8) },
    { name: 'eye', like: 'a round eye under its lid', made: 'fine', stands: 0.014, cut: (spot, parts) => onHead(parts) * (2 * swell(mirrored(spot), [0.47, 1.13, 0.1], [0.07, 0.042, 0.052]) - 0.9 * swell(mirrored(spot), [0.47, 1.13, 0.1], [0.09, 0.019, 0.019])) },
    { name: 'tooth', like: 'teeth in an open mouth', made: 'fine', stands: 0.014, cut: teeth },
    { name: 'nostril', like: 'two holes drilled into the nose', made: 'fine', stands: -0.014, cut: (spot) => swell(mirrored(spot), [0.61, 1.045, 0.03], [0.03, 0.018, 0.018]) },
    { name: 'toe', like: 'three toes on every paw', made: 'fine', stands: 0.014, cut: toes },
    { name: 'spine', like: 'the knuckles of a back', made: 'fine', stands: 0.012, cut: (spot, parts) => onBody(parts) * smoothstep(0.06, 0.02, Math.abs(spot[2])) * smoothstep(0.1, -0.02, spot[0]) * (0.5 + 0.5 * Math.cos((spot[1] * FULL_TURN) / 0.075)) },
    { name: 'weather', like: 'what three hundred winters took off', made: 'fine', stands: 0.005, cut: ([x, y, z]) => 0.5 + gradientNoise3(x * 13, y * 13, z * 13, 733) },
  ],
};
