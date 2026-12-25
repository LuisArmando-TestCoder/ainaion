/** @central The first lesson, on introductory mechanics: five questions about one stone, thrown harder each time from the same edge. The learner's answer is the throw, so the world itself shows whether it was right. A question holds its words, how an answer becomes a throw, and what is said about how the throw ended. Every number in it comes from `Facts`, measured where the learner stands. */
import type { StoneFlight } from '../../engine/physics/index.ts';

export const FIRST_LESSON = { upSpeed: 12, measured: 0.05, predicted: 0.03, hits: 1.5, round: 0.02, justEnough: 0.99, spare: 1.05 } as const;

export interface Facts {
  readonly handRadius: number;
  readonly gravity: number;
  readonly seaGravity: number;
  readonly drop: number;
  readonly away: number;
  readonly circleSpeed: number;
  readonly circleSeconds: number;
  readonly escapeSpeed: number;
}

export interface Throw {
  readonly speed: number;
  readonly isUpright: boolean;
}

export interface Landed {
  readonly flight: StoneFlight;
  readonly metresAlong: number;
}

export interface Verdict {
  readonly isRight: boolean;
  readonly says: string;
}

interface Asked {
  readonly id: string;
  readonly title: string;
  readonly asks: (facts: Facts) => string;
  readonly label: string;
  readonly unit: string;
  readonly idea: string;
  readonly formula: string;
}

export interface MeasuredQuestion extends Asked {
  readonly kind: 'measured';
  readonly shows: Throw;
  readonly judge: (answer: number, facts: Facts) => Verdict;
}

export interface ThrownQuestion extends Asked {
  readonly kind: 'thrown';
  readonly aimsAtLight: boolean;
  readonly throws: (answer: number, facts: Facts) => Throw;
  readonly judge: (answer: number, facts: Facts, landed: Landed) => Verdict;
}

export type Question = MeasuredQuestion | ThrownQuestion;

const L = FIRST_LESSON;
const right = (says: string): Verdict => ({ isRight: true, says });
const wrong = (says: string): Verdict => ({ isRight: false, says });
const isNear = (answer: number, truth: number, share: number): boolean => Math.abs(answer / truth - 1) <= share;
const level = (speed: number): Throw => ({ speed, isUpright: false });
const up: Throw = { speed: L.upSpeed, isUpright: true };

export const metresOf = (metres: number): string => (metres < 1000 ? `${metres < 100 ? metres.toFixed(1) : Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`);

export function lengthOfTime(seconds: number): string {
  if (seconds < 90) return `${seconds.toFixed(1)} seconds`;
  const minutes = seconds / 60;
  return minutes < 90 ? `${minutes.toFixed(minutes < 10 ? 1 : 0)} minutes` : `${(minutes / 60).toFixed(1)} hours`;
}

