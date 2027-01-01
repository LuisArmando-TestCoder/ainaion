import type { ObjectGroup, Skill } from '../lint/objects.js';

type Objects = Readonly<Record<string, ObjectGroup>>;
interface Listed {
  readonly OBJECTS: Objects;
  readonly SKILLS: readonly Skill[];
}

export const newlyOwed: (before: Listed, now: Listed) => readonly string[];
export const wronglyExcused: (before: Listed, now: Listed) => readonly string[];
export const emptyClaims: (objects: Objects, textsOf: (group: ObjectGroup, skill: Skill) => readonly string[]) => readonly string[];
export const OBJECTS: Objects;
export const SKILLS: readonly Skill[];
