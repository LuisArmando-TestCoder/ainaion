/** @central Which system draws each type of thing in the worlds. `home` holds the files of the one system every planet and biome shall use for that type. `apart` holds the files that still draw the type in a way of their own: each is to be moved into the home and then struck from the list, and tests/lint-one-element.test.ts lets the lists only shrink. Where the home has several files, `shares` names the pieces of shader that hold what they have in common, and each of them must take one from there. `body` says why the type collides with nothing: by the shared placement `rules`, where `sown` is one kind that has them, because it `steers` away, because it `gives way` to whoever comes, by a `planned` building, or because it has no body of its own. A file that draws and stands under no type is refused, so nothing new begins beside the system that is already there. Every thing these systems draw stands in lint/objects.js with the skills it has been through: a file that paints or builds, and a thing that is named in one, is refused until it stands there too. */
import { OBJECTS, SHAPE_TOOLS } from './objects.js';

const ELEMENTS = {
  ground: { body: 'ground', home: ['terrain', 'height-bake', 'surface-bake', 'coast-bake', 'pit', 'sand', 'lump-block'], apart: [] },
  carvedStone: { body: 'ground', home: ['roots', 'roots-cast', 'cave-rock', 'cave-mouth', 'grit-noise'], shares: ['GRADIENT_NOISE_WGSL', 'CAVE_WALL_WGSL', 'FIRST_CAVE_WGSL', 'ROOTS_CAST_WGSL'], apart: [] },
  planetTunnels: { body: 'ground', home: ['chord'], apart: [] },
  rocks: { body: 'rules', sown: 'stone', home: ['rock', 'rock-cast'], apart: [] },
  meteorites: { body: 'planned', home: ['meteorite'], apart: [] },
  pillars: { body: 'rules', sown: 'sand pillar', home: ['solid-draw', 'sand-pillar'], apart: [] },
  trees: { body: 'rules', sown: 'crown', home: ['wood-plants', 'far-woods', 'jungle', 'jungle-cast', 'tree-cast'], shares: ['livingTreeWgsl', 'WOODLAND_WGSL', 'JUNGLE_STANDS_WGSL', 'SUN_CAST_WGSL'], apart: ['forest'] },
  lightTrees: { body: 'planned', home: ['glow-tree', 'light-tree', 'far-garden'], apart: [] },
  snowThickets: { body: 'rules', sown: 'violet pine', home: ['solid-draw', 'snow-wild'], apart: [] },
  grass: { body: 'gives way', home: ['grass'], apart: [] },
  flowers: { body: 'rules', sown: 'lupin', home: ['wildflower', 'root-flower', 'flower'], shares: ['FLOWER_SHAPE_WGSL', 'FLOWER_SKIN_WGSL'], apart: [] },
  crystals: { body: 'rules', sown: 'crystal', home: ['crystal'], apart: [] },
  cavePlants: { body: 'rules', sown: 'cushion', home: ['cave-growth'], apart: [] },
  fallingLeaves: { body: 'gives way', home: ['leaf-fall'], apart: [] },
  runningWater: { body: 'water', home: ['river', 'rift-stream'], shares: ['riverWaterWgsl'], apart: ['shed-water', 'sanctuary'] },
  stillWater: { body: 'water', home: ['salt-mirror', 'composite', 'roots', 'cave-air', 'rift-stream', 'airship'], shares: ['STILL_WATER_WGSL', 'mirroredRayWgsl'], apart: [] },
  thrownByThrust: { body: 'air', home: ['thrown-water'], apart: [] },
  lightTrails: { body: 'light', home: ['light-trails'], apart: [] },
  mist: { body: 'air', home: ['fog', 'valley-mist', 'wood-mist', 'golden-mist', 'fall-mist'], shares: ['mistPhaseWgsl', 'mistWalkWgsl', 'WATERFALL_WGSL'], apart: ['roots', 'cave-air'] },
  clouds: { body: 'air', home: ['cloudscape', 'cloud-noise', 'cloud-shade'], apart: [] },
  sky: { body: 'air', home: ['atmosphere-bake', 'composite', 'giant-weather'], apart: [] },
  snowfall: { body: 'air', home: ['snowfall'], apart: [] },
  lamps: { body: 'planned', home: ['lamp-light', 'solid-draw', 'garden-object', 'snow-wild'], apart: [] },
  flames: { body: 'light', home: ['fire', 'fire-fluid', 'wall-windows', 'far-sparks', 'chalet', 'airship'], shares: ['FLAME_LIGHT_WGSL', 'LIT_WINDOWS_WGSL', 'FLAME_WGSL', 'GLASS_FLAME_WGSL'], apart: [] },
  floatingLights: { body: 'light', home: ['rift-spores', 'motes', 'far-sparks', 'cave-air', 'firefly'], shares: ['FLOATING_LIGHT_WGSL'], apart: [] },
  embers: { body: 'light', home: ['ember', 'far-sparks'], shares: ['FLOATING_LIGHT_WGSL'], apart: [] },
  storm: { body: 'air', home: ['storm-debris'], apart: [] },
  butterflies: { body: 'light', home: ['butterfly', 'nightwing', 'sunwing', 'far-sparks'], shares: ['WING_FLIGHT_WGSL'], apart: [] },
  masonry: { body: 'planned', home: ['masonry', 'baked-faces'], apart: [] },
  sanctuaries: { body: 'planned', home: ['sanctuary'], apart: [] },
  mountainWorks: { body: 'planned', home: ['mountain-works', 'temple'], shares: ['WORK_MATERIALS_WGSL'], apart: [] },
  windows: { body: 'planned', home: ['masonry', 'wall-windows', 'chalet', 'airship'], shares: ['LIT_WINDOWS_WGSL'], apart: [] },
  timber: { body: 'planned', home: ['timber', 'rowboat'], shares: ['weatheredWoodWgsl'], apart: [] },
  temple: { body: 'planned', home: ['temple', 'stained-glass', 'hall-day', 'hall-shafts', 'hall-veils'], apart: [] },
  rooms: { body: 'planned', home: ['hotel'], apart: [] },
  lanternRooms: { body: 'planned', home: ['lantern-room', 'lantern-air'], shares: ['LANTERN_ROOM_LIGHT_WGSL'], apart: [] },
  houses: { body: 'planned', home: ['chalet', 'chalet-light', 'baked-faces'], apart: [] },
  airships: { body: 'planned', home: ['airship'], shares: ['airshipSpaceWgsl'], apart: [] },
  whiteMaze: { body: 'planned', home: ['gallery'], apart: [] },
  paintings: { body: 'surface', home: ['gallery-work', 'gallery-view'], shares: ['PAINTED_NOISE_WGSL'], apart: [] },
  whiteRoom: { body: 'picture', home: ['white-room', 'white-side'], apart: [] },
  writing: { body: 'surface', home: ['cave-writing', 'root-writing', 'ship-ink', 'ruin-ink'], shares: ['WRITTEN_LINES_WGSL', 'clueInkWgsl'], apart: [] },
  books: { body: 'planned', home: ['book', 'held-book'], apart: [] },
  beings: { body: 'steers', home: ['figure', 'creature', 'giant', 'wendigo', 'human', 'bat', 'floating'], apart: [] },
  garments: { body: 'steers', home: ['skull-mask', 'poncho'], apart: [] },
  medusas: { body: 'steers', home: ['medusa', 'medusa-step'], apart: [] },
  fluids: { body: 'air', home: ['box-fluid'], apart: [] },
  whales: { body: 'steers', home: ['space-whale', 'whale-fluid', 'whale-nebula'], apart: [] },
  sunRays: { body: 'light', home: ['sun-rays', 'silhouettes'], apart: [] },
  brea: { body: 'steers', home: ['brea'], apart: [] },
  crafts: { body: 'steers', home: ['ship', 'ship-skin', 'ship-interior', 'great-ship', 'glider', 'flying-lens', 'plume', 'wing-vapour', 'hull-dust'], apart: [] },
  portals: { body: 'planned', home: ['mouth', 'portal'], apart: [] },
  laboratory: { body: 'planned', home: ['molecule', 'prism', 'trace'], apart: [] },
  picture: { body: 'picture', home: ['finish', 'telescope', 'lens-residue', 'occlusion', 'halo', 'hyperdrive', 'screen', 'sight'], apart: [] },
};

