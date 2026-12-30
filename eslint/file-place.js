// Reports every file it is used on. eslint/config.js decides where which kind of file may not be.
export default {
  meta: {
    type: 'problem',
    schema: [{ type: 'object', properties: { message: { type: 'string' } }, additionalProperties: false }],
    messages: { place: '{{message}}' },
  },
  create: (context) => ({
    Program(node) {
      context.report({ node, messageId: 'place', data: { message: context.options[0].message } })
    },
  }),
}
