/** @central How a flower grows and ages, whatever its kind. LEAF_FORMS holds the shapes a leaf on its stem can have: every kind names one, so a daisy and a cosmos can be told apart without their heads. `slim` is the width as a share of the length, from the slimmest plant to the broadest; `widest` is below one for a leaf broad near its foot and above one for a spoon; `teeth` notch its edge and `lobes` cut it toward the rib; `from` and `until` say where on the stem it sits. FLOWER_LIFE says which share of all plants are still in bud and which already wither; thirst moves more of them to the end. `place` is what the land does to all of them: on poor ground they are pale and small, in the shade they reach for the light, in the cold they stay low and redden. */
export interface LeafShapeForm {
  readonly slim: readonly [number, number];
  readonly widest: number;
  readonly teeth: readonly [deep: number, many: number];
  readonly lobes: readonly [deep: number, many: number];
  readonly from: number;
  readonly until: number;
  readonly rises: number;
  readonly falls: number;
  readonly longer: number;
}

export const LEAF_FORMS = {
  lance: { slim: [0.14, 0.24], widest: 0.78, teeth: [0.06, 13], lobes: [0, 1], from: 0.08, until: 0.56, rises: 0.82, falls: 0.78, longer: 1 },
  oval: { slim: [0.46, 0.66], widest: 0.62, teeth: [0.08, 11], lobes: [0, 1], from: 0.03, until: 0.34, rises: 0.7, falls: 0.95, longer: 0.72 },
  spoon: { slim: [0.26, 0.36], widest: 1.7, teeth: [0.16, 6], lobes: [0, 1], from: 0.02, until: 0.3, rises: 0.5, falls: 0.7, longer: 0.85 },
  strap: { slim: [0.045, 0.075], widest: 0.5, teeth: [0, 1], lobes: [0, 1], from: 0, until: 0.06, rises: 1.5, falls: 1.15, longer: 1.55 },
  cut: { slim: [0.5, 0.72], widest: 0.72, teeth: [0.05, 21], lobes: [0.84, 6], from: 0.05, until: 0.62, rises: 0.75, falls: 0.7, longer: 0.95 },
} as const satisfies Readonly<Record<string, LeafShapeForm>>;

export type LeafForm = keyof typeof LEAF_FORMS;
export const LEAF_FORM_NAMES = Object.keys(LEAF_FORMS) as readonly LeafForm[];

export const FLOWER_LIFE = {
  closedUntil: 0.05,
  budUntil: 0.17,
  withersFrom: 0.8,
  thirst: 0.2,
  bud: { lift: 1.42, wide: 0.5, long: 0.72 },
  spent: { lift: [-1, 0.9], wide: 0.35, long: 0.25, loses: 0.5 },
  nods: { bud: 0.45, spent: 1.35 },
  bow: 0.06,
  place: { poor: [1.25, 1.05, 0.9], fed: [0.78, 0.95, 0.85], cold: [1.7, 0.75, 1.1], parched: 0.9, reaches: 0.18, feeds: 0.15, stunts: 0.25 },
} as const;
