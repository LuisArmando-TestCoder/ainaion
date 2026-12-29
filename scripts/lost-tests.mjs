/** @central Which tests a change loses: those whose title stood in the old tests, stands nowhere in the new ones and is not named as dropped in the commit message. A file written over another of the same name is found out by this. */
const TITLE = /^test\((['"`])(.*?)\1,/gm;
const titlesIn = (source) => new Set([...source.matchAll(TITLE)].map(([, , title]) => title));

export function lostTests(before, after, message) {
  const kept = titlesIn(after);
  return [...titlesIn(before)].filter((title) => !kept.has(title) && !message.includes(`Drops test: ${title}`));
}
