/** @central How high the rock under the earth stands over the brooks of the caves and the stream of the rift. */
import { type OverWaterRules, wetShareBy } from '../../techniques/over-water.wgsl.ts';
import { CAVE_RIVER, RIFT_RIVER } from './cave-rivers.ts';

export const OVER_WATER = { dryFrom: 2, span: 3, under: 3, beside: 3, dries: 0.15 } as const satisfies OverWaterRules;

export const wetShareAt = wetShareBy(OVER_WATER, [CAVE_RIVER.waterAt, RIFT_RIVER.waterAt]);
