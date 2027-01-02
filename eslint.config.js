import tseslint from 'typescript-eslint';
import { beingStaysBlack } from './lint/being-stays-black.js';
import { engineKnowsNoGame } from './lint/engine-knows-no-game.js';
import { bodiesAreRigged } from './lint/bodies-are-rigged.js';
import { flowersWearLayers } from './lint/flowers-wear-layers.js';
import { frameRateSmoothing } from './lint/frame-rate-smoothing.js';
import { litWhereItStands } from './lint/lit-where-it-stands.js';
import { namesInAColumn } from './lint/names-in-a-column.js';
import { noComments } from './lint/no-comments.js';
import { detailByPixels } from './lint/detail-by-pixels.js';
import { dressedTrees } from './lint/dressed-trees.js';
import { drawsWhenSeen } from './lint/draws-when-seen.js';
import { raisedBeside } from './lint/raised-beside.js';
import { wornWater } from './lint/worn-water.js';
import { noEarlyLoopReads } from './lint/no-early-loop-reads.js';
import { shapedTrees } from './lint/shaped-trees.js';
import { flatLevels } from './lint/flat-levels.js';
import { noPalms } from './lint/no-palms.js';
import { tellsWhatItAccepts } from './lint/tells-what-it-accepts.js';
import { noSnaps } from './lint/no-snaps.js';
import { oneElement } from './lint/one-element.js';
import { oneGrass } from './lint/one-grass.js';
import { partsInBlocks } from './lint/parts-in-blocks.js';
import { picturedEntries } from './lint/pictured-entries.js';
import { programsBeforeGround } from './lint/programs-before-ground.js';
import { groundsWearLayers } from './lint/grounds-wear-layers.js';
import { onItsCarrier } from './lint/on-its-carrier.js';
import { oneGravity } from './lint/one-gravity.js';
import { touchHeedsNoCamera } from './lint/touch-heeds-no-camera.js';
import { oneSpace } from './lint/one-space.js';
import { oneTechnique } from './lint/one-technique.js';
import { wholeLens } from './lint/whole-lens.js';
import { aSeatForEachEye } from './lint/a-seat-for-each-eye.js';
import { readyBeforeThen } from './lint/ready-before-then.js';
import { asksOnlyHowFar } from './lint/asks-only-how-far.js';
import { rootsOfWhatIsThere } from './lint/roots-of-what-is-there.js';
import { squaresAreProducts } from './lint/squares-are-products.js';
import { wholeNumbersStayWhole } from './lint/whole-numbers-stay-whole.js';
import { wholeView } from './lint/whole-view.js';

const FULLY_OPEN = { selector: 'BinaryExpression[operator=/^(>=|===|<)$/][right.value=1]:has([name=/^openness/])', message: 'Nobody waits for a door to open fully. Ask isPassable or letsThrough in engine/world/portal-crossing.ts.' };
const RETIRED_TERRAIN = {
  group: ['**/hex-planet*', '**/hexel-*', '**/columns*', '**/cell-cube*', '**/geodesic*'],
  message: 'The planet is a smooth height field on a cube-sphere; hex cells and voxel columns were retired. Query engine/world/planet instead.',
};

const OUTSIDE_THE_ENGINE = {
  group: ['**/engine/index.ts', '**/config/**'],
  message: 'Engine layers import each other module by module. The engine entry and the settings registry are for code outside the engine.',
};

const THROUGH_LAYER_ENTRIES = {
  group: ['**/engine/*/*', '!**/engine/*/index.ts'],
  message: 'Outside the engine, import a layer only through its entry, engine/<layer>/index.ts.',
};

const OUTSIDE_THE_GAME = {
  group: ['**/app/**', '**/config/**'],
  message: 'The game says what there is and how it goes; the page shows it. src/game imports only the engine and itself: docs/engine-and-game.md.',
};

const SLOW_CHEMISTRY = {
  group: ['**/engine/matter/index.ts'],
  importNames: ['assemble', 'createAssembly', 'settleFreely', 'createShape', 'settledShape'],
  message: 'These take many frames and would freeze the page. Ask the chemist, who works in its own thread: src/app/laboratory/chemistry.ts.',
};

