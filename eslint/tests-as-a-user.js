// A test of what the user sees holds what she can do and what happens to her books, never how it is worded or built.
// Otherwise every new word and every new field turns tests red that are about something else.
//
// This is a heuristic. A word that is put in a constant first is not noticed, and that is how a made-up book is named.

/** The functions of tests/components/user.ts that find something by its name, and where the name stands. */
const HELPERS = { press: 1, fill: 1, tick: 1, valueOf: 1, filterBy: 1, isChosen: 1, get: 2, has: 2 }
const FINDERS = /^(get|find|query)(All)?By(Text|Label|LabelText|Title|Placeholder|PlaceholderText|AltText)$/
const NAMES = new Set(['name', 'hasText', 'hasNotText'])
const TEXT_MATCHERS = new Set(['toHaveText', 'toContainText', 'toHaveTitle', 'toHaveAccessibleName'])
const MATCHERS = new Set(['toBe', 'toEqual', 'toStrictEqual', 'toContain', 'toMatch'])
/** What gives the words on the page. */
const WORDS = new Set(['text', 'textContent', 'errorsOn', 'messagesOn', 'readAloudOn', 'namesOf', 'keyboard'])
const SELECTORS = /^(get|find|findAll|querySelector|querySelectorAll|closest|matches|locator)$/
const LOOKS = /^(classes|className|classList|toHaveClass|toHaveCSS|toHaveScreenshot|to\w*Snapshot)$/

const nameOf = ({ type, name, property }) => (type === 'MemberExpression' ? property.name : name)

/** The words of a text written right there, also in a list. Numbers and an empty text are no words. */
function wordsIn(node) {
  if (node?.type === 'ArrayExpression') return node.elements.map(wordsIn).find(Boolean)
  if (node?.type === 'TemplateLiteral')
    return node.quasis.map(({ value }) => value.raw).find((part) => /\p{L}/u.test(part))
  if (node?.type !== 'Literal') return undefined
  const text = node.regex?.pattern ?? node.value
  return typeof text === 'string' && /\p{L}/u.test(text) ? text : undefined
}
/** Whether what stands in expect() is something she can read. */
function isAboutWords(node) {
  if (node?.type === 'CallExpression') return WORDS.has(nameOf(node.callee)) || isAboutWords(node.callee.object)
  if (node?.type === 'ChainExpression') return isAboutWords(node.expression)
  return node?.type === 'MemberExpression' && (WORDS.has(node.property.name) || isAboutWords(node.object))
}
function expectedOf({ callee, arguments: given }) {
  const name = nameOf(callee)
  if (TEXT_MATCHERS.has(name)) return given[0]
  if (!MATCHERS.has(name)) return undefined
  // expect(...).not.toBe
  const { object } = callee
  const expectation = object?.type === 'MemberExpression' ? object.object : object
  return isAboutWords(expectation?.arguments?.[0]) ? given[0] : undefined
}
function namedIn(node) {
  const name = nameOf(node.callee) ?? ''
  const isHelper = node.callee.type === 'Identifier' && Object.hasOwn(HELPERS, name)
  if (isHelper) return node.arguments[HELPERS[name]]
  return FINDERS.test(name) ? node.arguments[0] : expectedOf(node)
}

export default {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      words:
        'Testen bliver rød, når ordene "{{words}}" ændres, selv om alt virker. Hent dem fra src/texts/. En opdigtet bog får sit navn i en const.',
      looks:
        'Testen bliver rød, når siden bygges eller ser anderledes ud, selv om alt virker. Find det som brugeren: med hjælperne i tests/components/user.ts eller tests/browser/steps.ts.',
    },
  },
  create(context) {
    const reportWords = (node) => {
      const words = wordsIn(node)
      if (words) context.report({ node, messageId: 'words', data: { words } })
    }
    return {
      CallExpression(node) {
        const [selector] = node.arguments
        const isSelector = node.callee.type === 'MemberExpression' && SELECTORS.test(nameOf(node.callee) ?? '')
        // Words in quotes are not a class. A name read aloud is found with the helpers.
        const css = isSelector ? (wordsIn(selector) ?? '').replaceAll(/"[^"]*"/g, '') : ''
        if (/\.[a-z_-]|\[aria-label/i.test(css)) context.report({ node: selector, messageId: 'looks' })
        reportWords(namedIn(node))
      },
      Property({ key, value, parent }) {
        const call = parent.parent
        const isFinding = call.type === 'CallExpression' && /ByRole$|^filter$|^locator$/.test(nameOf(call.callee) ?? '')
        if (isFinding && NAMES.has(key.name)) reportWords(value)
      },
      'MemberExpression[computed=false]'(node) {
        if (LOOKS.test(node.property.name)) context.report({ node: node.property, messageId: 'looks' })
      },
    }
  },
}
