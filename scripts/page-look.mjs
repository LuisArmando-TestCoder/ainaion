/** @central The look every page of the world shares: look.css with its two typefaces written into it, Orbitron for the short signs over the world and Lexend for everything that is read. */
import { readFile } from 'node:fs/promises';

const FACES = { Orbitron: 'assets/orbitron/orbitron.woff2', Lexend: 'assets/lexend/lexend.woff2', 'Lexend Signs': 'assets/lexend/lexend-signs.woff2' };
const WEIGHTS = { Orbitron: '400 900', Lexend: '100 900', 'Lexend Signs': '100 900' };

const faceOf = async ([family, file]) => `@font-face { font-family: "${family}"; src: url(data:font/woff2;base64,${await readFile(file, 'base64')}) format("woff2"); font-weight: ${WEIGHTS[family]}; }`;

export async function pageLook() {
  const faces = await Promise.all(Object.entries(FACES).map(faceOf));
  return [...faces, (await readFile('src/app/look.css', 'utf8')).trimEnd()].join('\n');
}
