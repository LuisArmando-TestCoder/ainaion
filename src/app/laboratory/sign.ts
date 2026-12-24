/** @central A sign is how the laboratory says anything: a turning line mesh first, the number if there is one, and a small name beneath. `atomBall` is an atom itself, its symbol on a fine orbit whose one electron carries the atom's own colour, the same it has in the molecule. */
import { type LineModel, unpackLineModels } from '../pictures/line-models.ts';
import { paintOf } from './paint.ts';
import type { SignName } from './signs.ts';

const GROUP = 'laboratory ';
export type SignModels = Readonly<Record<string, LineModel>>;
export const signModelsIn = (packed: Uint8Array): SignModels => Object.fromEntries([...unpackLineModels(packed)].map(([name, model]) => [name.slice(GROUP.length), model]));

export interface Sign {
  readonly picture: SignName;
  readonly name: string;
  readonly value?: string | undefined;
  readonly tells?: string | undefined;
  readonly does?: string | undefined;
}

export function sign({ picture, name, value, tells, does }: Sign): string {
  const tag = does === undefined ? 'div' : 'button';
  return `<${tag} class="sign" data-picture="${picture}"${does ? ` ${does}` : ''}${tells ? ` title="${tells}"` : ''}>${value ? `<b>${value}</b>` : ''}<small>${name}</small></${tag}>`;
}

export const signs = (all: readonly Sign[]): string => (all.length ? `<div class="signs">${all.map(sign).join('')}</div>` : '');

export const atomPaint = (symbol: string): string => `--fill:${paintOf(symbol)}`;
export const atomBall = (symbol: string): string => `<b class="ball">${symbol}</b>`;