export const QUESTIONS: readonly Question[] = [
  {
    id: 'pull',
    kind: 'measured',
    title: 'How hard does this world pull?',
    asks: () => `Throw the stone. It leaves your hand straight up at ${L.upSpeed} m/s and comes back to it. Read the watch, then work out how strong gravity is here.`,
    label: 'Gravity',
    unit: 'm/s²',
    idea: `Gravity changes the speed of the stone by the same amount every second. It leaves at ${L.upSpeed} m/s upward and returns at ${L.upSpeed} m/s downward, so its speed changed by ${2 * L.upSpeed} m/s in the time on the watch.`,
    formula: 'g = 2v / t',
    shows: up,
    judge: (answer, { gravity, seaGravity }) => {
      if (isNear(answer, gravity, L.measured)) return right(`Yes, it is ${gravity.toFixed(2)} m/s². By the sea it is ${seaGravity.toFixed(1)}. Up here you stand farther from the middle of the world, so it pulls less.`);
      if (isNear(answer, gravity / 2, L.measured)) return wrong('That is half of it. The stone lost all its speed on the way up, and then gained it again on the way down.');
      return wrong(answer < gravity ? 'It pulls harder than that. How much did the speed change in all, from up to down?' : 'It pulls less than that. How much did the speed change in all, from up to down?');
    },
  },
  {
    id: 'light',
    kind: 'thrown',
    title: 'Hit the light',
    asks: ({ drop, away }) => `Now throw it level, straight ahead. Your hand is ${drop.toFixed(1)} m above the ground below, and the blue light stands ${away.toFixed(1)} m away. How fast must the stone leave your hand?`,
    label: 'Speed',
    unit: 'm/s',
    idea: 'Falling and flying ahead do not disturb each other. First find how long a stone takes to fall from your hand to the ground. Then find the speed that covers the distance in that time.',
    formula: 't = √(2h / g),  v = d / t',
    aimsAtLight: true,
    throws: level,
    judge: (_, { away }, { flight, metresAlong }) => {
      if (flight.end !== 'lands') return wrong('It flew over the light and never came down there. Keep that speed in mind for the next question.');
      const past = metresAlong - away;
      const missed = metresOf(Math.abs(past));
      if (Math.abs(past) <= L.hits) return right(`You hit it. The stone landed ${missed} ${past > 0 ? 'past' : 'before'} the middle of the light. The ground curves away a little under it, and the next question lives on that.`);
      return wrong(past > 0 ? `Too fast. It landed ${missed} past the light.` : `Too slow. It landed ${missed} before the light.`);
    },
  },
  {
    id: 'circle',
    kind: 'thrown',
    title: 'The stone that never lands',
    asks: ({ handRadius }) => `Throw it level again, but so fast that the ground curves away as quickly as the stone falls. The middle of the world is ${Math.round(handRadius)} m below your hand. How fast?`,
    label: 'Speed',
    unit: 'm/s',
    idea: 'To go around a circle of radius r at speed v, something must pull with v² / r toward the middle. Here the only pull is gravity, so the two must be equal.',
    formula: 'v² / r = g',
    aimsAtLight: false,
    throws: level,
    judge: (answer, { circleSpeed, handRadius }, { flight, metresAlong }) => {
      if (flight.end === 'lands') return wrong(`It fell to the ground after ${metresOf(metresAlong)}. The ground did not curve away fast enough. Throw harder.`);
      if (flight.end === 'leaves') return wrong('It left the world and is not coming back. That is the last question. Throw softer.');
      if (isNear(answer, circleSpeed, L.round)) return right('It went all the way around the world and came back to your hand. Isaac Newton imagined this same stone, thrown from the top of a mountain. It is how the Moon stays up.');
      return right(`It came back, so it never landed. You threw harder than a circle needs, and it drew an ellipse that rose ${metresOf(flight.farthest - handRadius)} above your hand. The circle is at ${circleSpeed.toFixed(1)} m/s.`);
    },
  },
  {
    id: 'return',
    kind: 'thrown',
    title: 'When does it come back?',
    asks: ({ circleSpeed, handRadius }) => `This time the stone leaves at ${circleSpeed.toFixed(1)} m/s, the speed of the circle, ${Math.round(handRadius)} m from the middle of the world. How many seconds until it is back in your hand? Say it first, then watch.`,
    label: 'Time',
    unit: 's',
    idea: 'On a circle the speed never changes. Find how long the way around is, and divide it by the speed.',
    formula: 't = 2πr / v',
    aimsAtLight: false,
    throws: (_, { circleSpeed }) => level(circleSpeed),
    judge: (answer, { circleSeconds }) => {
      if (isNear(answer, circleSeconds, L.predicted)) return right(`It took ${circleSeconds.toFixed(1)} seconds, and you knew it before the stone did.`);
      return wrong(`It took ${circleSeconds.toFixed(1)} seconds. The way around is 2π times the radius. Can you get that time from it?`);
    },
  },
  {
    id: 'escape',
    kind: 'thrown',
    title: 'Throw it away for good',
    asks: ({ handRadius, gravity }) => `What is the lowest speed at which the stone never comes back at all? You know that gravity here is ${gravity.toFixed(2)} m/s², and that the middle of the world is ${Math.round(handRadius)} m away.`,
    label: 'Speed',
    unit: 'm/s',
    idea: 'The stone pays for height with its energy of motion. To climb out of the pull of the whole world, every kilogram has to pay g times r.',
    formula: '½v² = g r',
    aimsAtLight: false,
    throws: level,
    judge: (answer, { escapeSpeed, circleSpeed, handRadius }, { flight, metresAlong }) => {
      if (answer >= escapeSpeed * L.justEnough && answer <= escapeSpeed * L.spare) return right(`That is the speed of escape, ${escapeSpeed.toFixed(1)} m/s. It is √2 times the speed of the circle, on this world and on every other.`);
      if (flight.end === 'leaves') return wrong(`It is gone, but with speed to spare. Far away from here it will still move at ${Math.sqrt(answer ** 2 - escapeSpeed ** 2).toFixed(0)} m/s. Find the lowest speed that is enough.`);
      if (flight.end === 'lands') return wrong(`It fell to the ground after ${metresOf(metresAlong)}. Even the circle needs ${circleSpeed.toFixed(1)} m/s.`);
      return wrong(`It climbs ${metresOf(flight.farthest - handRadius)} above your hand, turns, and is back after ${lengthOfTime(flight.seconds)}. Throw harder.`);
    },
  },
];

export const LESSON_ENDS = 'That was the first lesson. Now solve the problems on motion, energy and gravitation in University Physics.';