const DRAWS = /@(vertex|fragment|compute)\b/;
const PAINTS = /@fragment\b/;
const BUILDS = /\bgardenPart\(/;
const NAMES_A_THING = ['standing', 'blockOf'];

export const pieceOf = (filename) => /engine\/gpu\/(?:shaders\/)?([\w-]+?)(?:\.wgsl)?\.ts$/.exec(filename.replaceAll('\\', '/'))?.[1];

export const elementsOf = (piece) => Object.entries(ELEMENTS).filter(([, { home, apart }]) => home.includes(piece) || apart.includes(piece)).map(([element]) => element);

const engineFile = (filename) => /engine\/((?:mesh|world|gpu)\/.+\.ts)$/.exec(filename.replaceAll('\\', '/'))?.[1];
const holds = (place, file) => (place.endsWith('/') ? file.startsWith(place) : file === place);
const unwrapped = (node) => (['TSAsExpression', 'TSSatisfiesExpression'].includes(node?.type) ? unwrapped(node.expression) : node);
const propertyOf = (node, name) => (node?.type === 'ObjectExpression' ? node.properties.find(({ key }) => (key?.name ?? key?.value) === name)?.value : undefined);

function namesIn(table) {
  const list = unwrapped(table);
  if (list?.type === 'ObjectExpression') return list.properties.filter(({ type }) => type === 'Property').map(({ key }) => ({ node: key, name: key.name ?? key.value }));
  if (list?.type !== 'ArrayExpression') return [];
  return list.elements.map((each) => propertyOf(each, 'name') ?? each).filter(({ type }) => type === 'Literal').map((node) => ({ node, name: node.value }));
}

function thingsNamedIn(context, file) {
  const groups = Object.values(OBJECTS).filter(({ builtIn, kinds = {} }) => builtIn.some((place) => holds(place, file)) || file in kinds);
  const isListed = (name) => groups.some(({ things }) => things.includes(name));
  const tables = groups.flatMap(({ kinds = {} }) => kinds[file] ?? []);
  const asksFor = ({ node, name }) => {
    if (!isListed(name)) context.report({ node, messageId: 'unlisted', data: { name } });
  };
  return {
    CallExpression({ callee, arguments: [first] }) {
      if (NAMES_A_THING.includes(callee.name) && typeof first?.value === 'string') asksFor({ node: first, name: first.value });
    },
    ObjectExpression(node) {
      const name = propertyOf(node, 'name');
      if (name?.type === 'Literal' && propertyOf(node, 'solids')) asksFor({ node: name, name: name.value });
    },
    VariableDeclarator({ id, init }) {
      if (tables.includes(id.name)) namesIn(init).forEach(asksFor);
    },
  };
}

function isUnlisted(file, piece, code) {
  const groups = Object.values(OBJECTS);
  if (piece !== undefined) return PAINTS.test(code) && !groups.some(({ paintedBy }) => paintedBy.includes(piece));
  const builds = file.startsWith('mesh/') || BUILDS.test(code);
  return builds && ![...groups.flatMap(({ builtIn }) => builtIn), ...SHAPE_TOOLS].some((place) => holds(place, file));
}

export const oneElement = {
  meta: {
    type: 'problem',
    docs: { description: 'Every type of thing in the worlds is drawn by one system, whatever the planet or the biome.' },
    messages: {
      unlisted: '{{name}} stands nowhere in lint/objects.js. List it under what stands round it, bring it through the giants skill (layered skin) and the geometry skill (layered shape) as docs/layering-an-element.md says, and name there the piece of engine/mappings that it wears. What only helps others to build goes into SHAPE_TOOLS.',
      alone: 'This draws something beside the systems that are already there. Find its type in lint/one-element.js and give the system in its `home` what it lacks. Only a type that no world has yet gets an entry of its own.',
    },
    schema: [],
  },
  create(context) {
    const file = engineFile(context.filename);
    if (file === undefined) return {};
    const piece = pieceOf(context.filename);
    return {
      ...thingsNamedIn(context, file),
      Program(node) {
        const code = context.sourceCode.getText();
        if (piece !== undefined && elementsOf(piece).length === 0 && DRAWS.test(code)) context.report({ node, messageId: 'alone' });
        else if (isUnlisted(file, piece, code)) context.report({ node, messageId: 'unlisted', data: { name: file } });
      },
    };
  },
};

export { DRAWS, ELEMENTS };
