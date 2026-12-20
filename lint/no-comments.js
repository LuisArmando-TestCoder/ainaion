const ALLOWED = /^\s*(eslint-|@ts-expect-error)/;

export const noComments = {
  meta: {
    type: 'problem',
    docs: { description: 'Comments are banned: fix the root cause in code instead of explaining a workaround.' },
    messages: { banned: 'Comments are not allowed. Express the intent with a name, a type or a test, and fix the root cause.' },
    schema: [],
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (!ALLOWED.test(comment.value)) context.report({ loc: comment.loc, messageId: 'banned' });
        }
      },
    };
  },
};
