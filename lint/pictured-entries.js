/** @central Refuses a menu entry without a picture. The page names its entries, such as `<div data-key="lens">`, and a table of pictures answers to them; the page does not start while one is missing. The rule stands over the table: `table` is its name, `page` the file with the entries, and `group` says which entries the table answers to when it holds the names of one group alone. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const TAG = /<[a-z]+((?:\s[a-z-]+(?:="[^"]*")?)+)\s*>/g;
const DATA = /\sdata-([a-z]+)="([^"]*)"/g;
const nameOf = ({ key }) => key.name ?? key.value;
const bare = (node) => (/^TS(As|Satisfies)Expression$/.test(node?.type) ? bare(node.expression) : node);
const propertiesOf = (node) => (bare(node)?.type === 'ObjectExpression' ? bare(node).properties.filter(({ type }) => type === 'Property') : []);
const namesOf = (node) => new Set(propertiesOf(node).map(nameOf));

export function entriesWithoutPicture(page, groups) {
  const entries = [...page.matchAll(TAG)].map(([, attributes]) => new Map([...attributes.matchAll(DATA)].map(([, group, name]) => [group, name])));
  const askedOf = (entry) => (entry.has('place') ? 'place' : [...groups.keys()].find((group) => entry.has(group)));
  return [...new Set(entries.flatMap((entry) => {
    const group = askedOf(entry);
    return !groups.has(group) || groups.get(group).has(entry.get(group)) ? [] : [`data-${group}="${entry.get(group)}"`];
  }))];
}

export const picturedEntries = {
  meta: {
    type: 'problem',
    docs: { description: 'Every entry of the menu has a picture in the table that answers to it.' },
    messages: { bare: 'The entry {{entry}} of {{page}} has no picture in {{table}}, so the page would not start. Add one under the same group and name.', gone: 'There is no table {{table}} here any more, so nobody checks the entries of {{page}}. Point the rule in eslint.config.js at its new place.' },
    schema: [{ type: 'object', properties: { page: { type: 'string' }, table: { type: 'string' }, group: { type: 'string' } }, required: ['page', 'table'], additionalProperties: false }],
  },
  create(context) {
    const [{ page, table, group }] = context.options;
    let isFound = false;
    return {
      VariableDeclarator(node) {
        if (node.id.name !== table) return;
        isFound = true;
        const groups = group ? new Map([[group, namesOf(node.init)]]) : new Map(propertiesOf(node.init).map((each) => [nameOf(each), namesOf(each.value)]));
        for (const entry of entriesWithoutPicture(readFileSync(resolve(context.cwd, page), 'utf8'), groups)) context.report({ node: node.id, messageId: 'bare', data: { entry, page, table } });
      },
      'Program:exit': (node) => {
        if (!isFound) context.report({ node, messageId: 'gone', data: { page, table } });
      },
    };
  },
};
