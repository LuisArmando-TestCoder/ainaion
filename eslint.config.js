import tseslint from 'typescript-eslint';
import { noComments } from './lint/no-comments.js';

const layer = (files, allowed, message) => ({
  files,
  rules: {
    'no-restricted-imports': ['error', { patterns: [{ group: allowed.map((folder) => `**/${folder}/**`), message }] }],
  },
});

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**'] },
  ...tseslint.configs.strict,
  {
    plugins: { ainaion: { rules: { 'no-comments': noComments } } },
    rules: {
      'ainaion/no-comments': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'off',
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use engine/rng createRng(seed) so every run replays from a seed.' },
        { object: 'Date', property: 'now', message: 'Time flows only from engine/clock.' },
        { object: 'performance', property: 'now', message: 'Time flows only from engine/clock.' },
        { object: 'navigator', property: 'gpu', message: 'Only engine/gpu talks to the GPU.' },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'setTimeout', message: 'No timers: time flows from the fixed-step loop. Fix the ordering instead of waiting.' },
        { name: 'setInterval', message: 'No timers: time flows from the fixed-step loop.' },
      ],
    },
  },
  {
    files: ['src/engine/clock/**'],
    rules: { 'no-restricted-properties': ['error', { object: 'Math', property: 'random' }, { object: 'navigator', property: 'gpu' }] },
  },
  {
    files: ['src/engine/gpu/**', 'verify/**'],
    rules: {
      'no-restricted-properties': ['error', { object: 'Math', property: 'random' }, { object: 'Date', property: 'now' }, { object: 'performance', property: 'now' }],
    },
  },
  layer(['src/engine/world/**'], ['clock', 'rng', 'anim', 'physics', 'mesh', 'camera', 'gpu', 'app'], 'engine/world is the pure source of shape: it imports only math.'),
  layer(['src/engine/mesh/**'], ['clock', 'rng', 'anim', 'physics', 'camera', 'gpu', 'app'], 'Meshing turns world data into vertex bytes: it imports only world and math.'),
  layer(['src/engine/math/**', 'src/engine/rng/**', 'src/engine/clock/**'], ['world', 'mesh', 'anim', 'physics', 'camera', 'gpu', 'app'], 'Leaf modules import nothing from the engine.'),
  layer(['src/engine/camera/**'], ['world', 'mesh', 'anim', 'physics', 'gpu', 'app', 'clock', 'rng'], 'The camera rig is pure math: the world reaches it only through an injected occluder.'),
  layer(['src/engine/anim/**'], ['world', 'physics', 'gpu', 'app', 'clock'], 'Animation is pure pose math.'),
  layer(['src/engine/physics/**'], ['gpu', 'mesh', 'camera', 'app', 'clock'], 'Physics never touches the GPU and runs on the CPU twin of the world.'),
  layer(['src/engine/gpu/**'], ['physics', 'camera', 'app', 'clock', 'rng'], 'The GPU layer draws what it is given; it never reads physics or app state.'),
);
