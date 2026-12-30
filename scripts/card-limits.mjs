/** @central Holds every pipeline against what the plainest graphics card binds at once, without a card. It reads the code, follows each list of bind group layouts back to where the layouts are made, and counts what every stage could see at most; the card counts all of it, also what a shader never reads. A layout reached in several ways counts as its fullest one. A list it cannot follow is refused too: write that one more plainly. `npm run card:limits`, and part of `npm run hand:over`. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const CARD_LIMITS = { texture: 16, sampler: 16, buffer: 12, storage: 8, storageTexture: 4 };
const GROUPS_AT_MOST = 4;
const DEEPEST = 24;
const STAGES = ['VERTEX', 'FRAGMENT', 'COMPUTE'];

const nothing = () => ({ counts: Object.fromEntries(STAGES.map((stage) => [stage, Object.fromEntries(Object.keys(CARD_LIMITS).map((kind) => [kind, 0]))])), unread: [] });
const joined = (one, other, how) => ({
  counts: Object.fromEntries(STAGES.map((stage) => [stage, Object.fromEntries(Object.keys(CARD_LIMITS).map((kind) => [kind, how(one.counts[stage][kind], other.counts[stage][kind])]))])),
  unread: [...one.unread, ...other.unread],
});
const sumOf = (all) => all.reduce((one, other) => joined(one, other, (a, b) => a + b), nothing());
const fullestOf = (all) => all.reduce((one, other) => joined(one, other, Math.max), nothing());
const timesOf = (one, times) => sumOf(Array.from({ length: times }, () => one));
const unreadAt = (node) => ({ ...nothing(), unread: [`${path.basename(node.getSourceFile().fileName)}: ${node.getText().slice(0, 60).replaceAll(/\s+/g, ' ')}`] });

function plain(node) {
  let inner = node;
  while (ts.isParenthesizedExpression(inner) || ts.isAsExpression(inner) || ts.isNonNullExpression(inner) || ts.isSatisfiesExpression(inner)) inner = inner.expression;
  return inner;
}

const calledName = (call) => (ts.isPropertyAccessExpression(call.expression) ? call.expression.name.text : call.expression.getText());
const isFunction = (node) => ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node);
const propertyOf = (literal, name) => literal.properties.find((property) => property.name?.getText() === name);
const valueOf = (property) => (ts.isPropertyAssignment(property) ? property.initializer : property.name);

function returnedBy(made) {
  if (!made.body) return [];
  if (!ts.isBlock(made.body)) return [made.body];
  const found = [];
  const walk = (node) => {
    if (ts.isReturnStatement(node) && node.expression) found.push(node.expression);
    else if (!isFunction(node)) ts.forEachChild(node, walk);
  };
  ts.forEachChild(made.body, walk);
  return found;
}

export function pipelinesOf(files, options) {
  const program = ts.createProgram(files, options);
  const checker = program.getTypeChecker();
  const callsTo = new Map();
  const written = new Map();
  const pipelines = [];
  const keep = (map, key, value) => key && (map.get(key) ?? map.set(key, []).get(key)).push(value);
  const index = (node) => {
    if (ts.isCallExpression(node)) {
      if (calledName(node) === 'createPipelineLayout') pipelines.push(node);
      keep(callsTo, checker.getResolvedSignature(node)?.declaration, node);
    }
    if (ts.isObjectLiteralExpression(node)) {
      const wanted = checker.getContextualType(node);
      node.properties.forEach((property) => {
        const name = property.name?.getText();
        if (name) (wanted?.getProperty(name)?.declarations ?? []).forEach((declaration) => keep(written, declaration, property));
      });
    }
    ts.forEachChild(node, index);
  };
  program.getSourceFiles().filter(({ fileName }) => fileName.includes('/src/')).forEach(index);

  const declared = (node) => {
    const found = ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node);
    const symbol = found && found.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(found) : found;
    return symbol?.declarations ?? [];
  };
  const bound = [];
  const withBound = (made, given, read) => {
    bound.push(new Map(made.parameters.map((parameter, place) => [parameter, given[place]])));
    const found = read();
    bound.pop();
    return found;
  };
  const madeAt = (declaration) => {
    const given = bound.findLast((each) => each.get(declaration))?.get(declaration);
    if (given) return [given];
    if (ts.isVariableDeclaration(declaration) && declaration.initializer) return [declaration.initializer];
    if (ts.isPropertyAssignment(declaration) || ts.isShorthandPropertyAssignment(declaration)) return [valueOf(declaration)];
    if (ts.isPropertySignature(declaration)) return (written.get(declaration) ?? []).map(valueOf);
    if (ts.isBindingElement(declaration)) {
      const holder = declaration.parent.parent;
      const from = ts.isVariableDeclaration(holder) && holder.initializer ? holder.initializer : holder;
      const property = checker.getTypeAtLocation(from).getProperty((declaration.propertyName ?? declaration.name).getText());
      const known = (property?.declarations ?? []).flatMap(madeAt);
      return declaration.initializer ? [...known, declaration.initializer] : known;
    }
    if (ts.isParameter(declaration)) {
      const place = declaration.parent.parameters.indexOf(declaration);
      const given = (callsTo.get(declaration.parent) ?? []).map((call) => (declaration.dotDotDotToken ? call.arguments.slice(place) : call.arguments[place])).flat().filter(Boolean);
      return declaration.initializer ? [...given, declaration.initializer] : given;
    }
    return [];
  };
  const functionAt = (node) => {
    const inner = plain(node);
    if (isFunction(inner)) return inner;
    if (ts.isCallExpression(inner)) return inner.arguments.map(plain).find(isFunction);
    return ts.isIdentifier(inner) ? declared(inner).flatMap((found) => (isFunction(found) ? [found] : madeAt(found).map(functionAt))).find(Boolean) : undefined;
  };
  const functionOf = (call) => {
    const { declaration } = checker.getResolvedSignature(call) ?? {};
    return declaration && isFunction(declaration) ? declaration : functionAt(call.expression);
  };
  const sourcesOf = (inner) => {
    if (ts.isIdentifier(inner)) return declared(inner).flatMap(madeAt);
    if (!ts.isPropertyAccessExpression(inner)) return [];
    const known = declared(inner.name).flatMap(madeAt);
    if (known.length > 0 || !ts.isIdentifier(inner.expression)) return known;
    return declared(inner.expression).flatMap(madeAt).flatMap((holder) => checker.getTypeAtLocation(holder).getProperty(inner.name.text)?.declarations ?? []).flatMap(madeAt);
  };
  const followed = (node, deep, read) => {
    if (deep > DEEPEST) return unreadAt(node);
    const inner = plain(node);
    if (ts.isConditionalExpression(inner)) return fullestOf([inner.whenTrue, inner.whenFalse].map((side) => read(side, deep + 1)));
    if (ts.isBinaryExpression(inner)) return fullestOf([inner.left, inner.right].filter((side) => !/^(undefined|\[\])$/.test(side.getText())).map((side) => read(side, deep + 1)));
    if (ts.isCallExpression(inner)) {
      const made = functionOf(inner);
      const back = made ? returnedBy(made) : [];
      return back.length ? withBound(made, inner.arguments, () => fullestOf(back.map((value) => read(value, deep + 1)))) : unreadAt(inner);
    }
    const from = sourcesOf(inner);
    return from.length ? fullestOf([...new Set(from)].map((value) => read(value, deep + 1))) : unreadAt(inner);
  };
  const stagesOf = (node, deep = 0) => {
    const named = STAGES.filter((stage) => new RegExp(`\\b${stage}\\b`).test(node.getText()));
    if (named.length > 0 || deep > DEEPEST) return named;
    const seen = [];
    const walk = (part) => (ts.isIdentifier(part) ? seen.push(part) : ts.forEachChild(part, walk));
    walk(node);
    return [...new Set(seen.flatMap(declared).flatMap(madeAt).flatMap((value) => stagesOf(value, deep + 1)))];
  };
  const kindOf = (entry) => {
    if (propertyOf(entry, 'buffer')) return /storage/.test(valueOf(propertyOf(entry, 'buffer')).getText()) ? 'storage' : 'buffer';
    return ['texture', 'sampler', 'storageTexture'].find((kind) => propertyOf(entry, kind));
  };
  const lengthOf = (node) => {
    const inner = plain(node);
    if (ts.isArrayLiteralExpression(inner)) {
      const lengths = inner.elements.map((element) => (ts.isSpreadElement(element) ? lengthOf(element.expression) : 1));
      return lengths.includes(undefined) ? undefined : lengths.reduce((sum, length) => sum + length, 0);
    }
    if (ts.isConditionalExpression(inner)) {
      const lengths = [inner.whenTrue, inner.whenFalse].map(lengthOf);
      return lengths.includes(undefined) ? undefined : Math.max(...lengths);
    }
    if (ts.isCallExpression(inner) && /^Object\.(values|keys|entries)$/.test(inner.expression.getText())) return checker.getTypeAtLocation(inner.arguments[0]).getProperties().length;
    const type = checker.getTypeAtLocation(inner);
    if (checker.isTupleType(type)) return checker.getTypeArguments(type).length;
    const lengths = sourcesOf(inner).map(lengthOf);
    return lengths.length > 0 && lengths.every((length) => length !== undefined) ? Math.max(...lengths) : undefined;
  };
  const entryOf = (node, deep) => {
    const inner = plain(node);
    if (!ts.isObjectLiteralExpression(inner)) return followed(inner, deep, entryOf);
    const [kind, visibility] = [kindOf(inner), propertyOf(inner, 'visibility')];
    const stages = visibility ? stagesOf(valueOf(visibility)) : [];
    if (!kind || stages.length === 0) return unreadAt(inner);
    const one = nothing();
    stages.forEach((stage) => (one.counts[stage][kind] = 1));
    return one;
  };
  const listOf = (readOne) => {
    const read = (node, deep) => {
      const inner = plain(node);
      if (ts.isArrayLiteralExpression(inner)) return sumOf(inner.elements.map((element) => (ts.isSpreadElement(element) ? read(element.expression, deep + 1) : readOne(element, deep + 1))));
      if (ts.isCallExpression(inner) && calledName(inner) === 'map' && ts.isPropertyAccessExpression(inner.expression)) {
        const all = plain(inner.expression.expression);
        const each = functionAt(inner.arguments[0]);
        if (!each) return unreadAt(inner);
        const readEach = (element) => withBound(each, [element], () => fullestOf(returnedBy(each).map((value) => readOne(value, deep + 1))));
        if (ts.isArrayLiteralExpression(all) && !all.elements.some(ts.isSpreadElement)) return sumOf(all.elements.map(readEach));
        const times = lengthOf(all);
        return times === undefined ? unreadAt(inner) : timesOf(readEach(undefined), times);
      }
      return followed(inner, deep, read);
    };
    return read;
  };
  const layoutOf = (node, deep) => {
    const inner = plain(node);
    if (!ts.isCallExpression(inner) || calledName(inner) !== 'createBindGroupLayout') return followed(inner, deep, layoutOf);
    const described = plain(inner.arguments[0]);
    const entries = ts.isObjectLiteralExpression(described) && propertyOf(described, 'entries');
    return entries ? listOf(entryOf)(valueOf(entries), deep + 1) : unreadAt(inner);
  };
  return pipelines.map((call) => {
    const file = call.getSourceFile();
    const groups = valueOf(propertyOf(plain(call.arguments[0]), 'bindGroupLayouts'));
    const list = plain(groups);
    return { at: `${path.relative(process.cwd(), file.fileName)}:${file.getLineAndCharacterOfPosition(call.getStart()).line + 1}`, groups: ts.isArrayLiteralExpression(list) ? list.elements.length : 0, ...listOf(layoutOf)(groups, 0) };
  });
}

export const tooFull = ({ at, counts, groups }) => [
  ...(groups > GROUPS_AT_MOST ? [`${at} binds ${groups} groups, a card takes ${GROUPS_AT_MOST}.`] : []),
  ...Object.entries(counts).flatMap(([stage, kinds]) => Object.entries(kinds).filter(([kind, count]) => count > CARD_LIMITS[kind]).map(([kind, count]) => `${at} shows the ${stage.toLowerCase()} stage ${count} of kind ${kind}, a card takes ${CARD_LIMITS[kind]}. Give what only one pipeline needs a group of its own.`)),
];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { fileNames, options } = ts.parseJsonConfigFileContent(ts.readConfigFile('tsconfig.json', ts.sys.readFile).config, ts.sys, process.cwd());
  const all = pipelinesOf(fileNames.filter((name) => name.includes('/src/')), options);
  const lost = all.filter(({ unread }) => unread.length > 0);
  const refused = [...all.flatMap(tooFull), ...lost.map(({ at, unread }) => `${at} cannot be counted: ${[...new Set(unread)].join('; ')}`)];
  if (process.argv.includes('--all')) all.forEach(({ at, counts, unread }) => console.log(at, STAGES.map((stage) => Object.values(counts[stage]).join('/')).join('  '), unread.length ? 'unread' : ''));
  if (refused.length > 0) {
    console.error(refused.join('\n'));
    process.exitCode = 1;
  } else console.log(`${all.length} pipelines fit the card`);
}
