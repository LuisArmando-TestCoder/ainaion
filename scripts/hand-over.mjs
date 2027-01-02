/** @central Writes the newest commits as one patch for the publishing thread, and only if they pass the types, the lint, the limits of the card (card-limits.mjs), what the card shows each stage of a shader (card-stages.mjs), the compiler of the shaders (shaders-compile.mjs) the names inside every shader (tests/shader-names.test.ts) and the list of all settings (tests/settings.test.ts) the skills every object has been through (objects-kept.mjs) and the border between engine and game (border-kept.mjs) exactly as they are committed and no test of the base is gone. A test that was renamed or dropped on purpose is named in the commit message, as `Drops test: <its title>`. Run it last, after the last rebase: `npm run hand:over -- out.patch [base]`. */
import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { lostTests } from './lost-tests.mjs';

const run = promisify(execFile);
const [out, base = 'origin/master'] = process.argv.slice(2);
const git = async (...words) => (await run('git', words, { maxBuffer: 2 ** 28 })).stdout;

const testsAt = async (commit) => {
  const { stdout } = await run('git', ['grep', '-hE', "^test\\(", commit, '--', 'tests'], { maxBuffer: 2 ** 28 });
  return stdout;
};

async function refusals() {
  if (!out) return ['Say where to write the patch.'];
  if (await git('status', '--porcelain')) return ['Commit or put away what is not committed yet.'];
  const lost = lostTests(await testsAt(await git('merge-base', base, 'HEAD').then((commit) => commit.trim())), await testsAt('HEAD'), await git('log', '--format=%B', `${base}..HEAD`));
  if (lost.length) return lost.map((title) => `The test "${title}" is gone.`);
  const checks = await Promise.allSettled([['typecheck'], ['lint'], ['card:limits'], ['card:stages'], ['shaders:listed'], ['shaders:compile'], ['shaders:sound'], ['settings:listed'], ['objects:kept', '--', base], ['border:kept', '--', base]].map((check) => run('npm', ['run', '-s', ...check], { maxBuffer: 2 ** 26 })));
  return checks.filter(({ status }) => status === 'rejected').map(({ reason }) => reason.stdout || reason.stderr || reason.message);
}

const refused = await refusals();
if (refused.length > 0) {
  console.error(refused.join('\n'));
  process.exit(1);
}
await writeFile(out, await git('format-patch', '--stdout', `${base}..HEAD`));
console.log(`${out}: ${(await git('log', '--oneline', `${base}..HEAD`)).trim()}\non ${(await git('rev-parse', '--short', base)).trim()}`);
