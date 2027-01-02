export type Skill = 'skin' | 'shape' | 'body';

export interface ObjectGroup extends Partial<Readonly<Record<Skill, Readonly<Record<string, readonly string[]>>>>> {
  readonly where: string;
  readonly paintedBy: readonly string[];
  readonly builtIn: readonly string[];
  readonly kinds?: Readonly<Record<string, string>>;
  readonly asks?: readonly Skill[];
  readonly things: readonly string[];
}

export const SKILLS: readonly Skill[];
export const OBJECTS: Readonly<Record<string, ObjectGroup>>;
export const SHAPE_TOOLS: readonly string[];
export const asked: (group: ObjectGroup) => readonly Skill[];
export const wearersOf: (group: ObjectGroup, skill: Skill) => readonly string[];
export const owedIn: (objects: Readonly<Record<string, ObjectGroup>>, skills: readonly Skill[]) => readonly string[];
