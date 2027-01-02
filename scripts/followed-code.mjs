/** @central Follows a value back through the code to what it can be, without running anything: through names, arguments, returned objects, lists and `map`. A value stands for a literal, a list, an object, a function, something the card makes (`made`), or a text one of the `producers` writes. Where a function is called from several places, `contextsOf` tells them apart, so what one caller gives is never mixed with what another gives. What cannot be followed comes back as `lost`, and whoever asks decides whether that is a refusal. */
import ts from 'typescript';

const DEEPEST = 60;
const MOST_LISTS = 32;
const MOST_CONTEXTS = 64;
const NOTHING = { literal: undefined };
const isSaid = (value) => !('literal' in value) || value.literal !== undefined;
const known = (values) => (values.some((value) => !value.lost) ? values.filter((value) => !value.lost) : values);

const isFunction = (node) => ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node);
const isWrapped = (node) => ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node) || ts.isAwaitExpression(node) || (ts.isYieldExpression(node) && node.expression);
const plain = (node) => (isWrapped(node) ? plain(node.expression) : node);
const nameOf = (call) => (ts.isPropertyAccessExpression(call.expression) ? call.expression.name.text : call.expression.getText());

function returnedBy({ body }) {
  if (!body) return [];
  if (!ts.isBlock(body)) return [body];
  const found = [];
  const walk = (node) => {
    if (ts.isReturnStatement(node) && node.expression) found.push(node.expression);
    else if (!isFunction(node)) ts.forEachChild(node, walk);
  };
  ts.forEachChild(body, walk);
  return found;
}

