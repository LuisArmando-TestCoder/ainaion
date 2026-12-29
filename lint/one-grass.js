/** @central Refuses a second grass. All grass of every world is the grass of the meadows: whatever ground wants some is cut into sods (mesh/strewn/sods.ts) and grown by createSodGrass (gpu/sod-grass.ts). So no mesh may model blades or tufts of grass of its own, and no shader but shaders/grass.wgsl.ts may stand blades up or lean them. */
const HOME = /engine\/gpu\/shaders\/grass\.wgsl\.ts$/;
const LEANS_FROM = /engine\/world\/grass-lean\.ts$/;
const MODELS = /engine\/mesh\//;
const GRASSY = /^(grass(es)?|grass(Tuft|Blade)s?|(tall|dry|wild)Grass|tussocks?|swards?|turf)$/i;
const STANDS_BLADES = /\bfn \w*(grass|blade|tuft|tussock|sward|turf)\w*Vertex\s*\(|\bfn (bladeSpine|leanSeen)\s*\(/i;
const GROWS = new Set(['ArrowFunctionExpression', 'FunctionExpression', 'CallExpression']);
const LEAN = 'GRASS_LEAN_WGSL';

const nameOf = (node) => node?.name ?? node?.value;

export const oneGrass = {
  meta: {
    type: 'problem',
    docs: { description: 'All grass, wherever it grows, is the grass of the meadows.' },
    messages: { own: 'This grows a grass of its own. Cut the ground into sods with sodsOver and laySods (mesh/strewn/sods.ts) and grow the grass of the meadows on them with createSodGrass (gpu/sod-grass.ts); light or air that it lacks is a new Weather for shaders/grass-soils.wgsl.ts.' },
    schema: [],
  },
  create(context) {
    const file = context.filename.replaceAll('\\', '/');
    if (HOME.test(file)) return {};
    const refuse = (node) => context.report({ node, messageId: 'own' });
    const shaders = LEANS_FROM.test(file) ? {} : {
      TemplateElement: (node) => {
        if (STANDS_BLADES.test(node.value.raw)) refuse(node);
      },
      ImportSpecifier: (node) => {
        if (nameOf(node.imported) === LEAN) refuse(node);
      },
    };
    const refuseGrown = (node, key, value) => {
      if (GRASSY.test(nameOf(key)) && GROWS.has(value?.type)) refuse(node);
    };
    const models = !MODELS.test(file) ? {} : {
      Property: (node) => refuseGrown(node, node.key, node.value),
      VariableDeclarator: (node) => refuseGrown(node, node.id, node.init),
      FunctionDeclaration: (node) => refuseGrown(node, node.id, { type: 'FunctionExpression' }),
    };
    return { ...shaders, ...models };
  },
};
