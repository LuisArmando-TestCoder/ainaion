/** @central A list that may only shrink, as it stood before the commits that are handed over: at the base, or, while the base has no such list yet, in the first commit that brought one. The list is a module that imports nothing. */
import { execFileSync } from 'node:child_process';

const git = (...words) => execFileSync('git', words, { encoding: 'utf8', maxBuffer: 2 ** 26 }).trim();

export async function listAtBase(list, base) {
  const startsAt = git('merge-base', base, 'HEAD');
  const hasList = git('ls-tree', '--name-only', startsAt, '--', list) !== '';
  const first = hasList ? startsAt : git('log', '--reverse', '--format=%H', '--diff-filter=A', `${startsAt}..HEAD`, '--', list).split('\n')[0];
  return first ? import(`data:text/javascript,${encodeURIComponent(git('show', `${first}:${list}`))}`) : undefined;
}
