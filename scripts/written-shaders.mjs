/** @central Every shader text of the engine on every planet that is compared, under the name of whatever in src writes it, with one entry for each way it is asked for, and in it the text for each planet. It takes the list of verify/shader-sources.ts as it stands and only listens to who wrote each text, so a shader is known here as soon as it is on that list. */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const LIST = 'verify/shader-sources.ts';
const WRITES = /(Wgsl|_WGSL|[a-z]Shader)$/;

export async function writtenShaders(list = LIST) {
  const source = ts.createSourceFile(list, readFileSync(list, 'utf8'), ts.ScriptTarget.Latest, true);
  const names = new Map(source.statements.filter(ts.isImportDeclaration).flatMap(({ importClause }) => importClause?.namedBindings?.elements ?? []).filter(({ isTypeOnly }) => !isTypeOnly).map(({ name, propertyName }) => [name.text, (propertyName ?? name).text]));
  const heard = (context) => (file) => {
    const visit = (node) => {
      if (ts.isImportDeclaration(node)) return ts.factory.updateImportDeclaration(node, node.modifiers, node.importClause, ts.factory.createStringLiteral(new URL(node.moduleSpecifier.text, pathToFileURL(list)).href), node.attributes);
      const writer = ts.isCallExpression(node) ? node.expression : node;
      if (ts.isIdentifier(writer) && !ts.isImportSpecifier(writer.parent) && names.has(writer.text) && WRITES.test(names.get(writer.text))) {
        const text = ts.isCallExpression(node) ? ts.visitEachChild(node, (child) => (child === writer ? child : visit(child)), context) : node;
        return ts.factory.createCallExpression(ts.factory.createIdentifier('globalThis.heardShader'), undefined, [ts.factory.createStringLiteral(names.get(writer.text)), text]);
      }
      return ts.visitEachChild(node, visit, context);
    };
    return ts.visitNode(file, visit);
  };
  const { outputText } = ts.transpileModule(source.text, { compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext }, transformers: { before: [heard] } });
  const written = new Map();
  const asked = new Map();
  globalThis.heardShader = (name, text) => {
    if (typeof text !== 'string') return text;
    const way = asked.get(name) ?? 0;
    asked.set(name, way + 1);
    const ways = written.get(name) ?? written.set(name, []).get(name);
    (ways[way] ??= new Set()).add(text);
    return text;
  };
  const { shadersOf } = await import(`data:text/javascript,${encodeURIComponent(outputText)}`);
  const { COMPARED } = await import(new URL('compared-planets.ts', pathToFileURL(list)).href);
  Object.values(COMPARED).forEach((recipe) => {
    asked.clear();
    shadersOf({ recipe, seed: 7 });
  });
  delete globalThis.heardShader;
  return written;
}
