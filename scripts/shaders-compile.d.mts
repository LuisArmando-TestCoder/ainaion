export function textsOf(planets: Readonly<Record<string, unknown>>): Map<string, string>;
export function refusalsOf(texts: ReadonlyMap<string, string>): Promise<string[]>;
