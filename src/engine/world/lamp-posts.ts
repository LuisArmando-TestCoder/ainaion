/** @central The lamp posts that stand where a plan sets them and not the lattice of a garden: along the stair and the courts of the temple, and down the drowned street. They are the same posts as in the gardens, drawn and felt as those are. */
import { madeOnce } from '../math/made-once.ts';
import { add, cross, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { DROWNED_STREET, streetPostsOn } from './drowned-street.ts';
import { LAMP_POST_OUTLINE } from './garden-furniture.ts';
import { tangentBasis } from './garden-sites.ts';
import { nearOf, type StandingSolid, type StandingSolids, topAmong } from './laid-list.ts';
import type { Planet } from './planet.ts';
import { STREET_LAMP } from './street-lamp.ts';
import { lampsOf, templeOn } from './temple.ts';

function lampPost(foot: Vec3, up: Vec3, turn: number): StandingSolid<'lamp post'> {
  const [east, north] = tangentBasis(up);
  const facing = add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn)));
  const aside = normalize(cross(up, facing));
  return { kind: 'lamp post', long: 1, foot, up, aside, ahead: cross(aside, up) };
}

function lampPostsIn(planet: Planet): StandingSolids {
  const temple = templeOn(planet);
  const onTemple = temple ? lampsOf(temple).map(({ foot, up }) => lampPost(foot, up, 0)) : [];
  const onStreet = streetPostsOn(planet).map(({ root, up }) => lampPost(root, up, DROWNED_STREET.heading));
  const near = nearOf([...onTemple, ...onStreet], () => STREET_LAMP.ladderBarHalf);
  return { near, topAt: topAmong(near, () => LAMP_POST_OUTLINE) };
}

export const lampPostsOn = madeOnce(lampPostsIn);
