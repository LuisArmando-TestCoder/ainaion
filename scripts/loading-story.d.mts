import type { KnittedSign } from '../src/engine/world/script/yarndings.ts';

export function lettersOf(text: string): string[];
export function stitchedPath(sign: KnittedSign): string;
export function loadingStory(): Promise<{ readonly style: string; readonly markup: string }>;
