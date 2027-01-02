import assert from 'node:assert/strict';
import { test } from 'node:test';
import { growTree, treeMesh, TREE_GREEN } from '../src/engine/mesh/index.ts';
import { TREE_MATTERS, TREE_VERTEX } from '../src/engine/mesh/forest/tree-brush.ts';
import { BAND_NAMES, FOREST, KINDS, TREE_KINDS, type Band } from '../src/engine/world/index.ts';

const MOST_TRIANGLES: Record<Band, number> = { close: 203000, near: 47000, middle: 7600, far: 2100, speck: 300 };
const models = TREE_KINDS.flatMap((kind) => Array.from({ length: FOREST.variants }, (_, variant) => ({ kind, variant, tree: growTree(kind, variant, 7) })));

interface Vertex {
  readonly height: number;
  readonly aside: number;
  readonly matter: string;
}

function verticesOf(vertices: ArrayBuffer): readonly Vertex[] {
  const view = new DataView(vertices);
  return Array.from({ length: vertices.byteLength / TREE_VERTEX.bytes }, (_, index) => {
    const start = index * TREE_VERTEX.bytes;
    const axis = (each: number): number => view.getFloat32(start + each * 4, true) + (view.getInt16(start + TREE_VERTEX.offset + each * 2, true) / 32767) * TREE_VERTEX.offsetSpan;
    return { height: axis(1), aside: Math.hypot(axis(0), axis(2)), matter: TREE_MATTERS[view.getUint8(start + TREE_VERTEX.traits)]! };
  });
}

test('the same seed grows the same tree', () => {
  assert.deepEqual(new Uint8Array(treeMesh(growTree('leaner', 1, 7), 'middle').vertices), new Uint8Array(treeMesh(growTree('leaner', 1, 7), 'middle').vertices));
});

for (const band of BAND_NAMES) {
  test(`every ${band} tree stays under ${MOST_TRIANGLES[band]} triangles`, () => {
    for (const { kind, variant, tree } of models) {
      const triangles = treeMesh(tree, band).indices.length / 3;
      assert.ok(triangles > 0 && triangles <= MOST_TRIANGLES[band], `${kind} ${variant}: ${triangles}`);
    }
  });
}

test('trees keep within the size their kind claims, and hanging green leaves headroom', () => {
  for (const { kind, variant, tree } of models) {
    const vertices = verticesOf(treeMesh(tree, 'near').vertices);
    const tall = Math.max(...vertices.map(({ height }) => height));
    const reach = Math.max(...vertices.map(({ aside }) => aside));
    assert.ok(tall < KINDS[kind].tall * 1.3, `${kind} ${variant} stands ${tall.toFixed(1)} m tall`);
    assert.ok(reach < KINDS[kind].reach * 1.3, `${kind} ${variant} reaches ${reach.toFixed(1)} m`);
    const lowest = Math.min(...vertices.filter(({ matter }) => matter === 'strand').map(({ height }) => height));
    assert.ok(lowest > TREE_GREEN.headroom - 0.35, `${kind} ${variant} hangs down to ${lowest.toFixed(1)} m`);
  }
});
