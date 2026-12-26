import { readFile, writeFile } from 'node:fs/promises';
import { identityOf } from '../../src/engine/matter/identity.ts';
import { type Named, nameLine, plainestFirst } from './plain-names.ts';

const named = JSON.parse(await readFile(process.argv[2]!, 'utf8')) as Named[];
const byIdentity = new Map<string, string>();
for (const entry of plainestFirst(named)) {
  const identity = identityOf(entry);
  if (!byIdentity.has(identity)) byIdentity.set(identity, nameLine(identity, entry));
}
await writeFile('assets/matter/names.txt', [...byIdentity.values()].sort().join('\n'));
console.log(`${byIdentity.size} names. Now run pack-library.ts, which adds the famous ones.`);
