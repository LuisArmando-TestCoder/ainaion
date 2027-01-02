/** @central Whoever wants to know only how far the nearest river or trail is asks for that and nothing more. The search for a whole stretch of line carries which piece it found through three loops; asked for the distance alone, it made an Apple card lose points of the land, which water mirrored as black blocks. */
const WHOLE = String.raw`(?:(?:near|found)(?:River|Trail)|riverNear)\([^;]*?\)`;
const THROWN_AWAY = new RegExp(`\\b${WHOLE}\\.metres`);
const FUNCTIONS = /\bfn (\w+)\([\s\S]*?\n\}/g;
const KEPT = new RegExp(`\\blet (\\w+) = ${WHOLE};`);

const usesOnlyMetres = (body) => {
  const name = body.match(KEPT)?.[1];
  if (!name) return false;
  const uses = body.match(new RegExp(String.raw`\b${name}\b(?! =)(?:\.\w+)?`, 'g')) ?? [];
  return uses.every((use) => use === `${name}.metres`);
};

export const asksOnlyHowFar = {
  meta: {
    type: 'problem',
    docs: { description: 'A distance to a line is asked with the search that carries only the distance.' },
    messages: { whole: '`{{name}}` searches for a whole stretch of line and keeps only how far it is. Ask metresFromRiver, metresToRiver or metresFromTrail (world/rivers/line-index.ts).' },
    schema: [],
  },
  create(context) {
    return {
      Program(node) {
        for (const [body, name] of context.sourceCode.getText().matchAll(FUNCTIONS)) if (THROWN_AWAY.test(body) || usesOnlyMetres(body)) context.report({ node, messageId: 'whole', data: { name } });
      },
    };
  },
};
