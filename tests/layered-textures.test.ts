/** @central Holds what layered textures promise: a layer hears only layers above it, one without parents stands alone, the soil of a planet repeats without a seam, and a giant's down stays off its beak and its eyes without taking the hold of a climber. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BARK_GRAMMAR, BEAK_GRAMMAR, BEDROCK_GRAMMAR, SALT_GRAMMAR, SCREE_GRAMMAR, SCREE_LITTER, SNOW_GRAMMAR, DOWN_PELT, type FractalGrammar, fractalKitWgsl, fractalWgsl, sparedPixel, stillSeen, HEART_TISSUE, heededWgsl, layeredWgsl, LEAF_AGE, LEAF_AGE_WGSL, LEAF_TISSUE, LIVING_WOOD, LUMP_BLOCK, MEAN_OF_YEAR, meanOfCheck, meanOver, MOSS_GRAMMAR, NEEDLE_TISSUE, peltWgsl, PETAL_TISSUE, repeatsIn, ROOTED_SOIL_GRAMMAR, SAND_GRAMMAR, SAND_LITTER, SOIL_GRAMMAR, SOIL_LITTER, SOIL_WRAPS, THATCH_LITTER, STEM_TISSUE, strewnRepeatsIn, STRIP, TIMBER_GRAMMAR, tissueWgsl } from '../src/engine/mappings/textures/index.ts';
import { GIANT_BEAK, GIANT_COAT, GIANT_EYES, giantBeakAt, giantCoatAt, giantHoldAt } from '../src/engine/world/giant-coat.ts';
import type { StrewnThings } from '../src/engine/mappings/textures/strewn.wgsl.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';

test('a layer may only heed layers that stand above it, and one without parents stands alone', () => {
  assert.equal(heededWgsl([], []), '1.0');
  assert.match(heededWgsl([{ of: 1, by: 0.5 }, { of: 2, by: -1 }], ['lock', 'tuft']), /0\.5000 \* tuft \+ -1\.0000 \* lock/);
  assert.throws(() => heededWgsl([{ of: 1, by: 1 }], []), /cannot heed/);
  assert.throws(() => heededWgsl([{ of: 0, by: 1 }], ['lock']), /cannot heed/);
});

test('every layer of a material is written, from coarse to fine', () => {
  const places = (code: string, names: readonly string[], ends: string): readonly number[] => names.map((name) => code.indexOf(`${name}${ends}`));
  for (const found of [places(peltWgsl('fur', DOWN_PELT), DOWN_PELT.layers.map(({ name }) => name), 'Shown ='), ...[BEAK_GRAMMAR, BARK_GRAMMAR, MOSS_GRAMMAR, TIMBER_GRAMMAR].map((grammar) => places(layeredWgsl('grown', grammar), grammar.bands.map(({ name }) => name), 'Is ='))]) {
    assert.ok(found.every((place, index) => place > (found[index - 1] ?? 0)), found.join(' '));
  }
  for (const list of [DOWN_PELT.layers, BEAK_GRAMMAR.bands, BARK_GRAMMAR.bands, MOSS_GRAMMAR.bands, TIMBER_GRAMMAR.bands]) assert.ok(list.every(({ metres }, index) => index === 0 || metres < list[index - 1]!.metres));
});

const alongBeak = (share: number): Vec3 => GIANT_BEAK.brow.map((from, axis) => from + (GIANT_BEAK.hook[axis]! - from) * share) as unknown as Vec3;

test('no down grows on the beak or over the eyes, and the brow keeps its own', () => {
  for (const share of [0.75, 0.85, 1]) assert.equal(giantCoatAt(alongBeak(share)), 0);
  for (const eye of GIANT_EYES.at) assert.equal(giantCoatAt(eye), 0);
  assert.equal(giantBeakAt(alongBeak(0.3)), 0);
});

test('what is bare to the eye still holds the hand', () => {
  for (const place of [alongBeak(0.75), alongBeak(1), ...GIANT_EYES.at]) assert.ok(giantHoldAt(place) >= GIANT_COAT.shortest);
});

test('the down thins out over the cere before the horn begins, without a cut', () => {
  const coats = Array.from({ length: 60 }, (_, step) => giantCoatAt(alongBeak(0.3 + (0.5 * step) / 59)));
  const steps = coats.slice(1).map((coat, index) => Math.abs(coat - coats[index]!));
  assert.ok(Math.max(...steps) < 0.2, `${Math.max(...steps)}`);
  assert.ok(coats[0]! > 0);
  assert.equal(coats.at(-1), 0);
});

test('a layer hears what its being says of a spot, and a pelt takes it as an argument', () => {
  assert.match(peltWgsl('fur', DOWN_PELT), /pixel: f32, matted: f32\)/);
  assert.match(layeredWgsl('horn', BEAK_GRAMMAR), /worn: f32, soiled: f32\)/);
});

test('hard ground reads fewer sizes the farther it lies, and none that a pixel hides', () => {
  const pixelAt = (metres: number): number => (metres * 2 * Math.tan(Math.PI / 6)) / 1080;
  const readAt = (grammar: FractalGrammar, metres: number): number => grammar.bands.filter((band) => stillSeen(band.metres, sparedPixel(grammar, pixelAt(metres))) > 0).length;
  for (const grammar of [BEDROCK_GRAMMAR, SCREE_GRAMMAR, SNOW_GRAMMAR, SALT_GRAMMAR]) assert.deepEqual([[20, 4], [80, 3], [250, 1]].filter(([metres, most]) => readAt(grammar, metres!) > most!), []);
});

test('every ground of a planet begins anew where the place of the lens does, so nothing shifts as one walks', () => {
  for (const grammar of [SOIL_GRAMMAR, ROOTED_SOIL_GRAMMAR, SAND_GRAMMAR, BEDROCK_GRAMMAR, SCREE_GRAMMAR, SNOW_GRAMMAR, SALT_GRAMMAR]) assert.ok(repeatsIn(grammar, SOIL_WRAPS));
  assert.ok(!repeatsIn({ bands: [{ ...SOIL_GRAMMAR.bands[4], metres: 0.3 }] }, SOIL_WRAPS));
  assert.ok(!repeatsIn(BEAK_GRAMMAR, SOIL_WRAPS));
  for (const litter of [SOIL_LITTER, SAND_LITTER, SCREE_LITTER, THATCH_LITTER]) assert.ok(strewnRepeatsIn(litter, SOIL_WRAPS));
  assert.ok(!strewnRepeatsIn({ ...SOIL_LITTER, things: [{ ...SOIL_LITTER.things[0], long: 0.4 }] }, SOIL_WRAPS));
});

test('whatever lies round on the ground is chipped, and never a polished bead', () => {
  const things: StrewnThings['things'] = [SOIL_LITTER, SAND_LITTER].flatMap((litter: StrewnThings) => litter.things);
  for (const { name, bends, rough = 0 } of things) assert.ok(bends > 0 || rough > 0, name);
});

test('the rows of the lumps are turned and never stretched', () => {
  const { rows, by } = LUMP_BLOCK.turns;
  rows.forEach((one, place) => rows.forEach((other, next) => assert.equal(one.reduce((sum, value, axis) => sum + value * other[axis]!, 0), place === next ? by * by : 0)));
  assert.ok(Math.abs(meanOver(0) - LUMP_BLOCK.means[0]) < 1e-9);
  for (let rare = 0.1; rare <= 1; rare += 0.1) assert.ok(meanOver(rare) < meanOver(rare - 0.1));
});

test('a living sheet is written layer by layer, and one too far away costs a single comparison', () => {
  for (const tissue of [PETAL_TISSUE, LEAF_TISSUE, NEEDLE_TISSUE, STEM_TISSUE, HEART_TISSUE]) {
    const code = tissueWgsl('grownHere', tissue);
    const places = tissue.map(({ name }) => code.indexOf(`let ${name}Is =`));
    assert.ok(places.every((place, index) => place > (places[index - 1] ?? 0)), places.join(' '));
    assert.ok(code.indexOf('return grown;') < places[0]!);
  }
});

test('a layer hears the place it lies in by name, and only a place its grammar hears', () => {
  assert.equal(heededWgsl([{ of: 'damp', by: -1 }], [], ['damp'], 0.5), 'max(0.5 + -1.0000 * damp, 0.0)');
  assert.throws(() => heededWgsl([{ of: 'damp', by: 1 }], ['clodIs.x'], ['packed']), /does not hear/);
  assert.match(layeredWgsl('soilGrown', SOIL_GRAMMAR), /packed: f32, damp: f32\) -> Grown/);
});

test('a layer of earth is cut where the layers above have lifted it, and a worn lump keeps its own mean', () => {
  const places = SOIL_GRAMMAR.bands.map(({ name }) => layeredWgsl('soilGrown', SOIL_GRAMMAR).indexOf(`raisedBy(spot, out, ${name}By`));
  assert.ok(places.slice(0, -1).every((place, index) => place > (places[index - 1] ?? 0)));
  assert.equal(places.at(-1), -1);
  assert.ok(meanOver(0, 0.6) > meanOver(0) && meanOver(0) > meanOver(0, 1.5));
});

test('a leaf grows old by its chance, and most leaves of a healthy plant are young', () => {
  const ages = Array.from({ length: 1000 }, (_, index) => (index / 1000) ** LEAF_AGE.mostlyYoung);
  assert.ok(ages.filter((age) => age < LEAF_AGE.starts).length > 600);
  assert.match(LEAF_AGE_WGSL, /fn agedLeaf\(sheet: Sheet, age: f32\)/);
});

test('moss comes by damp and by shade, and never takes the lit dry side of a plain tree', () => {
  const { byMossy, byDamp, byShade, lacks, comes } = LIVING_WOOD.moss;
  const held = (mossy: number, damp: number, shaded: number): number => mossy * byMossy + damp * byDamp + shaded * byShade - lacks;
  assert.ok(held(0.14, 1, 1) > comes[1] - 0.05);
  assert.ok(held(0.14, -0.5, 0) < comes[0] - LIVING_WOOD.clumps.sway * 0.5);
});

test('sawn wood hears its place, and its years and splits are counted from a true mean', () => {
  assert.match(layeredWgsl('timber', TIMBER_GRAMMAR), /damp: f32, worn: f32, aged: f32\)/);
  assert.ok(MEAN_OF_YEAR > 0.1 && MEAN_OF_YEAR < 0.5);
  assert.ok(meanOfCheck(0.02) > 0 && meanOfCheck(0.02) < meanOfCheck(0.2));
});

test('a fractal band takes its place from its parents, and only one size casts, from the lumps it draws', () => {
  const code = fractalWgsl('soilFractal', SOIL_GRAMMAR);
  const kin = (SOIL_GRAMMAR as FractalGrammar).bands.filter(({ follows, washes }) => follows || washes);
  assert.ok(kin.length > 0);
  for (const { name } of kin) assert.ok(code.indexOf(`let ${name}Falls = leanedBy(grown.climbs`) < code.indexOf(`let ${name}Is =`), name);
  const [met, drawn, lit] = ['soilFractalMet(spot.at', 'let clodIs =', 'soilFractalLit(spot.at'].map((part) => code.indexOf(part));
  assert.ok(0 < met! && met! < drawn! && drawn! < lit!);
  assert.throws(() => fractalWgsl('twice', { ...SOIL_GRAMMAR, bands: SOIL_GRAMMAR.bands.map((band) => (band.made === 'lumps' ? { ...band, casts: true } : band)) }), /only one size/);
});

test('a fractal measures a pixel both ways, so far ground is never smeared by one number for its width', () => {
  const code = `${fractalKitWgsl()}${fractalWgsl('soilFractal', SOIL_GRAMMAR)}`;
  assert.ok(!code.includes('pixelOf('));
  assert.ok(STRIP.looks >= 2 && STRIP.even > 1);
});
