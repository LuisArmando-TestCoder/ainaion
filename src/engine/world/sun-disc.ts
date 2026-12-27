/** @central The disc of the sun, and how it goes out behind a cloud or a whale. The disc is hundreds of times brighter than any cloud, and a drawn cloud always lets a little light through, so a thick cloud has to put the disc out by itself: below `cloudsHideBelow` nothing of it is left, above `cloudsLeaveAbove` a thin veil only dims it as it dims the sky. `sunShown` is the share that is left, once for the CPU and once for the graphics card. */
import { smoothstep } from '../math/smoothstep.ts';

export const SUN_DISC = {
  brightness: 60,
  hidesBehindWhales: 5,
  cloudsHideBelow: 0.15,
  cloudsLeaveAbove: 0.5,
} as const;

export const sunShown = (pastWhales: number, pastClouds: number): number => Math.max(pastWhales, 0) ** SUN_DISC.hidesBehindWhales * smoothstep(SUN_DISC.cloudsHideBelow, SUN_DISC.cloudsLeaveAbove, pastClouds);

export const SUN_DISC_WGSL = `
fn sunShown(pastWhales: f32, pastClouds: f32) -> f32 {
  return pow(max(pastWhales, 0.0), ${SUN_DISC.hidesBehindWhales.toFixed(1)}) * smoothstep(${SUN_DISC.cloudsHideBelow.toFixed(2)}, ${SUN_DISC.cloudsLeaveAbove.toFixed(2)}, pastClouds);
}

fn sunDisc(direction: vec3f, sun: vec3f, shown: f32) -> f32 {
  return smoothstep(0.99955, 0.9998, dot(direction, sun)) * ${SUN_DISC.brightness.toFixed(1)} * frame.sun.w * shown;
}
`;