const SLOW_MASONRY = {
  group: ['**/mesh/laid-cells.ts', '**/mesh/index.ts'],
  importNames: ['laidMesh', 'indexedWallPatiently'],
  message: 'A cell of stones takes tens of milliseconds and would hold up the picture. Ask through IndexWall, which a thread answers: src/app/laid-walls/wall-layer.ts.',
};

const BEHIND_THE_CORE = { group: ['**/rigid/*', '!**/rigid/index.ts'], message: 'Import the rigid-body core only through its entry, physics/rigid/index.ts.' };

const layer = (files, allowed, message) => ({
  files,
  rules: {
    'no-restricted-imports': ['error', { patterns: [{ group: allowed.map((folder) => `**/${folder}/**`), message }, OUTSIDE_THE_ENGINE, RETIRED_TERRAIN, BEHIND_THE_CORE, SLOW_MASONRY] }],
  },
});

const PLACES = ['planets', 'roots', 'cave', 'hotel', 'clues', 'towns', 'trails', 'density'];
const knowsNoLand = (mayAsk, message) => ({ 'no-restricted-imports': ['error', { patterns: [{ regex: String.raw`^(?!\./|\.\./(` + mayAsk.join('|') + String.raw`)\.ts$|\.\./\.\./math/)`, message }] }] });
const GROWING_KNOWS_NO_LAND = knowsNoLand(['noise', 'dice', 'density/density'], 'Nets and burrows grow in any land, so they may know none. Take what this file needs from the recipe, the Surroundings or the Rock, and name the land in a file of its own such as world/roots/rift-nets.ts or world/hotel/hotel-growing.ts.');
const WRITING_KNOWS_NO_LAND = knowsNoLand(['noise', 'turns', 'script/lettering', 'script/typeset', 'script/wall-sign'], 'Writing stands on any wall, so it may know no place. Take what this file needs from the WritingRules or the WallContext, and name the place in world/clues/refrain.ts.');

const MAPPINGS_STAND_ALONE = 'Mappings import only math and each other, so they can be lifted out as a library. What a place or a being is made of goes into materials/, and whoever wears it hands over its places, its bones and its light.';
const standsAlone = (within) => ({ 'no-restricted-imports': ['error', { patterns: [{ regex: within, message: MAPPINGS_STAND_ALONE }] }] });

const RIGID_KNOWS_ONLY_MATH = { 'no-restricted-imports': ['error', { patterns: [{ regex: String.raw`^(?!\./|\.\./\.\./math/)`, message: 'The rigid-body core imports only math, so it can be lifted out as a library. Hand it the ground as a Land, the pull as pullAt and a thing as a BodyPlan, from physics/rigid-bodies.ts.' }] }] };

const EVERY_LISTENER_LETS_GO = { selector: "CallExpression[callee.property.name='addEventListener'][arguments.length<3]", message: 'Pass the signal of this playthrough, { signal }, so a restart lets go of the listener.' };
const ONE_OUTPUT = { selector: "MemberExpression[property.name='destination'], NewExpression[callee.name='AudioContext']", message: 'All sound leaves through one limited stereo mix. Use createFinalMix or openEars in src/app/audio/final-mix.ts.' };
const CHEAP_PANNERS = { selector: "NewExpression[callee.name='PannerNode'], CallExpression[callee.property.name='createPanner']", message: 'A panner that works out its place for every sample overloads the audio. Use placedAt in src/app/audio/placing.ts.' };

