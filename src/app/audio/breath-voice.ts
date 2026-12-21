import { airflow, inhaling, type BreathState } from '../../engine/body/breath.ts';

export interface Voice {
  readonly loudness: number;
  readonly brightness: number;
  readonly sharpness: number;
}

export const BREATH_VOICE = {
  quietest: 0.05,
  loudest: 0.5,
  inhaleHertz: 1900,
  exhaleHertz: 950,
  effortHertz: 700,
  softSharpness: 0.7,
  hardSharpness: 1.6,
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
