import { add, cross, distanceBetween, normalize, scale, smoothstep, type Vec3 } from '../../engine/math/index.ts';
import { type GroundKind, PLANET, WIND } from '../../engine/world/index.ts';
import { WIND_OVER } from './voices.ts';

export const SPEED_OF_SOUND = 343;

export const WIND_VOICE = {
  ringSources: 6,
  ringMetres: 14,
  earHeight: 1.5,
  loudestHiss: 2.6,
  hissRise: 0.035,
  loudestRumble: 0.14,
  rumbleHertz: 70,
  rumbleHertzPerSpeed: 11,
  strouhal: 0.2,
  stemMetres: 0.004,
  whistleFrom: 7,
  whistleFullAt: 17,
  loudestWhistle: 0.045,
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
  return Math.min(LONGEST_TRAVEL_SECONDS, distanceBetween(source, listener) / SPEED_OF_SOUND);
}

export function aeolianHertz(speed: number): number {
  return (WIND_VOICE.strouhal * speed) / WIND_VOICE.stemMetres;
}

export function windVoice(speed: number, ground: GroundKind): WindVoice {
  const over = WIND_OVER[ground];
  const strength = smoothstep(0, WIND.gale, speed);
  return {
    hissLevel: over.level * WIND_VOICE.loudestHiss * strength,
    hissHertz: over.hertz * (1 + WIND_VOICE.hissRise * Math.max(0, speed - WIND.breeze)),
    hissSharpness: over.sharpness,
    rumbleLevel: WIND_VOICE.loudestRumble * strength,
    rumbleHertz: WIND_VOICE.rumbleHertz + WIND_VOICE.rumbleHertzPerSpeed * speed,
    whistleLevel: WIND_VOICE.loudestWhistle * smoothstep(WIND_VOICE.whistleFrom, WIND_VOICE.whistleFullAt, speed),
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
