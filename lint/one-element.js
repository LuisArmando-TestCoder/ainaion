/** @central Which system draws each type of thing in the worlds. `home` holds the files of the one system every planet and biome shall use for that type. `apart` holds the files that still draw the type in a way of their own: each is to be moved into the home and then struck from the list, and tests/lint-one-element.test.ts lets the lists only shrink. Where the home has several files, `shares` names the one piece of shader that holds what they have in common, and each of them must take it from there. A file that draws and stands under no type is refused, so nothing new begins beside the system that is already there. */
const ELEMENTS = {
  ground: { home: ['terrain', 'height-bake', 'surface-bake', 'coast-bake', 'pit'], apart: ['sand'] },
  carvedStone: { home: ['roots', 'roots-cast'], apart: ['cave-rock', 'cave-mouth'] },
  rocks: { home: ['rock', 'rock-cast'], apart: ['landmark', 'meteorite'] },
  trees: { home: ['wood-plants', 'far-woods'], apart: ['forest', 'tree-cast', 'jungle', 'jungle-cast', 'far-garden', 'glow-tree', 'sanctuary', 'snow-wild'] },
  grass: { home: ['grass'], apart: ['roots', 'sanctuary'] },
  flowers: { home: ['wildflower'], apart: ['flower', 'root-flower', 'far-garden', 'sanctuary'] },
  cavePlants: { home: ['cave-growth'], apart: [] },
  fallingLeaves: { home: ['leaf-fall'], apart: [] },
  runningWater: { home: ['river'], apart: ['rift-stream', 'shed-water', 'sanctuary'] },
  stillWater: { home: ['salt-mirror'], apart: ['composite', 'cave-air', 'rift-stream'] },
  mist: { home: ['fog', 'valley-mist'], apart: ['wood-mist', 'golden-mist', 'fall-mist', 'roots', 'cave-air'] },
  clouds: { home: ['cloudscape', 'cloud-noise', 'cloud-shade'], apart: ['composite'] },
  sky: { home: ['atmosphere-bake', 'composite'], apart: ['giant-weather'] },
  snowfall: { home: ['snowfall'], apart: [] },
  lamps: { home: ['lamp-light', 'solid-draw', 'garden-object'], apart: ['rooms', 'wall-windows', 'far-sparks', 'snow-wild'] },
  floatingLights: { home: ['rift-spores', 'motes', 'far-sparks', 'cave-air', 'firefly'], shares: 'FLOATING_LIGHT_WGSL', apart: [] },
  embers: { home: ['ember', 'far-sparks'], shares: 'FLOATING_LIGHT_WGSL', apart: [] },
  storm: { home: ['storm-debris'], apart: [] },
  butterflies: { home: ['butterfly', 'nightwing', 'sunwing', 'far-sparks'], shares: 'WING_FLIGHT_WGSL', apart: [] },
  masonry: { home: ['masonry', 'stone-bake'], apart: ['mountain-works', 'sanctuary', 'wall-windows'] },
  timber: { home: ['timber'], apart: ['rowboat'] },
  temple: { home: ['temple', 'stained-glass', 'hall-day', 'hall-shafts', 'hall-veils'], apart: [] },
  rooms: { home: ['rooms', 'hotel'], apart: ['gallery', 'gallery-work', 'gallery-view', 'white-room', 'white-side'] },
  writing: { home: ['cave-writing'], apart: ['rooms', 'ship-ink'] },
  books: { home: ['book', 'held-book'], apart: [] },
  beings: { home: ['figure', 'creature', 'giant', 'wendigo', 'bat', 'floating'], apart: [] },
  medusas: { home: ['medusa', 'medusa-step'], apart: [] },
  whales: { home: ['space-whale', 'whale-fluid', 'whale-nebula', 'sun-rays'], apart: [] },
  brea: { home: ['brea'], apart: [] },
  crafts: { home: ['ship', 'ship-skin', 'ship-interior', 'great-ship', 'glider', 'plume', 'wing-vapour'], apart: [] },
  portals: { home: ['mouth', 'portal'], apart: [] },
  laboratory: { home: ['molecule', 'prism', 'trace'], apart: [] },
  picture: { home: ['finish', 'occlusion', 'halo', 'hyperdrive', 'screen', 'sight'], apart: [] },
};

const DRAWS = /@(vertex|fragment|compute)\b/;

export const pieceOf = (filename) => /engine\/gpu\/(?:shaders\/)?([\w-]+?)(?:\.wgsl)?\.ts$/.exec(filename.replaceAll('\\', '/'))?.[1];

export const elementsOf = (piece) => Object.entries(ELEMENTS).filter(([, { home, apart }]) => home.includes(piece) || apart.includes(piece)).map(([element]) => element);

export const oneElement = {
  meta: {
    type: 'problem',
    docs: { description: 'Every type of thing in the worlds is drawn by one system, whatever the planet or the biome.' },
    messages: { alone: 'This draws something beside the systems that are already there. Find its type in lint/one-element.js and give the system in its `home` what it lacks. Only a type that no world has yet gets an entry of its own.' },
    schema: [],
  },
  create(context) {
    const piece = pieceOf(context.filename);
    if (piece === undefined || elementsOf(piece).length > 0) return {};
    return {
      Program(node) {
        if (DRAWS.test(context.sourceCode.getText())) context.report({ node, messageId: 'alone' });
      },
    };
  },
};

export { DRAWS, ELEMENTS };
