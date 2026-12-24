import { readFile, writeFile } from 'node:fs/promises';
import { scientificName } from '../../src/engine/matter/naming/index.ts';
import type { Molecule } from '../../src/engine/matter/molecule.ts';

const [from, to] = process.argv.slice(2);
const molecules = JSON.parse(await readFile(from!, 'utf8')) as Molecule[];
await writeFile(to!, JSON.stringify(molecules.map(scientificName)));
