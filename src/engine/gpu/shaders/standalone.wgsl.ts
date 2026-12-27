/** @central Makes a piece of shader that any other can hold. Whatever the piece declares gets a prefix of its own, so it clashes with nothing around it; only the names listed as public keep the name they were given. */
const DECLARED = /^(?:@\w+\([^)]*\) ?)*(?:fn|const|struct|var(?:<[^>]*>)?) (\w+)/gm;

export function standaloneWgsl(prefix: string, shared: readonly string[], wgsl: string): string {
  const own = [...wgsl.matchAll(DECLARED)].map(([, name]) => name!).filter((name) => !shared.includes(name));
  return wgsl.replace(new RegExp(`(?<![.\\w])(${own.join('|')})\\b`, 'g'), `${prefix}_$1`);
}
