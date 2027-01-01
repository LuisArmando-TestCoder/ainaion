/** @central What is wrong with a list of objects (lint/objects.js): a new thing that owes a skill, a group that newly asks for less though what it draws has an outline, or a skill that no shader or builder of the group really takes from the engine. What was owed before may still be owed, so the list only shrinks. */
import { elementsOf, ELEMENTS } from '../lint/one-element.js';
import { asked, OBJECTS, owedIn, SKILLS, wearersOf } from '../lint/objects.js';

const WITHOUT_OUTLINE = ['air', 'light', 'picture', 'surface', 'ground', 'water'];

export function newlyOwed(before, now) {
  const known = before.SKILLS.filter((skill) => now.SKILLS.includes(skill));
  const old = owedIn(before.OBJECTS, known);
  return owedIn(now.OBJECTS, known).filter((owed) => !old.includes(owed)).map((owed) => `${owed} is owed, and was not before. Bring it through the skill: docs/layering-an-element.md.`);
}

const hasOutline = ({ paintedBy }) => !paintedBy.every((piece) => elementsOf(piece).some((element) => WITHOUT_OUTLINE.includes(ELEMENTS[element].body)));

export const wronglyExcused = (before, now) => Object.entries(now.OBJECTS).flatMap(([name, group]) => now.SKILLS
  .filter((skill) => !asked(group).includes(skill) && asked(before.OBJECTS[name] ?? {}).includes(skill) && hasOutline(group))
  .map((skill) => `${name} has an outline, so it asks for its ${skill}.`));

export const emptyClaims = (objects, textsOf) => Object.entries(objects).flatMap(([name, group]) => SKILLS.flatMap((skill) => [
  ...Object.keys(group[skill] ?? {}).filter((piece) => !textsOf(group, skill).some((text) => text.includes(piece))).map((piece) => `${name} says its ${skill} is ${piece}, and no file of the group takes it.`),
  ...wearersOf(group, skill).filter((thing) => !group.things.includes(thing)).map((thing) => `${name} has no ${thing} to wear a ${skill}.`),
]));

export { OBJECTS, SKILLS };
