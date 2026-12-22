const DIRECTIVE = /^\s*(eslint-|@ts-expect-error)/;
const CENTRAL = /^\*\s*@central\s+\S/;

function marksCentralPoint(comment) {
  return comment.type === 'Block' && comment.range[0] === 0 && CENTRAL.test(comment.value);
}

export const noComments = {
  meta: {
    type: 'problem',
    docs: { description: 'Comments are banned, except one header per file that marks it as a central point of the architecture.' },
    messages: {
      banned: 'Comments are not allowed. Express the intent with a name, a type or a test, and fix the root cause. The only comment allowed is a file header that starts with "/** @central" and says what is centralized there.',
    },
    schema: [],
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (!DIRECTIVE.test(comment.value) && !marksCentralPoint(comment)) context.report({ loc: comment.loc, messageId: 'banned' });
        }
      },
    };
  },
};
