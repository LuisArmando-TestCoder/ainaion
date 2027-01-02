/** @central Level 1: the corners where people sit together or lie down. Each has its back to a wall, is as wide and as deep as the others, and is of the one type, so a room that has a place for a corner takes any of them. All its seats open to the side away from the wall or along its own ground, so it can be used whatever stands next to it. */
import type { Slot } from '../../../../mappings/levels/index.ts';
import { type HotelMapping, put } from '../../level-piece.ts';

export const ROOM_CORNER = { deep: 2.4, wide: 2.2, tall: 2.9, lampAt: 2.05 } as const;

const BACK = -ROOM_CORNER.deep / 2;
const corner = (id: string, ...accepts: readonly Slot[]): HotelMapping => ({ id, types: ['corner'], footing: { out: [ROOM_CORNER.deep / 2, ROOM_CORNER.wide / 2] }, tall: ROOM_CORNER.tall, kilograms: 200, accepts });
const picture = (aside: number, up: number, half: number): Slot => put({ takes: 'picture', at: [BACK + 0.005, aside], deep: 0.005, half, up, tall: 0.8 });
const lamp = (ahead: number, aside: number): Slot => put({ takes: 'hanging lamp', at: [ahead, aside], deep: 0.15, half: 0.15, up: ROOM_CORNER.lampAt, tall: ROOM_CORNER.tall - ROOM_CORNER.lampAt });
const rug = (ahead: number): Slot => put({ takes: 'corner rug', at: [ahead, 0], deep: 0.75, half: 0.75, tall: 0.02 });
const lowTable = (ahead: number): Slot => put({ takes: 'low table', at: [ahead, 0], deep: 0.66, half: 0.46, turn: Math.PI / 2 });
const SEAT = { deep: 0.72 } as const;

export const CORNERS = [
  corner(
    'tea corner',
    put({ takes: 'couch', only: 'long couch', at: [BACK + SEAT.deep, 0], deep: SEAT.deep, half: 0.95, tall: 1.2 }),
    lowTable(0.73),
    lamp(0.73, 0),
    picture(0, 1.35, 0.7),
  ),
  corner(
    'kneeling ring',
    put({ takes: 'low table', at: [0, 0], deep: 0.66, half: 0.46 }),
    ...[-1, 1].map((side) => put({ takes: 'kneeling cushion', at: [0, side * 0.775], deep: 0.325, half: 0.62, turn: (-side * Math.PI) / 2, most: 2, apart: 0.15 })),
    lamp(0, 0),
    picture(0, 1.25, 0.7),
  ),
  corner(
    'reading corner',
    put({ takes: 'couch', only: 'armchair', at: [BACK + SEAT.deep, 0.46], deep: SEAT.deep, half: 0.52, tall: 1.2 }),
    put({ takes: 'low shelf', at: [BACK + 0.2, -0.55], deep: 0.2, half: 0.42, tall: 1.9 }),
    put({ takes: 'side table', at: [BACK + 0.85, -0.5], deep: 0.26, half: 0.26 }),
    rug(0.3),
    lamp(BACK + 0.85, -0.5),
    picture(0.46, 1.35, 0.5),
  ),
  corner(
    'sleeping corner',
    put({ takes: 'bed', at: [BACK + 1.07, 0.4], deep: 1.07, half: 0.6, tall: 2.6 }),
    put({ takes: 'side table', at: [BACK + 0.26, -0.5], deep: 0.26, half: 0.26 }),
    lamp(BACK + 0.26, -0.5),
  ),
] as const satisfies readonly HotelMapping[];
