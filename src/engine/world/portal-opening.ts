/** @central How far open a portal is at each moment. The arch keeps its proportions and grows from one point at the height of the being's waist, so every smaller hole lies inside every larger one. The outline's room around the hole grows with it. Crossings, the picture and the checks all read the hole from holeOf, and nothing else turns openness into metres. */
import { smoothstep } from '../math/smoothstep.ts';
import { type DoorOpening, PORTAL, type Portal, type PortalOutline, type PortalSize } from './portal.ts';

export const PORTAL_OPENING = { lightReach: 0.27, inkReach: 0.62, reachesFullBy: 0.4 } as const;

export interface Hole extends PortalSize {
  readonly share: number;
  readonly middle: number;
}

const REACHES: Readonly<Record<PortalOutline, number>> = { light: PORTAL_OPENING.lightReach, ink: PORTAL_OPENING.inkReach };

export const openShare = ({ openness = 1 }: DoorOpening): number => smoothstep(0, 1, openness);

export function holeOf(portal: DoorOpening): Hole {
  const share = openShare(portal);
  const beginsAt = PORTAL.sunk + PORTAL.walkerMiddle - portal.height / 2;
  return { share, middle: beginsAt - beginsAt * share, width: portal.width * share, height: portal.height * share };
}

export function outlineRoomOf(portal: Portal): number {
  const grandness = Math.sqrt(portal.height / PORTAL.height);
  return REACHES[portal.outline ?? 'light'] * grandness * smoothstep(0, PORTAL_OPENING.reachesFullBy, openShare(portal));
}
