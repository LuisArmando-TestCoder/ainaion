/** @central What has crossed the border between engine and game the wrong way, by comparing two lists of lint/game-in-engine.js: a group or a pattern of files that is new, or a group that more files of the engine know than before. A file that is renamed or split may take its line along, as long as no more files know the group. */
const knowersOf = ({ KNOWS_THE_GAME }, group) => Object.keys(KNOWS_THE_GAME).filter((file) => KNOWS_THE_GAME[file].includes(group));
const patternsOf = ({ GAME_IN_ENGINE }, group) => GAME_IN_ENGINE[group]?.files.filter((file) => !file.startsWith('!')) ?? [];
const freedFrom = ({ GAME_IN_ENGINE }, group) => GAME_IN_ENGINE[group]?.files.filter((file) => file.startsWith('!')) ?? [];

export function borderGrown(before, now) {
  return Object.keys(now.GAME_IN_ENGINE).flatMap((group) => {
    if (!before.GAME_IN_ENGINE[group]) return [`"${group}" is a new group of the game inside src/engine. Put it into src/game.`];
    const [old, known] = [before, now].map((lists) => knowersOf(lists, group));
    const files = patternsOf(now, group).filter((file) => !patternsOf(before, group).includes(file));
    const claimed = freedFrom(before, group).filter((file) => !freedFrom(now, group).includes(file));
    return [
      ...files.map((file) => `${file} is new among the files of "${group}" inside src/engine. Put it into src/game.`),
      ...claimed.map((file) => `${file.slice(1)} was the engine's and now counts as "${group}".`),
      ...(known.length > old.length ? [`${known.length} files of the engine know "${group}", and ${old.length} did before: ${known.filter((file) => !old.includes(file)).join(', ')}. Hand them what they need: docs/engine-and-game.md.`] : []),
    ];
  });
}