export function followedCode(program, { producers = new Set(), ends = new Set() } = {}) {
  const checker = program.getTypeChecker();
  const [callsTo, written, calls] = [new Map(), new Map(), new Map()];
  const keep = (map, key, value) => key && (map.get(key) ?? map.set(key, []).get(key)).push(value);
  const index = (node) => {
    if (ts.isCallExpression(node)) {
      keep(calls, nameOf(node), node);
      keep(callsTo, checker.getResolvedSignature(node)?.declaration, node);
    }
    if (ts.isObjectLiteralExpression(node)) {
      const wanted = checker.getContextualType(node);
      node.properties.forEach((property) => property.name && (wanted?.getProperty(property.name.getText())?.declarations ?? []).forEach((declaration) => keep(written, declaration, property)));
    }
    ts.forEachChild(node, index);
  };
  program.getSourceFiles().filter(({ fileName }) => fileName.includes('/src/')).forEach(index);

  const declarationsOf = (node) => {
    const found = ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node);
    const symbol = found && found.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(found) : found;
    return symbol?.declarations ?? [];
  };
  const promisedBy = (made) => (ts.isArrowFunction(made) || ts.isFunctionExpression(made) ? checker.getContextualType(made)?.getCallSignatures()[0]?.declaration : undefined);
  const callersOf = (made) => callsTo.get(made) ?? callsTo.get(promisedBy(made)) ?? [];
  const producerOf = (node) => ts.isIdentifier(node) && declarationsOf(node).map(({ name }) => name?.getText()).find((name) => producers.has(name));
  const lost = (node) => [{ lost: `${node.getSourceFile().fileName.split('/').at(-1)}: ${node.getText().slice(0, 70).replaceAll(/\s+/g, ' ')}` }];

  const valuesOfThunk = (thunk, deep) => (thunk.values ?? (thunk.fn ? applied(thunk.fn, thunk.given, deep) : valuesOf(thunk.node, thunk.env, deep)));
  const applied = ({ node, env }, given, deep) => {
    const inside = new Map(env);
    node.parameters.forEach((parameter, place) => inside.set(parameter, parameter.dotDotDotToken ? { values: [{ list: given.slice(place) }] } : (given[place] ?? { values: [NOTHING] })));
    return known(returnedBy(node).flatMap((value) => valuesOf(value, inside, deep + 1)));
  };
  const memberOf = (holder, name, deep) => {
    if (holder.list) return Object.hasOwn(holder.list, name) && name !== 'length' ? valuesOfThunk(holder.list[name], deep) : [NOTHING];
    if (!holder.object) return undefined;
    const own = holder.object.get(String(name));
    if (own) return valuesOfThunk(own, deep);
    const spread = holder.spreads.toReversed().map((each) => valuesOfThunk(each, deep));
    const found = spread.map((values) => values.flatMap((value) => memberOf(value, name, deep + 1) ?? [])).find((values) => values.some(isSaid));
    return found ?? (spread.flat().some(({ lost: why }) => why) ? undefined : [NOTHING]);
  };
  const signedAs = (node, name, deep) => (checker.getTypeAtLocation(node).getProperty(name)?.declarations ?? []).flatMap((declaration) => valuesAt(declaration, new Map(), deep + 1));
  const destructured = (element, env, deep) => {
    const pattern = element.parent;
    const name = ts.isArrayBindingPattern(pattern) ? pattern.elements.indexOf(element) : (element.propertyName ?? element.name).getText();
    if (ts.isVariableDeclaration(pattern.parent) && pattern.parent.initializer?.getText() === 'GPUShaderStage') return [{ stages: [name] }];
    const holders = ts.isBindingElement(pattern.parent) ? destructured(pattern.parent, env, deep + 1) : valuesAt(pattern.parent, env, deep + 1);
    const found = holders.flatMap((holder) => memberOf(holder, name, deep + 1) ?? signedAs(pattern, String(name), deep + 1));
    return element.initializer ? [...found.filter(isSaid), ...valuesOf(element.initializer, env, deep + 1)] : found;
  };
  const valuesAt = (declaration, env, deep) => {
    if (deep > DEEPEST) return [];
    const given = env.get(declaration);
    if (given) return valuesOfThunk(given, deep + 1).flatMap((value) => (value.literal === undefined && 'literal' in value && declaration.initializer ? valuesOf(declaration.initializer, env, deep + 1) : [value]));
    if (ts.isVariableDeclaration(declaration) && declaration.initializer) return valuesOf(declaration.initializer, env, deep + 1);
    if (ts.isPropertyAssignment(declaration)) return valuesOf(declaration.initializer, env, deep + 1);
    if (ts.isShorthandPropertyAssignment(declaration)) return valuesOf(declaration.name, env, deep + 1);
    if (ts.isPropertySignature(declaration) || ts.isMethodSignature(declaration)) return (written.get(declaration) ?? []).flatMap((property) => valuesAt(property, new Map(), deep + 1));
    if (ts.isBindingElement(declaration)) return destructured(declaration, env, deep);
    if (isFunction(declaration)) return [{ fn: { node: declaration, env } }];
    if (!ts.isParameter(declaration)) return [];
    const place = declaration.parent.parameters.indexOf(declaration);
    return [...callersOf(declaration.parent).flatMap((call) => (call.arguments[place] ? valuesOf(call.arguments[place], new Map(), deep + 1) : [])), ...(declaration.initializer ? valuesOf(declaration.initializer, env, deep + 1) : [])];
  };
  const listsOf = (elements, env, deep) => elements.reduce((lists, element) => {
    const more = ts.isSpreadElement(element) ? valuesOf(element.expression, env, deep + 1).map(({ list = [] }) => list) : [[{ node: element, env }]];
    return lists.flatMap((list) => more.map((next) => [...list, ...next])).slice(0, MOST_LISTS);
  }, [[]]);
  const calledOn = (call, env, deep) => {
    const { expression } = call;
    if (!ts.isPropertyAccessExpression(expression)) return undefined;
    const [holder, name] = [expression.expression, expression.name.text];
    const each = call.arguments[0];
    if (holder.getText() === 'Object' && ['values', 'entries'].includes(name)) return valuesOf(each, env, deep + 1).filter(({ object }) => object).map(({ object }) => ({ list: [...object].map(([key, thunk]) => (name === 'values' ? thunk : { values: [{ list: [{ values: [{ literal: key }] }, thunk] }] })) }));
    if (!['map', 'flatMap'].includes(name)) return undefined;
    return valuesOf(holder, env, deep + 1).filter(({ list }) => list).flatMap(({ list }) => valuesOf(each, env, deep + 1).filter(({ fn }) => fn).flatMap(({ fn }) => {
      const results = list.map((element, place) => ({ fn, given: [element, { values: [{ literal: place }] }] }));
      return [{ list: name === 'map' ? results : results.flatMap((result) => valuesOfThunk(result, deep + 1)[0]?.list ?? []) }];
    }));
  };
  const valuesOfCall = (call, env, deep) => {
    const name = nameOf(call);
    const producer = producerOf(call.expression);
    if (producer) return [{ producer }];
    if (ends.has(name)) return [{ made: name, call, env }];
    const on = calledOn(call, env, deep);
    if (on?.length) return on;
    const given = call.arguments.map((node) => ({ node, env }));
    const found = valuesOf(call.expression, env, deep + 1).flatMap((called) => (called.producer ? [called] : called.fn ? applied(called.fn, given, deep) : []));
    return found.length ? found : lost(call);
  };
  const joinedText = (node, env, deep) => node.templateSpans.reduce((texts, span) => texts.flatMap((text) => valuesOf(span.expression, env, deep + 1).map(({ literal }) => (literal === undefined || text === undefined ? undefined : `${text}${literal}${span.literal.text}`))).slice(0, MOST_LISTS), [node.head.text]).map((literal) => (literal === undefined ? lost(node)[0] : { literal }));
  const valuesOfBoth = ({ left, right, operatorToken: { kind } }, env, deep) => {
    const [one, other] = [left, right].map((side) => valuesOf(side, env, deep + 1));
    if (kind === ts.SyntaxKind.BarToken) return one.flatMap(({ stages = [] }) => other.map((next) => ({ stages: [...stages, ...(next.stages ?? [])] })));
    if (kind === ts.SyntaxKind.PlusToken) return one.flatMap((a) => other.map((b) => ({ literal: a.literal + b.literal })));
    return kind === ts.SyntaxKind.AmpersandAmpersandToken ? [NOTHING, ...other] : [...one, ...other];
  };
  const sidesOf = ({ condition, whenTrue, whenFalse }, env, deep) => {
    if (!ts.isIdentifier(condition) && !ts.isPropertyAccessExpression(condition)) return [whenTrue, whenFalse];
    const asked = valuesOf(condition, env, deep + 1);
    const couldBe = (isSet) => asked.some((value) => value.lost || ('literal' in value ? Boolean(value.literal) : true) === isSet);
    return [...(couldBe(true) ? [whenTrue] : []), ...(couldBe(false) ? [whenFalse] : [])];
  };
  function valuesOf(wrapped, env = new Map(), deep = 0) {
    const node = plain(wrapped);
    if (deep > DEEPEST) return lost(node);
    if (ts.isStringLiteralLike(node)) return [{ literal: node.text }];
    if (ts.isNumericLiteral(node)) return [{ literal: Number(node.text) }];
    if (ts.isTemplateExpression(node)) return joinedText(node, env, deep);
    if (isFunction(node)) return [{ fn: { node, env } }];
    if (ts.isArrayLiteralExpression(node)) return listsOf(node.elements, env, deep).map((list) => ({ list }));
    if (ts.isObjectLiteralExpression(node)) {
      const named = node.properties.filter(({ name }) => name).map((property) => [property.name.text ?? property.name.getText(), ts.isMethodDeclaration(property) ? { values: [{ fn: { node: property, env } }] } : ts.isGetAccessorDeclaration(property) ? { fn: { node: property, env }, given: [] } : { node: property.initializer ?? property.name, env }]);
      return [{ object: new Map(named), spreads: node.properties.filter(ts.isSpreadAssignment).map(({ expression }) => ({ node: expression, env })) }];
    }
    if (ts.isConditionalExpression(node)) return sidesOf(node, env, deep).flatMap((side) => valuesOf(side, env, deep + 1));
    if (ts.isBinaryExpression(node)) return valuesOfBoth(node, env, deep);
    if (ts.isCallExpression(node)) return valuesOfCall(node, env, deep);
    if (ts.isIdentifier(node)) {
      if (node.text === 'undefined') return [NOTHING];
      const producer = producerOf(node);
      const found = producer ? [{ producer }] : declarationsOf(node).flatMap((declaration) => valuesAt(declaration, env, deep + 1));
      return found.length ? found : lost(node);
    }
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      if (node.expression.getText() === 'GPUShaderStage') return [{ stages: [node.name.text] }];
      const names = ts.isPropertyAccessExpression(node) ? [node.name.text] : valuesOf(node.argumentExpression, env, deep + 1).map(({ literal }) => literal);
      const found = valuesOf(node.expression, env, deep + 1).flatMap((holder) => names.flatMap((name) => memberOf(holder, name, deep + 1) ?? []));
      const signed = found.length ? found : names.flatMap((name) => signedAs(node.expression, String(name), deep + 1));
      return signed.length ? signed : lost(node);
    }
    return lost(node);
  }
  const isOverList = (made) => made.parameters.length > 0 && ts.isCallExpression(made.parent) && ts.isPropertyAccessExpression(made.parent.expression) && ['map', 'flatMap'].includes(nameOf(made.parent));
  const contextsOf = (node, seen = []) => {
    let around = node.parent;
    while (around && !(isFunction(around) && !seen.includes(around) && (isOverList(around) || callersOf(around).length > 0))) around = around.parent;
    if (!around) return [new Map()];
    if (isOverList(around)) return contextsOf(around.parent, [...seen, around]).flatMap((outer) => valuesOf(around.parent.expression.expression, outer).flatMap(({ list = [] }) => list.map((element) => new Map(outer).set(around.parameters[0], element)))).slice(0, MOST_CONTEXTS);
    return callersOf(around).flatMap((call) => contextsOf(call, [...seen, around]).map((outer) => {
      const inside = new Map(outer);
      around.parameters.forEach((parameter, place) => inside.set(parameter, call.arguments[place] ? { node: call.arguments[place], env: outer } : { values: [NOTHING] }));
      return inside;
    })).slice(0, MOST_CONTEXTS);
  };
  return { callsOf: (name) => calls.get(name) ?? [], valuesOf, member: (holder, name) => memberOf(holder, name, 0) ?? [], of: (thunk) => valuesOfThunk(thunk, 0), contextsOf };
}
