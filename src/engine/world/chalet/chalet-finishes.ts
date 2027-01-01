/** @central What the chalet and everything in it is made of. A finish names the baked face it wears (`face`, see gpu/shaders/chalet-bake.wgsl.ts, or a face of the stone bridges), how many metres that face covers, the two paints its own tone runs between, how rough it is and how much it mirrors head on. `look` names the few that are more than a surface: a rug with a pattern, a painting, a mirror, or something that shines by itself. */
export type Paint = readonly [number, number, number];
export type FinishLook = 'plain' | 'metal' | 'soft' | 'kilim' | 'picture' | 'mirror' | 'shine' | 'leaf' | 'petal';
export type FinishFace = 'boards' | 'timber' | 'weave' | 'pile' | 'hammered' | 'brushed' | 'rubble' | 'paving';

export interface Finish {
  readonly face: FinishFace;
  readonly metres: number;
  readonly paints: readonly [dark: Paint, light: Paint];
  readonly rough: number;
  readonly headOn: number;
  readonly look: FinishLook;
  readonly motif?: number;
}

const wood = (dark: Paint, light: Paint, rough: number, face: FinishFace = 'timber', metres = 1.3): Finish => ({ face, metres, paints: [dark, light], rough, headOn: 0.04, look: 'plain' });
const boards = (dark: Paint, light: Paint, rough: number): Finish => wood(dark, light, rough, 'boards', 2.6);
const cloth = (dark: Paint, light: Paint, metres = 0.22): Finish => ({ face: 'weave', metres, paints: [dark, light], rough: 0.88, headOn: 0.03, look: 'plain' });
const soft = (dark: Paint, light: Paint, metres = 0.4): Finish => ({ face: 'pile', metres, paints: [dark, light], rough: 0.95, headOn: 0.03, look: 'soft' });
const metal = (paint: Paint, rough: number, face: FinishFace = 'brushed', metres = 0.7): Finish => ({ face, metres, paints: [[paint[0] * 0.72, paint[1] * 0.72, paint[2] * 0.72], paint], rough, headOn: 0.6, look: 'metal' });
const glazed = (dark: Paint, light: Paint, rough = 0.2): Finish => ({ face: 'brushed', metres: 1.1, paints: [dark, light], rough, headOn: 0.045, look: 'plain' });
const shine = (paint: Paint): Finish => ({ face: 'weave', metres: 0.3, paints: [paint, paint], rough: 0.9, headOn: 0.03, look: 'shine' });
const stone = (dark: Paint, light: Paint, face: FinishFace, metres: number, rough: number): Finish => ({ face, metres, paints: [dark, light], rough, headOn: 0.04, look: 'plain' });

