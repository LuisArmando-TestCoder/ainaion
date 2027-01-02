/** @central Refuses the camera where things are touched. What a hand or a foot meets is as fine as the closest picture of it, round whoever touches it, so zooming out, turning or a camera behind a wall never changes it. No eye, lens, view or pixel has a name in the code that makes bodies or feels for them. */
const TOUCHED = [/engine\/mappings\/collision\/[^/]+\.ts$/, /engine\/(?:mesh|world)\/.*-flesh\.ts$/, /engine\/physics\/(?:surface|climbing\/(?:stone|hold|limbs))\.ts$/];
const SEEN = /camera|pixel|lens|onlooker|fineAt|(?:^|[a-z])(?:Eye|View)|^(?:eye|view)/;

export const touchHeedsNoCamera = {
  meta: {
    type: 'problem',
    docs: { description: 'Collision is precise round whoever touches, and never knows who looks.' },
    messages: { seen: '"{{ name }}" brings a look into what is touched. A body is as fine as the closest picture of the thing, always. To save work, answer far points from a rougher layer of the body itself (src/engine/mappings/collision).' },
    schema: [],
  },
  create(context) {
    const file = context.filename.replaceAll('\\', '/');
    if (!TOUCHED.some((place) => place.test(file))) return {};
    return {
      Identifier: (node) => {
        if (SEEN.test(node.name)) context.report({ node, messageId: 'seen', data: { name: node.name } });
      },
    };
  },
};