const WHOLE_PLANS = { selector: "TSAsExpression[typeAnnotation.typeName.name='PlanetPlan']", message: 'A cast hides what the plan is missing until a shader reads it. Build the whole plan, { recipe, seed }.' };
const READ_ONCE = { selector: "MemberExpression[property.name='createShaderModule']", message: 'The card reads the same shader text again for every pass that asks. Ask late-pipeline.ts for shaderOf, which reads each text once.' };
const EQUAL_DEPTH = { selector: "Property[key.name='depthCompare'] Literal[value='equal']", message: 'No card promises the same depth twice to the last bit, so an equal test leaves holes. Lay the cover a hair behind with depthBias and compare with greater-equal, as createWorksPass does.' };
const READ_FOR_ITS_DEEDS = { selector: 'ImportDeclaration[specifiers.length=0]', message: 'The build leaves out every module nobody takes something from (sideEffects in package.json). Export what the module does and call it.' };
const ONE_FLOOR = { selector: "LogicalExpression[operator='??'][left.property.name='beneathTrees']", message: 'What lies beneath the trees is the land outside, also while somebody stands in a cave, and whoever rests on it falls through the floor. Ask floorUnder in physics/surface.ts.' };
const OVER_THE_SEA = { selector: "BinaryExpression[operator='+']:matches([left.name='radius'], [left.property.name='radius'])[right.property.name='aboveSea']", message: 'The sea stands higher than the radius of its planet, so this places things under water. Count from seaRadiusOf in world/planet.ts.' };
const neverWritten = (...selectors) => ({ 'no-restricted-syntax': ['error', WHOLE_PLANS, EQUAL_DEPTH, READ_FOR_ITS_DEEDS, ONE_FLOOR, OVER_THE_SEA, ...selectors] });

const READY_AS_A_WHOLE = { selector: 'CallExpression[callee.property.name=/^(areRootsOpen|areCavesOpen)$/], CallExpression[callee.object.name="highland"][callee.property.name="isOpen"]', message: 'Half of an answer shows a door nobody can enter. Ask farLands.isReady, farLands.door or farLands.goTo in src/app/far-lands.ts.' };

