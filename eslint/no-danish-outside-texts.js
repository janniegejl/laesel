// Code is in English, and Danish text for the user lives in src/texts/.
//
// This is a heuristic. It catches every æ, ø and å, plus a short list of common Danish
// words. Danish text without any of them, such as "Bestil nu", is not noticed in a string.
// (Text in a template is always caught, by vue/no-bare-strings-in-template and no-fixed-text-in-template.)
import { basename } from 'node:path'

const DANISH_LETTERS = /[æøå]/i

// Words that are also English, such as "dig", "gem", "bog" and "dine", are left out.
const DANISH_WORDS = new Set(
  `adgangskode af annuller blev bogen bogreol din dit du ejer eller er fejl findes forfatter fortryd fra
   gemmer gemt har hjem hvad hvem hvis hvor ikke jeg kodeord kunne luk mangler med mig navn og opret
   rediger skal slet som tilbage titel vil videre`.split(/\s+/),
)

// A letter such as å can also be written as two characters, which normalize() joins.
const hasDanishLetter = (text) => DANISH_LETTERS.test(text.normalize('NFC'))

function isDanish(text) {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? []
  return hasDanishLetter(text) || words.some((word) => DANISH_WORDS.has(word))
}

/** File paths in imports are not text for the user. */
const isImportPath = (node) => node.parent?.source === node

function visitors(context, { strings }) {
  const checkName = (node, name) => {
    if (hasDanishLetter(name)) context.report({ node, messageId: 'name', data: { name } })
  }
  const checkText = (node, text) => {
    if (strings && isDanish(text)) context.report({ node, messageId: 'text', data: { text: text.trim() } })
  }
  const script = {
    Identifier: (node) => checkName(node, node.name),
    PrivateIdentifier: (node) => checkName(node, node.name),
    Literal(node) {
      if (typeof node.value === 'string' && !isImportPath(node)) checkText(node, node.value)
    },
    TemplateElement: (node) => checkText(node, node.value.cooked ?? node.value.raw),
  }
  const template = {
    ...script,
    VElement: (node) => checkName(node.startTag, node.rawName),
    // A fixed attribute, such as label="Gem bog".
    'VAttribute[directive=false] > VLiteral': (node) => checkText(node, node.value),
  }
  return { script, template }
}

export default {
  meta: {
    type: 'problem',
    schema: [{ type: 'object', properties: { strings: { type: 'boolean' } }, additionalProperties: false }],
    defaultOptions: [{ strings: true }],
    messages: {
      name: 'Navnet "{{name}}" indeholder æ, ø eller å. Brug et engelsk navn i koden.',
      text: 'Dansk tekst i koden: "{{text}}". Flyt teksten til en fil i src/texts/, og hent den derfra.',
      file: 'Filnavnet "{{name}}" indeholder æ, ø eller å. Brug et engelsk filnavn.',
    },
  },
  create(context) {
    const { script, template } = visitors(context, context.options[0])
    script.Program = (node) => {
      const name = basename(context.filename)
      if (hasDanishLetter(name)) context.report({ node, messageId: 'file', data: { name } })
    }
    const vue = context.sourceCode.parserServices
    return vue.defineTemplateBodyVisitor ? vue.defineTemplateBodyVisitor(template, script) : script
  },
}
