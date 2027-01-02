/** @central What the wood of trees is shaped like, from the mass of a trunk down to the last ridge a hand could close on. What is lower than that belongs to the bark of layered textures. Any tree wears one of these; a tree that should look otherwise is one more list. Metres along a limb begin at its own foot, `falls` counts in girths. What a layer `hears` is how the place and the years bend it: an old tree is more knotted and roped than a young one, and a wet or steep foot spreads wider. */
import { checkedForm, type LayeredForm } from '../form-grammar.ts';

const TRUNK: LayeredForm = [
  { name: 'mass', like: 'an old trunk that is nowhere round, as if it leaned on itself', made: 'swells', metres: 0.8, longer: 1.9, stands: 0.3, ofGirth: 0.16, hears: { aged: 0.7, steep: 0.3 } },
  { name: 'flute', like: 'muscles that wind up a hornbeam', made: 'folds', folds: 3, winds: 0.55, wavers: 0.12, stands: 0.25, ofGirth: 0.12, heeds: [{ of: 1, by: 0.5 }], hears: { aged: 0.3, shaded: -0.25 } },
  { name: 'cord', like: 'stems grown together, each with its own back', made: 'folds', folds: 7, winds: 0.4, wavers: 0.3, stands: 0.09, ofGirth: 0.07, heeds: [{ of: 1, by: 0.7 }], hears: { aged: 0.5 } },
  { name: 'knot', like: 'the lips that close over a lost bough, with a dark eye in them', made: 'knots', metres: 0.85, often: 0.34, wide: [0.08, 0.2], hollow: 1.25, longer: 1.4, stands: 0.075, ofGirth: 0.16, heeds: [{ of: 3, by: 0.4 }], hears: { aged: 0.8, shaded: 0.3 } },
  { name: 'rope', like: 'ropes of bark wide enough to put fingers behind', made: 'ropes', metres: 0.13, longer: 5, stands: 0.03, ofGirth: 0.07, heeds: [{ of: 2, by: 0.6 }, { of: 1, by: -0.6 }], hears: { aged: 0.8, cold: 0.3, damp: -0.2 } },
];

export const WOOD_FORMS = {
  trunk: checkedForm(TRUNK),
  standing: checkedForm([
    { name: 'flare', like: 'the foot of an old oak, where the trunk parts into toes', made: 'flare', falls: 1.35, lobes: 5, parts: 0.55, stands: 1.2, ofGirth: 0.95, hears: { aged: 0.15, damp: 0.2, steep: 0.2 } },
    ...TRUNK,
  ]),
  root: checkedForm([
    { name: 'mass', like: 'a root that swells where it met a stone', made: 'swells', metres: 0.45, longer: 1.6, stands: 0.2, ofGirth: 0.22, hears: { aged: 0.7, steep: 0.3 } },
    { name: 'cord', like: 'strands of a root that will part farther out', made: 'folds', folds: 4, winds: 0.5, wavers: 0.4, stands: 0.08, ofGirth: 0.1, heeds: [{ of: 1, by: 0.6 }], hears: { aged: 0.5 } },
    { name: 'rope', like: 'ropes of bark wide enough to put fingers behind', made: 'ropes', metres: 0.12, longer: 4, stands: 0.025, ofGirth: 0.08, heeds: [{ of: 1, by: 0.6 }], hears: { aged: 0.8, cold: 0.3, damp: -0.2 } },
  ]),
  bough: checkedForm([
    { name: 'collar', like: 'the shoulder a bough grows where it leaves the stem', made: 'flare', falls: 1.5, lobes: 3, parts: 0.25, stands: 0.3, ofGirth: 0.34, hears: { aged: 0.3 } },
    { name: 'mass', like: 'a bough that is thicker where twigs once left it', made: 'swells', metres: 0.3, longer: 1.8, stands: 0.1, ofGirth: 0.2, hears: { aged: 0.7, steep: 0.3 } },
    { name: 'cord', like: 'sinews along an arm', made: 'folds', folds: 3, winds: 1.1, wavers: 0.4, stands: 0.05, ofGirth: 0.13, heeds: [{ of: 1, by: 0.5 }], hears: { aged: 0.5 } },
    { name: 'knot', like: 'scars of twigs that fell', made: 'knots', metres: 0.4, often: 0.3, wide: [0.04, 0.08], hollow: 1.1, longer: 1.3, stands: 0.03, ofGirth: 0.24, hears: { aged: 0.8, shaded: 0.3 } },
  ]),
  giant: checkedForm([
    { name: 'muscle', like: 'the side of a kapok that was pushed in and out while it grew', made: 'swells', metres: 2.4, longer: 2.2, stands: 0.42, ofGirth: 0.14, hears: { aged: 0.5 } },
    { name: 'cord', like: 'stems grown together, each with its own back', made: 'ropes', metres: 0.85, longer: 5, stands: 0.2, ofGirth: 0.09, heeds: [{ of: 1, by: 0.6 }], hears: { aged: 0.5 } },
    { name: 'knot', like: 'the lips that close over a lost bough, with a dark eye in them', made: 'knots', metres: 2.3, often: 0.42, wide: [0.24, 0.5], hollow: 1.25, longer: 1.3, stands: 0.2, ofGirth: 0.12, heeds: [{ of: 2, by: 0.3 }], hears: { aged: 0.8, shaded: 0.3 } },
    { name: 'rope', like: 'ropes of bark wide enough to put an arm behind', made: 'ropes', metres: 0.24, longer: 7, stands: 0.05, ofGirth: 0.05, heeds: [{ of: 2, by: 0.7 }, { of: 1, by: -0.5 }], hears: { aged: 0.8, cold: 0.3, damp: -0.2 } },
  ]),
  arm: checkedForm([
    { name: 'mass', like: 'a limb that is thicker where others once left it', made: 'swells', metres: 0.8, longer: 1.9, stands: 0.22, ofGirth: 0.2, hears: { aged: 0.7, steep: 0.3 } },
    { name: 'cord', like: 'sinews along an arm', made: 'ropes', metres: 0.32, longer: 5, stands: 0.1, ofGirth: 0.15, heeds: [{ of: 1, by: 0.5 }], hears: { aged: 0.5 } },
    { name: 'knot', like: 'scars of boughs that fell', made: 'knots', metres: 0.9, often: 0.36, wide: [0.09, 0.2], hollow: 1.1, longer: 1.3, stands: 0.08, ofGirth: 0.18, hears: { aged: 0.8, shaded: 0.3 } },
  ]),
  log: checkedForm([
    { name: 'mass', like: 'a split log that keeps the swell of its bough', made: 'swells', metres: 0.16, longer: 1.7, stands: 0.02, ofGirth: 0.13, hears: { aged: 0.3 } },
    { name: 'cord', like: 'a log that grew with a flat side', made: 'folds', folds: 2, winds: 0.4, wavers: 0.3, stands: 0.012, ofGirth: 0.07, hears: { aged: 0.2 } },
  ]),
  twig: [],
} as const satisfies Readonly<Record<string, LayeredForm>>;

export type WoodForm = keyof typeof WOOD_FORMS;
