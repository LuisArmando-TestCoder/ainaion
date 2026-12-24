/** @central Draws up the line pictures of the menu and of the laboratory while a page is built, so they always match the world's own forms and can never be out of date. */
import { laboratoryModelBytes, lineModelBytes } from './lines/pack.ts';

const PACKS = { 'line-models': lineModelBytes, 'laboratory-models': laboratoryModelBytes };

export const lineModels = {
  name: 'line models',
  setup: ({ onResolve, onLoad }) => {
    onResolve({ filter: /\/(line|laboratory)-models\.bin$/ }, ({ path }) => ({ path: path.match(/([a-z]+-models)\.bin$/)[1], namespace: 'line-models' }));
    onLoad({ filter: /.*/, namespace: 'line-models' }, ({ path }) => ({ contents: PACKS[path](), loader: 'binary' }));
  },
};
