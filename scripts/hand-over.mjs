/** @central Writes the newest commits as one patch for the publishing thread, and only if they pass the types and the lint exactly as they are committed. Run it last, after the last rebase: `npm run hand:over -- out.patch [base]`. */
import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const [out, base = 'origin/master'] = process.argv.slice(2);
const git = async (...words) => (await run('git', words, { maxBuffer: 2 ** 28 })).stdout;

async function refusals() {
  if (!out) return ['Say where to write the patch.'];
  if (await git('status', '--porcelain')) return ['Commit or put away what is not committed yet.'];
  const checks = await Promise.allSettled(['typecheck', 'lint'].map((check) => run('npm', ['run', '-s', check], { maxBuffer: 2 ** 26 })));
  return checks.filter(({ status }) => status === 'rejected').map(({ reason }) => reason.stdout || reason.message);
}

const refused = await refusals();
if (refused.length > 0) {
  console.error(refused.join('\n'));
  process.exit(1);
}
await writeFile(out, await git('format-patch', '--stdout', `${base}..HEAD`));
console.log(`${out}: ${(await git('log', '--oneline', `${base}..HEAD`)).trim()}\non ${(await git('rev-parse', '--short', base)).trim()}`);
