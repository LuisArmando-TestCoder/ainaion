/** @central The first lesson, on introductory mechanics: five questions about one stone, thrown harder each time from the same edge. The learner's answer is the throw, so the world itself shows whether it was right. The box of a throw already holds a first try, so its button always throws. A question holds its words, how an answer becomes a throw, and what is said about how the throw ended. Every number in it comes from `Facts`, measured where the learner stands. */
import type { StoneFlight } from '../../engine/physics/index.ts';

export const FIRST_LESSON = { upSpeed: 12, measured: 0.05, predicted: 0.03, hits: 1.5, firstSpeed: 12, firstSeconds: 12, round: 0.02, justEnough: 0.99, spare: 1.05 } as const;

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
  readonly firstTry: number;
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
  if (seconds < 90) return `${seconds.toFixed(1)} secundas`;
  const minutes = seconds / 60;
  return minutes < 90 ? `${minutes.toFixed(minutes < 10 ? 1 : 0)} minutas` : `${(minutes / 60).toFixed(1)} horas`;
}

export const QUESTIONS: readonly Question[] = [
  {
    id: 'pull',
    kind: 'measured',
    title: 'Con que fortia attrahe iste mundo?',
    asks: () => `Jecta le petra. Illo parte de tu mano verticalmente a ${L.upSpeed} m/s e retorna a illo. Lege le chronometro, e calcula quanto forte es le gravitate hic.`,
    label: 'Gravitate',
    unit: 'm/s²',
    idea: `Le gravitate cambia le velocitate del petra per le mesme quantitate cata secunda. Illo parte a ${L.upSpeed} m/s in alto e retorna a ${L.upSpeed} m/s a basso, dunque su velocitate ha cambiate per ${2 * L.upSpeed} m/s durante le tempore del chronometro.`,
    formula: 'g = 2v / t',
    shows: up,
    judge: (answer, { gravity, seaGravity }) => {
      if (isNear(answer, gravity, L.measured)) return right(`Si, illo es ${gravity.toFixed(2)} m/s². Al mar illo es ${seaGravity.toFixed(1)}. Hic in alto tu es plus lontan del centro del mundo, dunque illo attrahe minus.`);
      if (isNear(answer, gravity / 2, L.measured)) return wrong('Isto es le medietate. Le petra ha perdite tote su velocitate durante le ascension, e lo ha ganiate de novo durante le descension.');
      return wrong(answer < gravity ? 'Illo attrahe plus forte que isto. Quanto ha cambiate le velocitate in toto, del ascension al descension?' : 'Illo attrahe minus que isto. Quanto ha cambiate le velocitate in toto, del ascension al descension?');
    },
  },
  {
    id: 'light',
    kind: 'thrown',
    title: 'Tocca le lumine',
    asks: ({ drop, away }) => `Ora jecta lo horizontalmente, directe avante. Tu mano es ${drop.toFixed(1)} m super le solo in basso, e le lumine blau es a ${away.toFixed(1)} m de distantia. Con que velocitate debe le petra partir de tu mano?`,
    label: 'Velocitate',
    unit: 'm/s',
    idea: 'Cader e volar avante non se disturba mutualmente. Primo trova quante tempore un petra require pro cader de tu mano al solo. Postea trova le velocitate que coperi le distantia in iste tempore.',
    formula: 't = √(2h / g),  v = d / t',
    aimsAtLight: true,
    firstTry: L.firstSpeed,
    throws: level,
    judge: (_, { away }, { flight, metresAlong }) => {
      if (flight.end !== 'lands') return wrong('Illo ha volate super le lumine e nunquam ha descendite illac. Memora iste velocitate pro le sequente question.');
      const past = metresAlong - away;
      const missed = metresOf(Math.abs(past));
      if (Math.abs(past) <= L.hits) return right(`Tu lo ha toccate. Le petra ha cadite ${missed} ${past > 0 ? 'post' : 'ante'} le centro del lumine. Le solo se curva un pauco sub illo, e le sequente question vive de isto.`);
      return wrong(past > 0 ? `Troppo rapide. Illo ha cadite ${missed} post le lumine.` : `Troppo lente. Illo ha cadite ${missed} ante le lumine.`);
    },
  },
  {
    id: 'circle',
    kind: 'thrown',
    title: 'Le petra que nunquam cade a terra',
    asks: ({ handRadius }) => `Jecta lo horizontalmente de novo, ma si rapide que le solo se curva tanto rapidemente como le petra cade. Le centro del mundo es ${Math.round(handRadius)} m sub tu mano. Con que velocitate?`,
    label: 'Velocitate',
    unit: 'm/s',
    idea: 'Pro percurrer un circulo de radio r con velocitate v, alique debe attraher con v² / r verso le centro. Hic le sol attraction es le gravitate, dunque le duo debe esser equal.',
    formula: 'v² / r = g',
    aimsAtLight: false,
    firstTry: L.firstSpeed,
    throws: level,
    judge: (answer, { circleSpeed, handRadius }, { flight, metresAlong }) => {
      if (flight.end === 'lands') return wrong(`Illo ha cadite al solo post ${metresOf(metresAlong)}. Le solo non se ha curvate satis rapidemente. Jecta plus forte.`);
      if (flight.end === 'leaves') return wrong('Illo ha quitate le mundo e non retorna. Isto es le ultime question. Jecta minus forte.');
      if (isNear(answer, circleSpeed, L.round)) return right('Illo ha facite tote le torno del mundo e ha retornate a tu mano. Isaac Newton ha imaginate iste mesme petra, jectate del summitate de un montania. Assi le Luna resta in alto.');
      return right(`Illo ha retornate, dunque illo nunquam ha cadite. Tu ha jectate plus forte que un circulo require, e illo ha traciate un ellipse que ha ascendite ${metresOf(flight.farthest - handRadius)} super tu mano. Le circulo es a ${circleSpeed.toFixed(1)} m/s.`);
    },
  },
  {
    id: 'return',
    kind: 'thrown',
    title: 'Quando retorna illo?',
    asks: ({ circleSpeed, handRadius }) => `Iste vice le petra parte a ${circleSpeed.toFixed(1)} m/s, le velocitate del circulo, a ${Math.round(handRadius)} m del centro del mundo. Quante secundas passa usque illo es de novo in tu mano? Dice lo primo, postea observa.`,
    label: 'Tempore',
    unit: 's',
    idea: 'In un circulo le velocitate nunquam cambia. Trova quanto longe es le torno, e divide lo per le velocitate.',
    formula: 't = 2πr / v',
    aimsAtLight: false,
    firstTry: L.firstSeconds,
    throws: (_, { circleSpeed }) => level(circleSpeed),
    judge: (answer, { circleSeconds }) => {
      if (isNear(answer, circleSeconds, L.predicted)) return right(`Illo ha durate ${circleSeconds.toFixed(1)} secundas, e tu lo ha sapite ante le petra.`);
      return wrong(`Illo ha durate ${circleSeconds.toFixed(1)} secundas. Le torno es 2π vices le radio. Pote tu obtener iste tempore ab illo?`);
    },
  },
  {
    id: 'escape',
    kind: 'thrown',
    title: 'Jecta lo via pro sempre',
    asks: ({ handRadius, gravity }) => `Qual es le minime velocitate con le qual le petra nunquam retorna? Tu sape que le gravitate hic es ${gravity.toFixed(2)} m/s², e que le centro del mundo es a ${Math.round(handRadius)} m de distantia.`,
    label: 'Velocitate',
    unit: 'm/s',
    idea: 'Le petra paga le altitude con su energia de movimento. Pro escappar del attraction de tote le mundo, cata kilogramma debe pagar g vices r.',
    formula: '½v² = g r',
    aimsAtLight: false,
    firstTry: L.firstSpeed,
    throws: level,
    judge: (answer, { escapeSpeed, circleSpeed, handRadius }, { flight, metresAlong }) => {
      if (answer >= escapeSpeed * L.justEnough && answer <= escapeSpeed * L.spare) return right(`Isto es le velocitate de escappamento, ${escapeSpeed.toFixed(1)} m/s. Illo es √2 vices le velocitate del circulo, in iste mundo e in omne altere.`);
      if (flight.end === 'leaves') return wrong(`Illo ha partite, ma con velocitate superflue. Multo lontan de hic illo va ancora mover se a ${Math.sqrt(answer ** 2 - escapeSpeed ** 2).toFixed(0)} m/s. Trova le minime velocitate que suffice.`);
      if (flight.end === 'lands') return wrong(`Illo ha cadite al solo post ${metresOf(metresAlong)}. Mesmo le circulo require ${circleSpeed.toFixed(1)} m/s.`);
      return wrong(`Illo ascende ${metresOf(flight.farthest - handRadius)} super tu mano, se torna, e es de retorno post ${lengthOfTime(flight.seconds)}. Jecta plus forte.`);
    },
  },
];

export const NEEDS_NUMBER = wrong('Scribe primo un numero in le quadro, per exemplo 12.');

export const LESSON_ENDS = 'Isto esseva le prime lection. Ora resolve le problemas de movimento, energia e gravitation in University Physics.';
