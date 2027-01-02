/** @central How loud each voice of the music is, moment by moment. Big animals get room: a whale takes the middle to itself, a giant takes the depths. A tired being dulls the high voices. Near the Wendigo the music does not grow louder; it sinks and darkens. The hour colours everything: the choir is full at dawn, silent at noon and lower at dusk, and midnight darkens every voice. Wind lifts the music a little, and whales before the rising sun open up the echo. `worldFor` is the share of the world's own sounds that remain: they fall away as the camera climbs, sink a little while he looks at the sun, and in the gallery only his steps are left. While two giants sing to each other, the music and the world make way, and the wind and every footstep, which are `air`, stay. */
import type { Hours, Mood, Swells, Voice } from '../../../engine/music/index.ts';
import type { Listening } from '../../../game/told.ts';

export const MIX = {
  level: 0.42,
  whaleTakes: { middle: 1, brass: 0.3, high: 0.25, pads: 0.7, singer: 0.85 },
  giantTakes: { middle: 0.2, bass: 0.3 },
  dreadTakes: { high: 0.4, brass: 0.45, middle: 0.2, choir: 0.6, pads: 0.25, singer: 0.45 },
  tiredTakes: 0.25,
  heaves: 0.4,
  noonTakes: 0.12,
  duskTakes: 0.18,
  gazeTakes: 0.45,
  windAdds: 0.35,
  powerAdds: 0.25,
  clearHertz: 9000,
  dullHertz: 1700,
  dreadHertz: 900,
  openHertz: 16000,
  midnightHertz: 2600,
  enclosedEcho: 0.55,
  powerEcho: 0.35,
  choirAt: { dawn: 1, noon: 0, dusk: 0.45, midnight: 0.2 } satisfies Hours,
} as const;

export type Levels = Readonly<Record<Voice, number>>;

export interface Mixed {
  readonly levels: Levels;
  readonly highHertz: number;
  readonly wholeHertz: number;
  readonly echo: number;
  readonly level: number;
}

export interface WorldLevels {
  readonly world: number;
  readonly air: number;
  readonly steps: number;
}

export function swellsFor({ hours, power }: Pick<Listening, 'hours' | 'power'>): Swells {
  const { choirAt } = MIX;
  return { power, choir: hours.dawn * choirAt.dawn + hours.noon * choirAt.noon + hours.dusk * choirAt.dusk + hours.midnight * choirAt.midnight, isSlow: hours.dusk > 0.5 };
}

export function worldFor({ rise, hush, gaze, duet }: Pick<Listening, 'rise' | 'hush' | 'gaze' | 'duet'>): WorldLevels {
  const steps = 1 - rise;
  const air = steps * (1 - hush) * (1 - MIX.gazeTakes * gaze);
  return { world: air * (1 - duet), air, steps };
}

export function mixFor({ whales, giants, dread, enclosed, lungs, hours, silence, duet, makesWay, wind, power }: Listening, { tiredness }: Mood): Mixed {
  const { whaleTakes, giantTakes, dreadTakes, tiredTakes, heaves, noonTakes, duskTakes, windAdds, powerAdds, clearHertz, dullHertz, dreadHertz, openHertz, midnightHertz, enclosedEcho, powerEcho, level } = MIX;
  const dulled = clearHertz * (dullHertz / clearHertz) ** tiredness;
  const high = (1 - whaleTakes.high * whales) * (1 - dreadTakes.high * dread) * (1 - tiredTakes * tiredness);
  const pads = (1 - whaleTakes.pads * whales) * (1 - dreadTakes.pads * dread);
  return {
    levels: {
      singer: (1 - whaleTakes.singer * whales) * (1 - dreadTakes.singer * dread) * (1 - tiredTakes * tiredness),
      drone: pads,
      shadow: pads,
      endless: pads,
      high,
      arpeggio: 1,
      choir: 1 - dreadTakes.choir * dread,
      middle: (1 - whaleTakes.middle * whales) * (1 - giantTakes.middle * giants) * (1 - dreadTakes.middle * dread) * (1 - heaves * tiredness * (1 - lungs)),
      brass: (1 - whaleTakes.brass * whales) * (1 - dreadTakes.brass * dread),
      kick: 1,
      snare: 1,
      hat: 1,
      bass: 1 - giantTakes.bass * giants,
    },
    highHertz: dulled * (dreadHertz / clearHertz) ** (dread * 0.8),
    wholeHertz: openHertz * (midnightHertz / openHertz) ** hours.midnight,
    echo: 1 + enclosedEcho * enclosed + powerEcho * power,
    level: level * (1 - Math.max(silence, duet, makesWay)) * (1 + windAdds * wind) * (1 + powerAdds * power) * (1 - noonTakes * hours.noon) * (1 - duskTakes * hours.dusk),
  };
}
