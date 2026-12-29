/** @central What the rock hides of the far caves. Their halls lie deep under solid ground and meet the rest of the world only at the gate, at the top of the slope and over the lip of the doline, so an eye elsewhere never has to draw them, and an eye in them never has to draw the land above. Asked for a pair of eyes, hiddenFromFar tells of any ball whether the rock between is certain. */
import { CHIMNEY, DOLINE } from './far-cave.ts';
import { FAR_ZONE, farShareAt } from './far-zone.ts';
import { GORGE } from './gorge.ts';
import type { HidesBall } from './out-of-sight.ts';
import type { Spot } from './root-plan.ts';

export const FAR_SIGHT = { gateSeenFrom: { x: [-60, 60], z: 200, under: -165 }, slopeSeenFrom: 20, hallsSeenTo: 160, lidGives: { west: 24, east: 4 }, landFrom: -176, overLip: 260, lake: { x: -60 }, gateSees: -122, gallery: { x: -308, sees: -150 }, chimney: { aside: 14, sees: 90 }, chordSeesHall: 420, hallFromChord: { x: [-317, -90], z: [-440, -200] } } as const;

type Part = 'halls' | 'gallery' | 'slope' | 'outside';

const S = FAR_SIGHT;
const { west, halls } = FAR_ZONE;

const partOf = ([x, y, z]: Spot, radius: number): Part => {
  if (x - radius < west.x[1] && z + radius > S.slopeSeenFrom && y - radius < GORGE.rim - 30) return 'slope';
  if (y + radius > (x + radius < halls.lids.parts ? halls.lids.west + S.lidGives.west : halls.lids.east - S.lidGives.east) || z - radius > halls.gate[1]) return 'outside';
  return x + radius < S.gallery.x ? 'gallery' : 'halls';
};

const fromChimney = ([x, , z]: Spot): number => Math.hypot(x - CHIMNEY.at[0], z - CHIMNEY.at[1]);

const isByGate = ([x, y, z]: Spot): boolean => y < S.gateSeenFrom.under && x > S.gateSeenFrom.x[0] && x < S.gateSeenFrom.x[1] && z < S.gateSeenFrom.z;

export const seesFarHalls = (eye: Spot): boolean => (farShareAt(eye) > 0 && eye[1] < halls.lids.west) || isByGate(eye);

const HIDES_NOTHING: HidesBall = () => false;

export function hiddenFromChord(along: number): HidesBall {
  if (along > S.chordSeesHall) return () => true;
  const [[fromX, toX], [fromZ, toZ]] = [S.hallFromChord.x, S.hallFromChord.z];
  return ([x, y, z], radius) => y - radius > halls.lids.west || x + radius < fromX || x - radius > toX || z + radius < fromZ || z - radius > toZ;
}

export function hiddenFromFar(eye: Spot): HidesBall {
  const [x, y, z] = eye;
  if (farShareAt(eye) <= 0) {
    if (fromChimney(eye) < S.chimney.sees && y > halls.lids.west) return HIDES_NOTHING;
    const overDoline = Math.hypot(x - DOLINE.at[0], z - DOLINE.at[1]) < S.overLip && y > GORGE.rim - 60;
    const byGate = isByGate(eye);
    return (centre, radius) => {
      const part = partOf(centre, radius);
      return part !== 'outside' && !(part === 'slope' ? overDoline : byGate && centre[0] + radius > S.gateSees);
    };
  }
  if (x < west.x[1] && z > S.slopeSeenFrom) {
    const isInDoline = z > DOLINE.at[1] - DOLINE.radius - 30;
    return (centre, radius) => {
      const part = partOf(centre, radius);
      if (part === 'outside') return !isInDoline || centre[1] + radius < GORGE.rim - 30;
      return part === 'halls' || (part === 'gallery' && (z > S.hallsSeenTo || centre[2] + radius < S.gallery.sees));
    };
  }
  if (z > halls.gate[0]) return HIDES_NOTHING;
  const isUnderChimney = fromChimney(eye) < S.chimney.sees;
  return (centre, radius) => {
    const part = partOf(centre, radius);
    if (part === 'slope') return x > S.gallery.x || centre[1] - radius > -100;
    if (part === 'outside') return !(isUnderChimney && fromChimney(centre) - radius < S.chimney.aside) && centre[1] - radius > S.landFrom;
    return part === 'gallery' ? x > S.lake.x : x < S.gallery.x && z > S.gallery.sees && centre[0] - radius > S.gallery.x;
  };
}
