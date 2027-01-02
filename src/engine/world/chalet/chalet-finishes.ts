/** @central What the chalet and everything in it is made of. A finish names its matter (`made`), one of the shared lists of layers in mappings/textures, the two paints its own tone runs between, how rough it is and how much it mirrors head on, and `aged`, how old it looked before the house told it anything. `size` makes its threads or plates larger or finer than they usually are and `deep` says how strongly they stand out. `laid` is how it was put together: boards or stones so `wide` and so `long`, where nought is one single stick, and for wood how many metres from the `heart` of its tree it was sawn. `look` names the few that answer light in a way of their own: metal, velvet, a rug with a pattern, a painting, a mirror, a leaf, or something that shines by itself. */
import { HEWN_STICK, JOINED_STICK, type SawnForm, WORN_STICK } from '../../mappings/geometry/index.ts';

export type Paint = readonly [number, number, number];
export type FinishLook = 'plain' | 'metal' | 'soft' | 'kilim' | 'picture' | 'mirror' | 'shine' | 'leaf' | 'petal' | 'sparkling';
export const CHALET_MATTERS = ['grown', 'timber', 'bark', 'rubble', 'paving', 'soot', 'marble', 'metal', 'weave', 'pile', 'fleece', 'wicker', 'leather', 'pottery'] as const;
export type Matter = (typeof CHALET_MATTERS)[number];

export interface Laid {
  readonly heart: number;
  readonly wide: number;
  readonly long: number;
}

export interface Finish {
  readonly made: Matter;
  readonly size: number;
  readonly deep: number;
  readonly aged: number;
  readonly paints: readonly [dark: Paint, light: Paint];
  readonly rough: number;
  readonly headOn: number;
  readonly look: FinishLook;
  readonly motif?: number;
  readonly laid: Laid;
}

type Wish = Partial<Omit<Finish, 'paints' | 'laid'>> & { readonly laid?: Partial<Laid> };
const UNLAID: Laid = { heart: 0.13, wide: 0, long: 0 };
const finishOf = (made: Matter, dark: Paint, light: Paint, rough: number, { laid, ...wish }: Wish = {}): Finish => ({ made, size: 1, deep: 1, aged: 0.15, paints: [dark, light], rough, headOn: 0.04, look: 'plain', ...wish, laid: { ...UNLAID, ...laid } });

const wood = (dark: Paint, light: Paint, rough: number, aged = 0.1, laid: Partial<Laid> = {}): Finish => finishOf('timber', dark, light, rough, { aged, laid });
const boards = (dark: Paint, light: Paint, rough: number, aged = 0.2, laid: Partial<Laid> = {}): Finish => wood(dark, light, rough, aged, { heart: 0.17, wide: 0.185, long: 2.9, ...laid });
const cloth = (dark: Paint, light: Paint, size = 1, wish: Wish = {}): Finish => finishOf('weave', dark, light, 0.88, { size, headOn: 0.03, ...wish });
const soft = (made: Matter, dark: Paint, light: Paint, size = 1, wish: Wish = {}): Finish => finishOf(made, dark, light, 0.95, { size, headOn: 0.03, look: 'soft', ...wish });
const metal = (paint: Paint, rough: number, deep: number, aged = 0.2): Finish => finishOf('metal', [paint[0] * 0.78, paint[1] * 0.78, paint[2] * 0.78], paint, rough, { deep, aged, headOn: 0.6, look: 'metal' });
const fired = (dark: Paint, light: Paint, rough = 0.2, wish: Wish = {}): Finish => finishOf('pottery', dark, light, rough, { headOn: 0.045, ...wish });
const shine = (paint: Paint): Finish => cloth(paint, paint, 1, { look: 'shine' });
const grown = (look: 'leaf' | 'petal', dark: Paint, light: Paint): Finish => finishOf('grown', dark, light, 0.95, { headOn: 0.03, look });

