/** @central How long a WGSL program grows once every call is written out in place, as graphics compilers do. */
const FUNCTION = /fn (\w+)\([^{]*\{([\s\S]*?)\n\}/g;
const CALL = /\b(\w+)\(/g;

export function unrolledLength(wgsl: string, entryPoint: string): number {
  const bodies = new Map([...wgsl.matchAll(FUNCTION)].map(([, name = '', body = '']) => [name, body]));
  const lengths = new Map<string, number>();
  const lengthOf = (name: string): number => {
    const body = bodies.get(name);
    if (body === undefined) return 0;
    const known = lengths.get(name);
    if (known !== undefined) return known;
    const length = [...body.matchAll(CALL)].reduce((sum, [, called = '']) => sum + lengthOf(called), body.length);
    lengths.set(name, length);
    return length;
  };
  return lengthOf(entryPoint);
}