export const CHALET_FINISHES = {
  oldPlank: boards([0.105, 0.07, 0.046], [0.34, 0.255, 0.18], 0.74),
  ceilingBoard: boards([0.13, 0.083, 0.05], [0.38, 0.27, 0.175], 0.72),
  floorBoard: boards([0.13, 0.07, 0.034], [0.34, 0.205, 0.108], 0.4),
  deckBoard: boards([0.15, 0.108, 0.072], [0.36, 0.275, 0.195], 0.7),
  cladding: boards([0.1, 0.055, 0.028], [0.3, 0.18, 0.095], 0.72),
  beam: wood([0.1, 0.064, 0.038], [0.31, 0.215, 0.135], 0.68),
  warmTimber: wood([0.15, 0.066, 0.026], [0.43, 0.225, 0.1], 0.58),
  darkTimber: wood([0.026, 0.02, 0.016], [0.075, 0.056, 0.042], 0.5),
  furniture: wood([0.12, 0.062, 0.03], [0.32, 0.19, 0.1], 0.42),
  paleWood: wood([0.3, 0.205, 0.12], [0.58, 0.45, 0.3], 0.55),
  bark: wood([0.055, 0.036, 0.024], [0.19, 0.135, 0.09], 0.92, 'timber', 0.6),
  logEnd: wood([0.34, 0.21, 0.11], [0.62, 0.45, 0.27], 0.85, 'timber', 0.5),
  stone: stone([0.115, 0.108, 0.1], [0.4, 0.365, 0.31], 'rubble', 2.4, 0.86),
  flags: stone([0.1, 0.1, 0.102], [0.27, 0.262, 0.245], 'paving', 2.4, 0.6),
  soot: stone([0.012, 0.011, 0.01], [0.055, 0.048, 0.042], 'rubble', 1.6, 0.95),
  roofMetal: metal([0.052, 0.054, 0.06], 0.42),
  iron: metal([0.05, 0.046, 0.043], 0.5, 'hammered', 0.3),
  hammered: metal([0.11, 0.082, 0.058], 0.32, 'hammered', 0.24),
  brass: metal([0.78, 0.53, 0.2], 0.28),
  gold: metal([0.92, 0.64, 0.24], 0.34, 'hammered', 0.5),
  copper: metal([0.82, 0.38, 0.2], 0.25, 'hammered', 0.36),
  steel: metal([0.5, 0.5, 0.5], 0.3),
  linen: cloth([0.36, 0.325, 0.265], [0.62, 0.57, 0.485]),
  curtain: cloth([0.42, 0.385, 0.32], [0.68, 0.63, 0.54], 0.3),
  whiteLinen: cloth([0.5, 0.485, 0.45], [0.72, 0.7, 0.66]),
  wool: cloth([0.27, 0.23, 0.18], [0.55, 0.49, 0.4], 0.5),
  quilt: cloth([0.24, 0.045, 0.035], [0.52, 0.13, 0.09], 0.4),
  redWeave: { ...cloth([0.3, 0.04, 0.03], [0.66, 0.54, 0.42], 0.44), look: 'kilim', motif: 0.34 },
  velvet: soft([0.27, 0.085, 0.085], [0.52, 0.215, 0.2], 0.3),
  fur: soft([0.3, 0.24, 0.17], [0.72, 0.65, 0.54], 0.34),
  carpet: soft([0.36, 0.32, 0.255], [0.56, 0.51, 0.42], 0.5),
  leather: { ...glazed([0.13, 0.055, 0.026], [0.3, 0.145, 0.07], 0.46), face: 'pile', metres: 0.7 },
  kilim: { ...cloth([0.32, 0.035, 0.028], [0.74, 0.66, 0.53], 0.26), look: 'kilim', motif: 1 },
  pottery: glazed([0.6, 0.57, 0.5], [0.82, 0.8, 0.74]),
  enamel: glazed([0.04, 0.09, 0.075], [0.065, 0.14, 0.115], 0.16),
  counter: glazed([0.3, 0.29, 0.27], [0.58, 0.56, 0.52], 0.24),
  wax: glazed([0.72, 0.66, 0.54], [0.86, 0.81, 0.69], 0.5),
  paper: cloth([0.6, 0.55, 0.44], [0.8, 0.75, 0.64], 0.5),
  bookRed: cloth([0.2, 0.025, 0.02], [0.33, 0.05, 0.04]),
  bookBlue: cloth([0.025, 0.05, 0.1], [0.06, 0.105, 0.18]),
  bookGreen: cloth([0.03, 0.07, 0.04], [0.075, 0.14, 0.085]),
  bookTan: cloth([0.24, 0.15, 0.075], [0.42, 0.29, 0.16]),
  wicker: { ...cloth([0.16, 0.095, 0.045], [0.45, 0.3, 0.16], 0.5), rough: 0.7 },
  leaf: { ...soft([0.03, 0.085, 0.025], [0.12, 0.24, 0.07], 0.3), look: 'leaf' },
  petal: { ...soft([0.72, 0.7, 0.62], [0.92, 0.9, 0.84], 0.3), look: 'petal' },
  redPetal: { ...soft([0.42, 0.02, 0.03], [0.72, 0.06, 0.07], 0.3), look: 'petal' },
  mirror: { ...metal([0.9, 0.9, 0.88], 0.03), look: 'mirror' },
  picture: { ...cloth([0.5, 0.5, 0.5], [0.8, 0.8, 0.8], 0.5), look: 'picture' },
  shade: shine([1, 0.72, 0.42]),
  lantern: shine([1, 0.6, 0.26]),
  embers: shine([1, 0.22, 0.04]),
} as const satisfies Readonly<Record<string, Finish>>;

export type FinishName = keyof typeof CHALET_FINISHES;
export const FINISH_NAMES = Object.keys(CHALET_FINISHES) as readonly FinishName[];
