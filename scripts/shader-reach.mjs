/** @central Says what every entry point of a WGSL text reaches: each function, each binding, however many calls lie between. It reads the text alone and needs no card. A name that a function declares for itself hides the binding of the same name. */
const WORDS = /(?<![.\w])[A-Za-z_]\w*/g;
const STAGE = /@(vertex|fragment|compute)\b/;
const BINDINGS = /@group\(\s*(\d+)\s*\)\s*@binding\(\s*(\d+)\s*\)\s*var(<[^>]*>)?\s*(\w+)\s*:\s*(\w+)/g;
const kindOf = (space, type) => (space ? 'buffer' : type.startsWith('texture_storage') ? 'storageTexture' : type.startsWith('texture') ? 'texture' : type.startsWith('sampler') ? 'sampler' : 'buffer');
const FUNCTIONS = /((?:@\w+(?:\([^)]*\))?\s*)*)\bfn\s+(\w+)\s*\(/g;
const OWN = /\b(?:let|var(?:<[^>]*>)?|const)\s+(\w+)|(\w+)\s*:/g;

const bare = (code) => code.replaceAll(/\/\*[\s\S]*?\*\//g, ' ').replaceAll(/\/\/.*$/gm, ' ');

const closing = (code, from) => {
  let depth = 0;
  for (let at = code.indexOf('{', from); at < code.length; at++) {
    if (code[at] === '{') depth++;
    else if (code[at] === '}' && --depth === 0) return at;
  }
  return code.length;
};

export function bindingsIn(code) {
  return new Map([...bare(code).matchAll(BINDINGS)].map(([, group, binding, space, name, type]) => [name, { group: Number(group), binding: Number(binding), kind: kindOf(space, type) }]));
}

function functionsIn(code) {
  return new Map([...code.matchAll(FUNCTIONS)].map((found) => {
    const body = code.slice(found.index + found[0].length, closing(code, found.index + found[0].length));
    const own = new Set([...body.matchAll(OWN)].map(([, declared, parameter]) => declared ?? parameter));
    return [found[2], { stage: STAGE.exec(found[1])?.[1], names: new Set(body.match(WORDS)?.filter((name) => !own.has(name))) }];
  }));
}

const opening = (code, from) => {
  let depth = 0;
  for (let at = from; at < code.length; at++) {
    if (code[at] === '(') depth++;
    else if (code[at] === ')' && --depth === 0) return code.slice(from + 1, at);
  }
  return code.slice(from + 1);
};
const cornersIn = (code) => [...code.matchAll(/@location\(\s*(\d+)\s*\)(?:\s*@interpolate\([^)]*\))?\s*\w+\s*:\s*([\w<>]+)/g)].map(([, location, type]) => ({ location: Number(location), type }));

function cornersOf(code, entry) {
  const given = opening(code, code.indexOf('(', code.search(new RegExp(`\\bfn\\s+${entry}\\s*\\(`))));
  const structs = [...given.matchAll(/:\s*(\w+)/g)].map(([, type]) => code.match(new RegExp(`\\bstruct\\s+${type}\\s*\\{([^}]*)\\}`))?.[1] ?? '');
  return [given, ...structs].flatMap(cornersIn);
}

function reachedFrom(functions, entry) {
  const through = new Map([[entry, null]]);
  for (const name of through.keys()) {
    for (const met of functions.get(name).names) if (functions.has(met) && !through.has(met)) through.set(met, name);
  }
  return through;
}

export function functionsReached(text, stage) {
  const functions = functionsIn(bare(text));
  return new Set([...functions].filter(([, each]) => each.stage === stage).flatMap(([entry]) => [...reachedFrom(functions, entry).keys()]));
}

export function entriesOf(text) {
  const code = bare(text);
  const [functions, bindings] = [functionsIn(code), bindingsIn(code)];
  return [...functions].filter(([, { stage }]) => stage).map(([entry, { stage }]) => {
    const through = reachedFrom(functions, entry);
    const reaches = new Map();
    for (const name of through.keys()) {
      for (const met of functions.get(name).names) {
        if (bindings.has(met) && !reaches.has(met)) reaches.set(met, { ...bindings.get(met), name: met, by: name });
      }
    }
    const wayTo = (name) => (through.get(name) ? [...wayTo(through.get(name)), name] : [name]);
    return { entry, stage, corners: stage === 'vertex' ? cornersOf(code, entry) : [], reaches: [...reaches.values()].map(({ by, ...binding }) => ({ ...binding, way: wayTo(by) })) };
  });
}
