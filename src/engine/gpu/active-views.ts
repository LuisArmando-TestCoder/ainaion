/** @central Every picture that one frame is made of: the main one, what shows through a portal, the faces of a wormhole's two globes, and, for each of these, the world mirrored in the film of water. Work that is done once a frame for all of them, such as moving a body, asks this list and never the main camera alone. */
import type { ScreenRegion } from '../world/portal.ts';
import type { GlobeSide } from '../world/wormhole.ts';
import { mirroredView, mirrorShare } from './salt-mirror.ts';
import type { FrameView, PortalWindow } from './view.ts';

export interface ActiveView<Seen = FrameView> {
  readonly view: Seen;
  readonly region?: ScreenRegion;
}

const GLOBE_SIDES: readonly GlobeSide[] = ['far', 'near'];
const FACES = [0, 1, 2, 3, 4, 5] as const;

const inWindow = ({ beyond, region, mouth }: PortalWindow): readonly ActiveView[] => [
  { view: beyond, region },
  ...(mouth ? GLOBE_SIDES.flatMap((side) => FACES.map((face) => ({ view: mouth.face(side, face) }))) : []),
];

export function activeViews(view: FrameView, seed: number): readonly ActiveView[] {
  const direct: readonly ActiveView[] = [{ view }, ...(view.window ? inWindow(view.window) : [])];
  return [...direct, ...direct.filter((each) => mirrorShare(each.view, seed) > 0).map((each) => ({ view: mirroredView(each.view) }))];
}
