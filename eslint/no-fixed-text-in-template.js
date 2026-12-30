// Text for the user lives in src/texts/. vue/no-bare-strings-in-template finds plain text in a
// template. This rule finds the same text when it is wrapped: {{ 'Bestil nu' }} or heading="Seneste titler".
//
// Not found: a text that <script> keeps in a constant. If it is Danish, no-danish-outside-texts may see it.
const LETTER = /\p{L}/u
const CAPITAL = /^\p{Lu}/u
const WORD = /^\p{L}{2,}[.,:;!?]*$/u

/** Several words, or a word that starts with a capital letter. A choice such as kind="quiet" is neither. */
function looksLikeText(text) {
  const words = text.trim().split(/\s+/)
  return words.some((word) => CAPITAL.test(word)) || words.filter((word) => WORD.test(word)).length > 1
}

/** Attributes that hold names, addresses or drawings, never text. */
const NO_TEXT = new Set(
  `class style id key ref is to href src srcset sizes rel accept allow autocomplete d points transform viewbox
   aria-labelledby aria-describedby aria-controls aria-owns aria-details aria-errormessage aria-flowto include exclude`.split(
    /\s+/,
  ),
)
const holdsNoText = (name) => NO_TEXT.has(name.toLowerCase()) || /^data-|-class$/.test(name)

/** Attributes that are always read by the user, also on ordinary elements. */
export const TEXT_ATTRIBUTES = [
  'title',
  'alt',
  'placeholder',
  'label',
  'aria-label',
  'aria-description',
  'aria-placeholder',
  'aria-roledescription',
  'aria-valuetext',
]

/** The fixed parts of everything the expression can become, such as both answers in a ? b : c. */
function textsIn(expression) {
  switch (expression?.type) {
    case 'Literal':
      return typeof expression.value === 'string' ? [expression.value] : []
    case 'TemplateLiteral':
      return [expression.quasis.map(({ value }) => value.cooked).join(' 1 ')]
    case 'ConditionalExpression':
      return [...textsIn(expression.consequent), ...textsIn(expression.alternate)]
    case 'LogicalExpression':
    case 'BinaryExpression':
      return ['||', '??', '&&', '+'].includes(expression.operator)
        ? [...textsIn(expression.left), ...textsIn(expression.right)]
        : []
    default:
      return []
  }
}

/** Drawings have a few elements with capital letters, such as feGaussianBlur and clipPath. */
const DRAWING = /^(fe[A-Z]|(linear|radial)Gradient$|(clip|text)Path$|foreignObject$|animate(Motion|Transform)$)/
const isComponent = ({ rawName }) => (/[A-Z-]/.test(rawName) && !DRAWING.test(rawName)) || rawName === 'component'

export default {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      shown: 'Teksten "{{text}}" står direkte i skærmbilledet. Flyt den til en fil i src/texts/, og hent den derfra.',
      attribute:
        'Teksten "{{text}}" i {{name}} ligner tekst til brugeren. Flyt den til src/texts/. Er det et fast valg, så skriv det som ét ord med lille begyndelsesbogstav.',
    },
  },
  create(context) {
    const reportShown = (node, expression) => {
      const text = textsIn(expression).find((candidate) => LETTER.test(candidate))
      if (text) context.report({ node, messageId: 'shown', data: { text } })
    }
    const checkAttribute = (node, name, texts) => {
      const always = TEXT_ATTRIBUTES.includes(name)
      if (holdsNoText(name) || (!always && !isComponent(node.parent.parent))) return
      const text = texts.find((candidate) => (always ? LETTER.test(candidate) : looksLikeText(candidate)))
      if (text) context.report({ node, messageId: 'attribute', data: { text, name } })
    }
    const template = {
      'VElement > VExpressionContainer': (node) => reportShown(node, node.expression),
      'VAttribute[directive=false]'(node) {
        // Always read by the user: already found by vue/no-bare-strings-in-template.
        if (node.value && !TEXT_ATTRIBUTES.includes(node.key.rawName)) {
          checkAttribute(node, node.key.rawName, [node.value.value])
        }
      },
      'VAttribute[directive=true]'(node) {
        const { name, argument } = node.key
        const expression = node.value?.expression
        if (name.name === 'text') reportShown(node, expression)
        if (name.name === 'bind' && argument?.type === 'VIdentifier') {
          checkAttribute(node, argument.rawName, textsIn(expression))
        }
      },
    }
    return context.sourceCode.parserServices.defineTemplateBodyVisitor?.(template) ?? {}
  },
}
