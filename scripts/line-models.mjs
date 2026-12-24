/** @central Draws up the menu's line pictures while a page is built, so they always match the world's own forms and can never be out of date. */
import { lineModelBytes } from './lines/pack.ts';

export const lineModels = {
  name: 'line models',
  setup: ({ onResolve, onLoad }) => {
    onResolve({ filter: /\/line-models\.bin$/ }, () => ({ path: 'line-models', namespace: 'line-models' }));
    onLoad({ filter: /.*/, namespace: 'line-models' }, () => ({ contents: lineModelBytes(), loader: 'binary' }));
  },
};
