/** @central Writes lint/objects.js as a page to read: every object by where it stands, with what surrounds it and which skills it has been through. `npm run -s objects:listed > objects.md`. */
import { asked, OBJECTS, SKILLS, wearersOf } from '../lint/objects.js';

const stateOf = (group, thing, skill) => {
  if (!asked(group).includes(skill)) return 'not asked';
  return wearersOf(group, skill).includes(thing) ? 'yes' : 'no';
};
const sectionOf = ([name, group]) => {
  const byState = Map.groupBy(group.things, (thing) => SKILLS.map((skill) => stateOf(group, thing, skill)).join(' | '));
  const rows = [...byState].map(([states, things]) => `| ${things.join(', ')} | ${states} | waits |`);
  return [`### ${name[0].toUpperCase()}${name.slice(1)}`, '', group.where, '', '| Things | Giants skill | Geometry skill | Bounding box skill |', '|---|---|---|---|', ...rows].join('\n');
};

console.log(Object.entries(OBJECTS).map(sectionOf).join('\n\n'));
