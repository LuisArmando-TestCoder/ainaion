/** @central Level 1: the gathering room, where everybody of the house comes together round the fire. Two pictures of its floor (assets/rooms, `house-gathering-what` and `-holds`) say where its fire, its laid table and its corners go, and `GATHERING_KEY` what each colour takes. What hangs on its walls and lies before its fire is told here. Paint the pictures and run `node scripts/read-room-maps.mjs`. */
import { type ColourKey, fieldsOf, slotsOf } from '../../../../mappings/levels/index.ts';
import { type HotelMapping, put } from '../../level-piece.ts';
import { ROOM_PICTURES } from '../../room-pictures.ts';

export const GATHERING_ROOM = { metres: 0.1, deep: 5.1, wide: 7.2, tall: 3.4, arch: { aside: 0, half: 0.9, deep: 0.75 } } as const;

const { metres, deep, wide, tall, arch } = GATHERING_ROOM;

export const GATHERING_KEY: ColourKey = {
  '#e8e4da': null,
  '#d8432f': { takes: 'fire' },
  '#d9a441': { takes: 'laid table' },
  '#3f7fbf': { takes: 'corner' },
  '#7a4a21': { takes: 'tall shelf' },
  '#1f5f5a': { takes: 'sideboard' },
  '#3f9f4f': { takes: 'pot', most: 1 },
};

const painted = fieldsOf({ metres, what: ROOM_PICTURES['house-gathering-what'], holds: ROOM_PICTURES['house-gathering-holds'] }, GATHERING_KEY);
const picturesOn = (at: readonly [number, number], half: number, turn: number, up: number, most: number) => put({ takes: 'picture', at, deep: 0.005, half, turn, up, tall: 0.85, most, apart: 0.35 });

export const ROOMS = [
  {
    id: 'the gathering room',
    types: ['room'],
    footing: { out: [deep / 2, wide / 2] },
    tall,
    kilograms: Infinity,
    keeps: [{ at: [deep / 2 - arch.deep / 2, 0, arch.aside], tall: tall, turn: 0, deep: arch.deep / 2, half: arch.half }],
    accepts: [
      ...slotsOf(painted, deep / 2),
      put({ takes: 'hearth rug', at: [-0.25, arch.aside], deep: 0.86, half: 0.56, tall: 0.02 }),
      { ...picturesOn([0, wide / 2 - 0.005], 1.5, -Math.PI / 2, 1.4, 2), fills: { kinds: 'each another' } },
      picturesOn([deep / 2 - 0.005, 2.3], 0.7, Math.PI, 1.75, 1),
    ],
  },
] as const satisfies readonly HotelMapping[];
