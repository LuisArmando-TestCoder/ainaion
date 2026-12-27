import { bundled } from './bundling.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { lineModels } from './line-models.mjs';
import { loadingStory } from './loading-story.mjs';
import { pageLook } from './page-look.mjs';
import { clothBytes } from './cloth-bytes.mjs';
import { surveyBytes } from './survey-bytes.mjs';

const workedOut = (name, bytes) => ({
  name,
  setup: ({ onResolve, onLoad }) => {
    onResolve({ filter: new RegExp(`/${name}\\.bin$`) }, () => ({ path: name, namespace: name }));
    onLoad({ filter: /.*/, namespace: name }, () => ({ contents: bytes(), loader: 'binary' }));
  },
});

const bundle = await bundled('src/app/main.ts', [workedOut('survey', surveyBytes), workedOut('cloths', clothBytes), lineModels]);
const shell = await readFile('src/app/index.html', 'utf8');
const look = await pageLook();
const story = await loadingStory();
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', shell.replace('__LOOK__', () => look).replace('__STORY_LOOK__', () => story.style).replace('<!-- story -->', () => story.markup).replace('__BUNDLE__', () => bundle));
const LABORATORY_ABOUT = 'A spaceship atom laboratory game over a living 3D world. Pick atoms from a periodic table, count them in thousands, millions and beyond, and join them while physics works out the molecule live in 3D. Turn sideways through the molecule, atoms, pairs, shelf and method slides. A molecule builder and chemistry sandbox.';
const world = await readFile('dist/index.html', 'utf8');
await writeFile('dist/laboratory-first.html', world.replace('<title>Ainaion</title>', '<title>Atom laboratory</title>')
    .replace(/(<meta name="claude:search" content=")[^"]*/, (_, before) => before + LABORATORY_ABOUT)
    .replace('<body data-state="loading"', '<body data-opens="laboratory" data-state="loading"'));
console.log(`dist/index.html ${(bundle.length / 1024).toFixed(1)} KiB of script`);