const MENU_PAGE = 'src/app/index.html';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**'] },
  ...tseslint.configs.strict,
  {
    plugins: { ainaion: { rules: { 'a-seat-for-each-eye': aSeatForEachEye, 'whole-lens': wholeLens, 'engine-knows-no-game': engineKnowsNoGame, 'no-comments': noComments, 'frame-rate-smoothing': frameRateSmoothing, 'whole-view': wholeView, 'names-in-a-column': namesInAColumn, 'one-technique': oneTechnique, 'on-its-carrier': onItsCarrier, 'one-gravity': oneGravity, 'grounds-wear-layers': groundsWearLayers, 'one-space': oneSpace, 'one-element': oneElement, 'one-grass': oneGrass, 'lit-where-it-stands': litWhereItStands, 'being-stays-black': beingStaysBlack, 'pictured-entries': picturedEntries, 'programs-before-ground': programsBeforeGround, 'draws-when-seen': drawsWhenSeen, 'raised-beside': raisedBeside, 'ready-before-then': readyBeforeThen, 'no-snaps': noSnaps, 'detail-by-pixels': detailByPixels, 'flowers-wear-layers': flowersWearLayers, 'dressed-trees': dressedTrees, 'shaped-trees': shapedTrees, 'worn-water': wornWater, 'whole-numbers-stay-whole': wholeNumbersStayWhole, 'squares-are-products': squaresAreProducts, 'roots-of-what-is-there': rootsOfWhatIsThere, 'asks-only-how-far': asksOnlyHowFar, 'no-palms': noPalms, 'flat-levels': flatLevels, 'parts-in-blocks': partsInBlocks, 'no-early-loop-reads': noEarlyLoopReads, 'bodies-are-rigged': bodiesAreRigged, 'tells-what-it-accepts': tellsWhatItAccepts, 'touch-heeds-no-camera': touchHeedsNoCamera } } },
    rules: {
      ...neverWritten(),
      'ainaion/no-comments': 'error',
      'ainaion/ready-before-then': 'error',
      'ainaion/frame-rate-smoothing': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'off',
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use engine/rng createRng(seed) so every run replays from a seed.' },
        { object: 'Date', property: 'now', message: 'Time flows only from engine/clock.' },
        { object: 'performance', property: 'now', message: 'Time flows only from engine/clock.' },
        { object: 'navigator', property: 'gpu', message: 'Only engine/gpu talks to the GPU.' },
      ],
      'no-restricted-imports': ['error', { patterns: [RETIRED_TERRAIN] }],
      'no-restricted-globals': [
        'error',
        { name: 'setTimeout', message: 'No timers: time flows from the fixed-step loop. Fix the ordering instead of waiting.' },
        { name: 'setInterval', message: 'No timers: time flows from the fixed-step loop.' },
      ],
    },
  },
  {
    files: ['src/engine/**'],
    rules: { 'ainaion/engine-knows-no-game': 'error' },
  },
  {
    files: ['src/app/**'],
    rules: { 'ainaion/on-its-carrier': 'error' },
  },
  {
    files: ['src/app/**', 'src/engine/gpu/**', 'src/engine/world/**', 'src/engine/physics/**', 'src/engine/mesh/**'],
    rules: { 'ainaion/whole-view': 'error' },
  },
  {
    files: ['src/engine/**', 'src/app/**'],
    rules: { 'ainaion/a-seat-for-each-eye': 'error', 'ainaion/one-technique': 'error', 'ainaion/detail-by-pixels': 'error', 'ainaion/flowers-wear-layers': 'error', 'ainaion/dressed-trees': 'error', 'ainaion/shaped-trees': 'error', 'ainaion/worn-water': 'error', 'ainaion/whole-numbers-stay-whole': 'error', 'ainaion/squares-are-products': 'error', 'ainaion/roots-of-what-is-there': 'error', 'ainaion/asks-only-how-far': 'error', 'ainaion/one-gravity': 'error', 'ainaion/grounds-wear-layers': 'error', 'ainaion/one-space': 'error', 'ainaion/one-element': 'error', 'ainaion/one-grass': 'error', 'ainaion/lit-where-it-stands': 'error', 'ainaion/being-stays-black': 'error', 'ainaion/programs-before-ground': 'error', 'ainaion/draws-when-seen': 'error', 'ainaion/raised-beside': 'error', 'ainaion/no-snaps': 'error', 'ainaion/no-palms': 'error', 'ainaion/flat-levels': 'error', 'ainaion/no-early-loop-reads': 'error', 'ainaion/bodies-are-rigged': 'error', 'ainaion/tells-what-it-accepts': 'error', 'ainaion/touch-heeds-no-camera': 'error' },
  },
  {
    files: ['src/engine/world/airship/**', 'src/engine/world/parts/**'],
    rules: { 'ainaion/parts-in-blocks': 'error' },
  },
  {
    files: ['src/engine/gpu/**'],
    rules: { 'ainaion/whole-lens': 'error' },
  },
  {
    files: ['src/config/settings.ts'],
    rules: { 'ainaion/names-in-a-column': 'error' },
  },
  {
    files: ['src/engine/clock/**'],
    rules: { 'no-restricted-properties': ['error', { object: 'Math', property: 'random' }, { object: 'navigator', property: 'gpu' }] },
  },
  {
    files: ['server/rooms.mjs'],
    rules: { 'no-restricted-globals': ['error', { name: 'setTimeout', message: 'The server has one beat, the tick of its rooms. Do the work in it.' }] },
  },
  {
    files: ['src/engine/gpu/**', 'verify/**'],
    rules: {
      'no-restricted-properties': ['error', { object: 'Math', property: 'random' }, { object: 'Date', property: 'now' }, { object: 'performance', property: 'now' }],
    },
  },
  {
    files: ['src/engine/mappings/cloth/pulling.ts', 'src/engine/mappings/cloth/touching.ts', 'src/engine/mappings/cloth/layers-apart.ts', 'src/engine/physics/wind.ts', 'src/engine/physics/ragdoll.ts', 'src/engine/math/vec3.ts', 'src/engine/world/cube-sphere.ts', 'src/engine/world/cell-grid.ts', 'src/engine/world/height-grid.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use engine/rng createRng(seed) so every run replays from a seed.' },
        { object: 'Math', property: 'hypot', message: 'Math.hypot is several times slower than Math.sqrt of squares; these run thousands of times every step.' },
      ],
    },
  },
  {
    files: ['src/app/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [THROUGH_LAYER_ENTRIES, RETIRED_TERRAIN] }],
      ...neverWritten(FULLY_OPEN, EVERY_LISTENER_LETS_GO, READY_AS_A_WHOLE),
    },
  },
  {
    files: ['src/game/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [THROUGH_LAYER_ENTRIES, OUTSIDE_THE_GAME, RETIRED_TERRAIN] }],
    },
  },
  {
    files: ['src/app/audio/**'],
    ignores: ['src/app/audio/final-mix.ts', 'src/app/audio/placing.ts'],
    rules: neverWritten(FULLY_OPEN, EVERY_LISTENER_LETS_GO, READY_AS_A_WHOLE, ONE_OUTPUT, CHEAP_PANNERS),
  },
  {
    files: ['src/app/**'],
    ignores: ['src/app/laboratory/chemist.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [THROUGH_LAYER_ENTRIES, RETIRED_TERRAIN, SLOW_CHEMISTRY, SLOW_MASONRY] }],
    },
  },
  {
    files: ['src/app/laid-walls/wall-thread.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [THROUGH_LAYER_ENTRIES, RETIRED_TERRAIN, SLOW_CHEMISTRY] }],
    },
  },
  {
    files: ['src/engine/gpu/**'],
    ignores: ['src/engine/gpu/late-pipeline.ts', 'src/engine/gpu/*-bake.ts', 'src/engine/gpu/cloud-noise.ts', 'src/engine/gpu/atmosphere-luts.ts'],
    rules: neverWritten({ selector: 'MemberExpression[property.name=/^create(Render|Compute)Pipeline$/]', message: 'This stops every picture until it has compiled. Ask late-pipeline.ts for renderPipeline or computePipeline.' }, READ_ONCE),
  },
  {
    files: ['src/engine/gpu/*-bake.ts', 'src/engine/gpu/cloud-noise.ts', 'src/engine/gpu/atmosphere-luts.ts'],
    rules: neverWritten(READ_ONCE),
  },
  {
    files: ['src/engine/world/**', 'src/engine/physics/**', 'src/engine/life/**'],
    ignores: ['src/engine/world/portal-crossing.ts'],
    rules: neverWritten(FULLY_OPEN),
  },
  layer(['src/engine/world/**'], ['clock', 'rng', 'anim', 'physics', 'mesh', 'camera', 'gpu', 'app'], 'engine/world is the pure source of shape: it imports only math.'),
  layer(['src/engine/techniques/**'], ['clock', 'rng', 'anim', 'physics', 'mesh', 'camera', 'gpu', 'app', ...PLACES], 'A technique knows no planet: it imports only math and the noise and recipe types of world.'),
  layer(['src/engine/mesh/**'], ['clock', 'rng', 'anim', 'physics', 'camera', 'gpu', 'app'], 'Meshing turns world data into vertex bytes: it imports only world and math.'),
  layer(['src/engine/mesh/strewn/**'], ['clock', 'rng', 'anim', 'physics', 'camera', 'gpu', 'app', ...PLACES], 'What is strewn knows no place: hand it its look and its Surroundings, so it can lie anywhere.'),
  layer(['src/engine/math/**', 'src/engine/rng/**', 'src/engine/clock/**'], ['world', 'mesh', 'anim', 'physics', 'camera', 'gpu', 'app'], 'Leaf modules import nothing from the engine.'),
  layer(['src/engine/gravity/**'], ['world', 'mesh', 'anim', 'physics', 'camera', 'gpu', 'app', 'clock', 'rng', 'body', 'life', 'techniques'], 'How masses pull is pure math: engine/gravity imports only math, and world says which masses there are.'),
  layer(['src/engine/matter/**'], ['world', 'mesh', 'anim', 'physics', 'camera', 'gpu', 'app', 'clock', 'body', 'life'], 'Atoms and molecules are pure physics: engine/matter imports only math and rng.'),
  layer(['src/engine/camera/**'], ['world', 'mesh', 'anim', 'physics', 'gpu', 'app', 'clock', 'rng'], 'The camera rig is pure math: the world reaches it only through an injected occluder.'),
  layer(['src/engine/music/**'], ['world', 'mesh', 'anim', 'physics', 'camera', 'gpu', 'app', 'clock', 'body', 'life', 'matter'], 'engine/music writes notes: it imports only math and rng, and the world reaches it only through what it is told in Listening.'),
  layer(['src/engine/body/**'], ['world', 'mesh', 'anim', 'physics', 'camera', 'gpu', 'app', 'clock', 'rng'], 'engine/body is anatomy data and pure joint math: it imports only math.'),
  layer(['src/engine/net/**'], ['world', 'mesh', 'anim', 'physics', 'camera', 'gpu', 'app', 'clock', 'rng', 'life'], 'engine/net carries people and knows no world: it imports only math and body, and is handed its line and its clock.'),
  layer(['src/engine/anim/**'], ['world', 'physics', 'gpu', 'app', 'clock'], 'Animation is pure pose math.'),
  layer(['src/engine/life/**'], ['world', 'physics', 'gpu', 'mesh', 'camera', 'app', 'clock', 'anim'], 'Creatures are pure behaviour and body math: they sense the world only through an injected terrain and the sounds they are given.'),
  layer(['src/engine/physics/**'], ['gpu', 'mesh', 'camera', 'app', 'clock'], 'Physics never touches the GPU and runs on the CPU twin of the world.'),
  layer(['src/engine/gpu/**'], ['physics', 'camera', 'app', 'clock', 'rng'], 'The GPU layer draws what it is given; it never reads physics or app state.'),
  {
    files: ['src/engine/mappings/*/*.ts'],
    rules: standsAlone(String.raw`^(?!\./|\.\./\.\./math/)`),
  },
  {
    files: ['src/engine/mappings/geometry/*.ts'],
    rules: standsAlone(String.raw`^(?!\./|\.\./\.\./math/|\.\./textures/(?:heeds|stone-fit)\.ts$|\.\./places/index\.ts$)`),
  },
  {
    files: ['src/engine/mappings/collision/*.ts'],
    rules: standsAlone(String.raw`^(?!\./|\.\./\.\./math/|\.\./geometry/index\.ts$)`),
  },
  {
    files: ['src/engine/mappings/cloth/*.ts'],
    rules: standsAlone(String.raw`^(?!\./|\.\./\.\./math/|\.\./collision/index\.ts$)`),
  },
  {
    files: ['src/engine/mappings/rigging/*.ts'],
    rules: standsAlone(String.raw`^(?!\./|\.\./\.\./math/|\.\./geometry/stands-out\.ts$)`),
  },
  {
    files: ['src/engine/mappings/swaying/*.ts'],
    rules: standsAlone(String.raw`^(?!\./|\.\./\.\./math/|\.\./geometry/stands-out\.ts$|\.\./rigging/still-moves\.ts$)`),
  },
  {
    files: ['src/engine/mappings/fire/*.ts'],
    rules: standsAlone(String.raw`^(?!\./|\.\./\.\./math/|\.\./rigging/springs\.ts$)`),
  },
  {
    files: ['src/engine/mappings/rigging/anatomies/**'],
    rules: standsAlone(String.raw`^(?!\.\./[a-z-]+\.ts$|\.\./\.\./\.\./math/)`),
  },
  {
    files: ['src/engine/mappings/levels/*/**'],
    rules: standsAlone(String.raw`^(?!\.\./[a-z-]+\.ts$|\.\./\d+/|\.\./\.\./\.\./math/)`),
  },
  {
    files: ['src/engine/mappings/geometry/forms/**'],
    rules: standsAlone(String.raw`^(?!\./|\.\./[a-z-]+(\.wgsl)?\.ts$|\.\./\.\./\.\./math/)`),
  },
  {
    files: ['src/engine/mappings/textures/materials/**'],
    rules: standsAlone(String.raw`^(?!\.\./[a-z-]+(\.wgsl)?\.ts$|\.\./\.\./\.\./math/)`),
  },
  {
    files: ['src/engine/physics/rigid/**'],
    rules: RIGID_KNOWS_ONLY_MATH,
  },
  {
    files: ['src/engine/world/nets/**', 'src/engine/world/burrow/**'],
    rules: GROWING_KNOWS_NO_LAND,
  },
  {
    files: ['src/engine/world/writing/**'],
    rules: WRITING_KNOWS_NO_LAND,
  },
  {
    files: ['scripts/lines/pictures.ts'],
    rules: { 'ainaion/pictured-entries': ['error', { page: MENU_PAGE, table: 'PICTURES' }] },
  },
  {
    files: ['src/app/pictures/catalogue.ts'],
    rules: { 'ainaion/pictured-entries': ['error', { page: MENU_PAGE, table: 'SLIDE_PICTURES', group: 'slide' }] },
  },
);