export const CHALET_FINISHES = {
  oldPlank: boards([0.105, 0.07, 0.046], [0.34, 0.255, 0.18], 0.74, 0.6, { wide: 0.205 }),
  ceilingBoard: boards([0.13, 0.083, 0.05], [0.38, 0.27, 0.175], 0.72, 0.35),
  floorBoard: boards([0.13, 0.07, 0.034], [0.34, 0.205, 0.108], 0.4, 0.3),
  deckBoard: boards([0.15, 0.108, 0.072], [0.36, 0.275, 0.195], 0.7, 0.2, { wide: 0.148, long: 3.7 }),
  cladding: boards([0.1, 0.055, 0.028], [0.3, 0.18, 0.095], 0.72, 0.2, { wide: 0.215, long: 3.4 }),
  beam: wood([0.1, 0.064, 0.038], [0.31, 0.215, 0.135], 0.68, 0.5, { heart: 0.05 }),
  warmTimber: wood([0.15, 0.066, 0.026], [0.43, 0.225, 0.1], 0.58, 0.1, { heart: 0.07 }),
  darkTimber: wood([0.026, 0.02, 0.016], [0.075, 0.056, 0.042], 0.5),
  furniture: wood([0.12, 0.062, 0.03], [0.32, 0.19, 0.1], 0.42),
  paleWood: wood([0.3, 0.205, 0.12], [0.58, 0.45, 0.3], 0.55),
  bark: finishOf('bark', [0.055, 0.036, 0.024], [0.19, 0.135, 0.09], 0.92, { size: 0.45, aged: 0.8 }),
  logEnd: wood([0.34, 0.21, 0.11], [0.62, 0.45, 0.27], 0.85, 0.5, { heart: 0 }),
  stone: finishOf('rubble', [0.115, 0.108, 0.1], [0.4, 0.365, 0.31], 0.86, { deep: 0.024, aged: 0.3, laid: { wide: 0.2, long: 0.34 } }),
  flags: finishOf('paving', [0.1, 0.1, 0.102], [0.27, 0.262, 0.245], 0.6, { deep: 0.004, aged: 0.3, laid: { wide: 0.46, long: 0.58 } }),
  soot: finishOf('soot', [0.012, 0.011, 0.01], [0.055, 0.048, 0.042], 0.95, { deep: 0.02, aged: 0.5, laid: { wide: 0.14, long: 0.26 } }),
  roofMetal: { ...metal([0.052, 0.054, 0.06], 0.42, 0.35, 0.3), size: 3.5 },
  iron: metal([0.05, 0.046, 0.043], 0.5, 1, 0.4),
  hammered: metal([0.11, 0.082, 0.058], 0.32, 1),
  brass: metal([0.78, 0.53, 0.2], 0.28, 0.2),
  gold: metal([0.92, 0.64, 0.24], 0.34, 0.8, 0),
  copper: metal([0.82, 0.38, 0.2], 0.25, 1, 0.3),
  steel: metal([0.5, 0.5, 0.5], 0.3, 0.15, 0),
  linen: cloth([0.36, 0.325, 0.265], [0.62, 0.57, 0.485]),
  curtain: cloth([0.42, 0.385, 0.32], [0.68, 0.63, 0.54], 0.8),
  whiteLinen: cloth([0.5, 0.485, 0.45], [0.72, 0.7, 0.66], 0.7),
  wool: cloth([0.27, 0.23, 0.18], [0.55, 0.49, 0.4], 2),
  quilt: cloth([0.24, 0.045, 0.035], [0.52, 0.13, 0.09], 1.5),
  redWeave: cloth([0.3, 0.04, 0.03], [0.66, 0.54, 0.42], 1.6, { look: 'kilim', motif: 0.34 }),
  velvet: soft('pile', [0.27, 0.085, 0.085], [0.52, 0.215, 0.2], 0.25),
  fur: soft('fleece', [0.3, 0.24, 0.17], [0.72, 0.65, 0.54]),
  carpet: soft('pile', [0.36, 0.32, 0.255], [0.56, 0.51, 0.42], 1.3),
  leather: finishOf('leather', [0.13, 0.055, 0.026], [0.3, 0.145, 0.07], 0.46, { aged: 0.5, headOn: 0.045 }),
  kilim: cloth([0.32, 0.035, 0.028], [0.74, 0.66, 0.53], 1.7, { look: 'kilim', motif: 1, aged: 0.4 }),
  pottery: fired([0.6, 0.57, 0.5], [0.82, 0.8, 0.74]),
  enamel: fired([0.04, 0.09, 0.075], [0.065, 0.14, 0.115], 0.16, { deep: 0.5, aged: 0 }),
  counter: finishOf('marble', [0.3, 0.29, 0.27], [0.58, 0.56, 0.52], 0.24, { headOn: 0.045 }),
  sparkling: fired([0.5, 0.56, 0.58], [0.86, 0.92, 0.94], 0.03, { aged: 0, look: 'sparkling' }),
  wax: fired([0.72, 0.66, 0.54], [0.86, 0.81, 0.69], 0.5, { deep: 0.6, aged: 0 }),
  paper: cloth([0.6, 0.55, 0.44], [0.8, 0.75, 0.64], 0.3),
  bookRed: cloth([0.2, 0.025, 0.02], [0.33, 0.05, 0.04], 0.6),
  bookBlue: cloth([0.025, 0.05, 0.1], [0.06, 0.105, 0.18], 0.6),
  bookGreen: cloth([0.03, 0.07, 0.04], [0.075, 0.14, 0.085], 0.6),
  bookTan: cloth([0.24, 0.15, 0.075], [0.42, 0.29, 0.16], 0.6),
  wicker: finishOf('wicker', [0.16, 0.095, 0.045], [0.45, 0.3, 0.16], 0.7),
  leaf: grown('leaf', [0.03, 0.085, 0.025], [0.12, 0.24, 0.07]),
  petal: grown('petal', [0.72, 0.7, 0.62], [0.92, 0.9, 0.84]),
  redPetal: grown('petal', [0.42, 0.02, 0.03], [0.72, 0.06, 0.07]),
  mirror: { ...metal([0.9, 0.9, 0.88], 0.03, 0, 0), look: 'mirror' },
  picture: cloth([0.5, 0.5, 0.5], [0.8, 0.8, 0.8], 0.6, { look: 'picture' }),
  shade: shine([1, 0.72, 0.42]),
  lantern: shine([1, 0.6, 0.26]),
  embers: shine([1, 0.22, 0.04]),
} as const satisfies Readonly<Record<string, Finish>>;

export type FinishName = keyof typeof CHALET_FINISHES;
export const FINISH_NAMES = Object.keys(CHALET_FINISHES) as readonly FinishName[];

const WOODEN: readonly Matter[] = ['timber', 'bark'];
const STICKS: Partial<Readonly<Record<FinishName, SawnForm>>> = { oldPlank: WORN_STICK, deckBoard: WORN_STICK, beam: HEWN_STICK, warmTimber: HEWN_STICK };
export const isWooden = (finish: FinishName): boolean => WOODEN.includes(CHALET_FINISHES[finish].made);
export const stickOf = (finish: FinishName): SawnForm => STICKS[finish] ?? JOINED_STICK;
