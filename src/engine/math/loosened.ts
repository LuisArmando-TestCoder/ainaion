/** @central The shape of a table of measures without its numbers. A table such as BRACING or RIVERS is written as a constant, so its type knows each number by heart; `Loosened` keeps the names and forgets the numbers, so another body, or another land, can bring a table of its own. A pair stays a pair, a point stays a point, and a longer list may be any length. */
type FreeList<Value> = Value extends readonly [infer First, infer Second] ? readonly [Loosened<First>, Loosened<Second>] : Value extends readonly (infer Each)[] ? readonly Loosened<Each>[] : never;

export type Loosened<Table> = Table extends number
  ? number
  : Table extends string | boolean
    ? Table
    : Table extends readonly unknown[]
      ? number extends Table[number]
        ? Table
        : FreeList<Table>
      : { readonly [Name in keyof Table]: Loosened<Table[Name]> };
