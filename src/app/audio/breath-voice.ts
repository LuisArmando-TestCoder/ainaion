import { airflow, type BreathState, inhaling } from '../../engine/body/index.ts';

export interface Voice {
  readonly loudness: number;
  readonly brightness: number;
  readonly sharpness: number;
}

export const BREATH_VOICE = {
  quietest: 0.003,
  loudest: 0.045,
  inhaleHertz: 1500,
  exhaleHertz: 1050,
  effortHertz: 900,
  rumbleHertz: 160,
  mouthHertz: 1900,
  mouthDecibels: 3,
  softSharpness: 0.5,
  hardSharpness: 0.9,
  closeMetres: 6,
} as const;

export function breathVoice(breath: BreathState): Voice {
  const flow = Math.abs(airflow(breath));
  const base = inhaling(breath) ? BREATH_VOICE.inhaleHertz : BREATH_VOICE.exhaleHertz;
  return {
    loudness: flow * (BREATH_VOICE.quietest + (BREATH_VOICE.loudest - BREATH_VOICE.quietest) * breath.depth),
    brightness: base + BREATH_VOICE.effortHertz * breath.depth * flow,
    sharpness: BREATH_VOICE.softSharpness + (BREATH_VOICE.hardSharpness - BREATH_VOICE.softSharpness) * breath.depth,
  };
}
