/** @central How the being feels, as far as the music can tell. `Told` is what the world says this moment, and `Listening` adds what only the ear knows: `makesWay`, how much the song steps back for an old piece that is really sounding. `sway` lets the world's values reach the music slowly, each in its own time, so nothing changes at once. `stepMood` turns them into slower ones still: energy follows how fast he moves, tiredness gathers while he breathes hard and leaves slowly while he rests, and noon calms. `power` is how important the moment is; brass and deep bass sound only as far as it goes. `silence` is the share of the music that a place takes away, `hush` the share of every other sound but his steps, `duet` how much two giants who sing to each other silence all but the air and the footsteps, `piece` the old piece that plays in place of the song, if there is one, `pieceLevel` how much of it the place lets through, and `rise` how far the camera has climbed above the sounds of the world. */
export interface Hours {
  readonly dawn: number;
  readonly noon: number;
  readonly dusk: number;
  readonly midnight: number;
}

export interface Told<Name extends string, Piece extends string> {
  readonly song: Name;
  readonly pace: number;
  readonly tempo: number;
  readonly breathsPerMinute: number;
  readonly lungs: number;
  readonly enclosed: number;
  readonly whales: number;
  readonly giants: number;
  readonly dread: number;
  readonly power: number;
  readonly gaze: number;
  readonly wind: number;
  readonly hours: Hours;
  readonly rise: number;
  readonly hush: number;
  readonly silence: number;
  readonly duet: number;
  readonly piece: Piece | null;
  readonly pieceLevel: number;
}

export interface Listening<Name extends string, Piece extends string> extends Told<Name, Piece> {
  readonly makesWay: number;
}

export interface Mood {
  readonly energy: number;
  readonly tiredness: number;
  readonly calm: number;
}

export const MOOD = {
  calmBreaths: 16,
  hardestBreaths: 44,
  tiresSeconds: 22,
  recoversSeconds: 45,
  livensSeconds: 3,
} as const;

export const SWAYS = { tempo: 2.5, enclosed: 1.5, whales: 1.5, giants: 1.5, dread: 1, power: 0.8, gaze: 4, wind: 1.6, rise: 0.6, hush: 0.5, silence: 0.5, duet: 0.5, pieceLevel: 0.5, makesWay: 1.2 } as const;
export const HOURS_SWAY = 4;

export const RESTED_MOOD: Mood = { energy: 0, tiredness: 0, calm: 0 };
export const NOTHING_TOLD: Omit<Listening<never, never>, 'song'> = { pace: 0, tempo: 1, breathsPerMinute: MOOD.calmBreaths, lungs: 0, enclosed: 0, whales: 0, giants: 0, dread: 0, power: 0, gaze: 0, wind: 0, hours: { dawn: 0, noon: 1, dusk: 0, midnight: 0 }, rise: 0, hush: 0, silence: 0, duet: 0, piece: null, pieceLevel: 0, makesWay: 0 };

const unit = (value: number): number => Math.max(0, Math.min(1, value));
const nearing = (value: number, goal: number, seconds: number, over: number): number => goal + (value - goal) * Math.exp(-seconds / over);

export function sway<Heard extends Listening<string, string>>(before: Heard, heard: Heard, seconds: number): Heard {
  const swayed = Object.fromEntries((Object.keys(SWAYS) as (keyof typeof SWAYS)[]).map((key) => [key, nearing(before[key], heard[key], seconds, SWAYS[key])])) as Pick<Heard, keyof typeof SWAYS>;
  const hours = Object.fromEntries((Object.keys(heard.hours) as (keyof Hours)[]).map((hour) => [hour, nearing(before.hours[hour], heard.hours[hour], seconds, HOURS_SWAY)])) as unknown as Hours;
  return { ...heard, ...swayed, hours };
}

export const breathlessness = (breathsPerMinute: number): number => unit((breathsPerMinute - MOOD.calmBreaths) / (MOOD.hardestBreaths - MOOD.calmBreaths));

export function stepMood({ energy, tiredness }: Mood, { pace, breathsPerMinute, hours }: Pick<Listening<string, string>, 'pace' | 'breathsPerMinute' | 'hours'>, seconds: number): Mood {
  const hard = breathlessness(breathsPerMinute);
  return { energy: nearing(energy, unit(pace), seconds, MOOD.livensSeconds), tiredness: nearing(tiredness, hard, seconds, hard > tiredness ? MOOD.tiresSeconds : MOOD.recoversSeconds), calm: hours.noon };
}
