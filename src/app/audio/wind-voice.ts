import { PLANET } from '../../engine/world/terrain-params.ts';
import { add, cross, distanceBetween, normalize, scale, type Vec3 } from '../../engine/math/vec3.ts';
import type { GroundKind } from '../../engine/world/ground-kind.ts';
import { WIND } from '../../engine/world/wind-params.ts';
import { WIND_OVER } from './voices.ts';

export const SPEED_OF_SOUND = 343;

export const WIND_VOICE = {
  ringSources: 6,
  ringMetres: 14,
  earHeight: 1.5,
  hissGrowth: 1.5,
  loudestHiss: 0.32,
  hissRise: 0.035,
  rumbleLevel: 0.028,
  rumbleGrowth: 2,
  loudestRumble: 0.4,
  rumbleHertz: 70,
  rumbleHertzPerSpeed: 11,
  strouhal: 0.2,
  stemMetres: 0.004,
  whistleFrom: 7,
  whistleFullAt: 17,
  loudestWhistle: 0.1,
  whistleSharpness: 28,
  followSeconds: 0.12,
} as const;

export interface WindVoice {
  readonly hissLevel: number;
  readonly hissHertz: number;
  readonly hissSharpness: number;
  readonly rumbleLevel: number;
  readonly rumbleHertz: number;
  readonly whistleLevel: number;
  readonly whistleHertz: number;
}

const WORLD_SPAN_MARGIN = 1.2;
export const LONGEST_TRAVEL_SECONDS = Math.ceil((2 * PLANET.radius * WORLD_SPAN_MARGIN) / SPEED_OF_SOUND);

export function travelSeconds(source: Vec3, listener: Vec3): number {
  return distanceBetween(source, listener) / SPEED_OF_SOUND;
}

export function aeolianHertz(speed: number): number {
  return (WIND_VOICE.strouhal * speed) / WIND_VOICE.stemMetres;
}

export function windVoice(speed: number, ground: GroundKind): WindVoice {
  const over = WIND_OVER[ground];
  const strength = speed / WIND.breeze;
  const whistling = Math.min(1, Math.max(0, (speed - WIND_VOICE.whistleFrom) / (WIND_VOICE.whistleFullAt - WIND_VOICE.whistleFrom)));
  return {
    hissLevel: Math.min(WIND_VOICE.loudestHiss, over.level * strength ** WIND_VOICE.hissGrowth),
    hissHertz: over.hertz * (1 + WIND_VOICE.hissRise * Math.max(0, speed - WIND.breeze)),
    hissSharpness: over.sharpness,
    rumbleLevel: Math.min(WIND_VOICE.loudestRumble, WIND_VOICE.rumbleLevel * strength ** WIND_VOICE.rumbleGrowth),
    rumbleHertz: WIND_VOICE.rumbleHertz + WIND_VOICE.rumbleHertzPerSpeed * speed,
    whistleLevel: WIND_VOICE.loudestWhistle * whistling * whistling,
    whistleHertz: Math.max(40, aeolianHertz(speed)),
  };
}

export function windRing(centre: Vec3, forward: Vec3): Vec3[] {
  const up = normalize(centre);
  const ahead = normalize(cross(cross(up, forward), up));
  const aside = cross(up, ahead);
  return Array.from({ length: WIND_VOICE.ringSources }, (_, index) => {
    const angle = (2 * Math.PI * (index + 0.5)) / WIND_VOICE.ringSources;
    const outward = add(scale(ahead, Math.cos(angle)), scale(aside, Math.sin(angle)));
    return add(centre, scale(outward, WIND_VOICE.ringMetres));
  });
}
