// The rules for the code. eslint.config.js uses all of them. eslint.fast.config.js leaves out
// the ones that need type information, so it is quick enough to run after every edit.
import { fileURLToPath } from 'node:url'
import boundaries from 'eslint-plugin-boundaries'
import sonarjs from 'eslint-plugin-sonarjs'
import vue from 'eslint-plugin-vue'
import { includeIgnoreFile } from 'eslint/config'
import tseslint from 'typescript-eslint'
import noDanishOutsideTexts from './no-danish-outside-texts.js'

const root = fileURLToPath(new URL('..', import.meta.url))

const allCode = ['**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,vue}']
const app = ['src/**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,vue}']

/** Each layer may only import the layers before it. */
const LAYERS = ['atoms', 'molecules', 'organisms', 'templates', 'pages']

const OTHER_FOLDERS = ['data', 'design', 'logic', 'texts']

/** App.vue, main.ts and router.ts tie everything together, so they may import all of it. */
const APP_FILE = { file: { categories: 'app' } }

const layerPolicies = LAYERS.map((layer, index) => ({
  from: { element: { type: layer } },
  disallow: { to: [{ element: { type: LAYERS.slice(index) } }, APP_FILE] },
  message: `En komponent i ${layer}/ må ${
    index === 0 ? 'ikke hente andre komponenter' : `kun hente komponenter fra ${LAYERS.slice(0, index).join(', ')}`
  }. Flyt koden til et højere lag, eller send indholdet ind som slot eller prop.`,
}))

const architecture = {
  files: app,
  plugins: { boundaries },
  settings: {
    'boundaries/root-path': root,
    'boundaries/elements': [
      ...LAYERS.map((layer) => ({ type: layer, pattern: `src/components/${layer}`, partialMatch: false })),
      ...OTHER_FOLDERS.map((folder) => ({ type: folder, pattern: `src/${folder}`, partialMatch: false })),
    ],
    'boundaries/files': [{ pattern: 'src/*', category: 'app' }],
    'import/resolver': { node: { extensions: ['.ts', '.vue', '.js', '.mjs'] } },
  },
  rules: {
    'boundaries/dependencies': [
      'error',
      {
        default: 'allow',
        // Without this, one atom importing another is not looked at.
        checkInternals: true,
        policies: [
          ...layerPolicies,
          {
            // Otherwise a file outside the layers could pass a component on to any of them.
            from: { element: { type: OTHER_FOLDERS } },
            disallow: { to: [{ element: { type: LAYERS } }, APP_FILE] },
            message: 'Filer uden for src/components/ må ikke hente komponenter. Kun App.vue og router.ts må.',
          },
        ],
      },
    ],
    // An import that cannot be found cannot be checked either, and neither can a file in a new folder.
    'boundaries/no-unknown-dependencies': 'error',
    'boundaries/no-unknown-files': 'error',
  },
}

const DYNAMIC_IMPORT = 'Skriv filens navn direkte i import(), så kontrollerne kan se, hvad der hentes.'
const RAW_HTML = 'Rå HTML kan køre fremmed kode i browseren. Vis indholdet som tekst eller med en komponent.'
const FIREBASE = 'Firebase må kun bruges i src/data/. Lav en funktion der, og brug den her.'

const onlyInData = {
  files: app,
  ignores: ['src/data/**'],
  rules: {
    'no-restricted-imports': [
      'error',
      { patterns: [{ regex: '(^|node_modules/)@?firebase(/|$)', caseSensitive: false, message: FIREBASE }] },
    ],
  },
}

// no-restricted-imports does not look at import() or at types written as import('...').
const firebasePath = '/(^|node_modules\\u002F)@?firebase(\\u002F|$)/i'
const firebaseSyntax = [
  { selector: `ImportExpression > Literal[value=${firebasePath}]`, message: FIREBASE },
  { selector: `TSImportType Literal[value=${firebasePath}]`, message: FIREBASE },
]

const appSyntax = [
  { selector: 'ImportExpression[source.type!="Literal"]', message: DYNAMIC_IMPORT },
  { selector: 'MemberExpression[object.type="MetaProperty"][property.name=/^glob/]', message: DYNAMIC_IMPORT },
  { selector: 'MemberExpression[object.type="MetaProperty"][computed=true]', message: DYNAMIC_IMPORT },
  { selector: 'Identifier[name=/^(innerHTML|outerHTML|insertAdjacentHTML|setHTMLUnsafe|srcdoc)$/]', message: RAW_HTML },
  { selector: 'Literal[value=/^(innerHTML|outerHTML|insertAdjacentHTML|setHTMLUnsafe|srcdoc)$/]', message: RAW_HTML },
]

const templateSyntax = [
  ...appSyntax,
  {
    selector: 'VAttribute[directive=true] > VDirectiveKey[argument.name=/^(innerhtml|outerhtml|srcdoc)$/i]',
    message: RAW_HTML,
  },
  { selector: 'VAttribute[directive=false][key.name=/^(innerhtml|outerhtml|srcdoc)$/i]', message: RAW_HTML },
]

const vueRules = {
  files: ['**/*.vue'],
  rules: {
    'vue/no-v-html': 'error',
    'vue/no-bare-strings-in-template': [
      'error',
      {
        attributes: {
          '/.+/': [
            'title',
            'alt',
            'placeholder',
            'label',
            '/^aria-(label|description|placeholder|roledescription|valuetext)$/',
          ],
        },
        directives: ['v-text'],
      },
    ],
    // Prettier decides the layout.
    'vue/html-self-closing': 'off',
    'vue/html-indent': 'off',
    'vue/max-attributes-per-line': 'off',
    'vue/singleline-html-element-content-newline': 'off',
    'vue/multiline-html-element-content-newline': 'off',
    'vue/html-closing-bracket-newline': 'off',
  },
}

/** On top of sonarjs, which measures how hard a function is to follow. Moderate limits: they catch tangled code and leave ordinary code alone. */
const readableCode = {
  files: allCode,
  rules: {
    'max-depth': ['error', 3],
    'max-params': ['error', 4],
    'max-nested-callbacks': ['error', 4],
    'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
    eqeqeq: 'error',
    'no-else-return': 'error',
    'no-lonely-if': 'error',
    'no-unneeded-ternary': 'error',
    'no-useless-return': 'error',
    'no-var': 'error',
    'prefer-const': 'error',
  },
}

/** Mistakes that neither sonarjs nor typescript-eslint reports. */
const likelyMistakes = {
  files: allCode,
  rules: {
    'for-direction': 'error',
    'no-async-promise-executor': 'error',
    'no-case-declarations': 'error',
    'no-class-assign': 'error',
    'no-compare-neg-zero': 'error',
    'no-cond-assign': 'error',
    'no-const-assign': 'error',
    'no-constant-binary-expression': 'error',
    'no-constant-condition': 'error',
    'no-constructor-return': 'error',
    'no-debugger': 'error',
    'no-dupe-args': 'error',
    'no-dupe-class-members': 'error',
    'no-dupe-keys': 'error',
    'no-duplicate-case': 'error',
    'no-empty': 'error',
    'no-empty-pattern': 'error',
    'no-ex-assign': 'error',
    'no-extra-boolean-cast': 'error',
    'no-func-assign': 'error',
    'no-global-assign': 'error',
    'no-import-assign': 'error',
    'no-irregular-whitespace': 'error',
    'no-loss-of-precision': 'error',
    'no-promise-executor-return': 'error',
    'no-prototype-builtins': 'error',
    'no-return-assign': 'error',
    'no-script-url': 'error',
    'no-self-assign': 'error',
    'no-sequences': 'error',
    'no-shadow-restricted-names': 'error',
    'no-sparse-arrays': 'error',
    'no-template-curly-in-string': 'error',
    'no-unexpected-multiline': 'error',
    'no-unmodified-loop-condition': 'error',
    'no-unreachable': 'error',
    'no-unreachable-loop': 'error',
    'no-unsafe-finally': 'error',
    'no-unsafe-negation': 'error',
    'no-unsafe-optional-chaining': 'error',
    'no-unused-labels': 'error',
    'no-useless-assignment': 'error',
    'no-useless-backreference': 'error',
    'no-useless-concat': 'error',
    'no-useless-escape': 'error',
    'no-with': 'error',
    'use-isnan': 'error',
    'valid-typeof': 'error',
  },
}

const typescriptChoices = {
  '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
  '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
}

/** These only object to the list of feature switches being empty. Remove this with the first switch. */
const noFeatureSwitchesYet = {
  files: ['src/data/environment.ts'],
  rules: {
    '@typescript-eslint/no-generated-empty-object-type': 'off',
    '@typescript-eslint/no-unsafe-never': 'off',
    'sonarjs/redundant-type-aliases': 'off',
  },
}

const switchOff = (names) => Object.fromEntries(names.map((name) => [`@typescript-eslint/${name}`, 'off']))

/** Only vue-tsc understands what a .vue file exports. Here it counts as unknown. */
const importsVueFiles = {
  files: ['**/*.vue', 'src/main.ts', 'src/router.ts', 'tests/**'],
  rules: switchOff(['no-unsafe-argument', 'no-unsafe-assignment']),
}

const withoutUnknownValues = switchOff(['no-unsafe-call', 'no-unsafe-member-access', 'no-unsafe-return'])

/** Plain JavaScript has no declared types, so rules that ask for them have nothing to go by. */
const plainJavaScript = {
  ...withoutUnknownValues,
  ...switchOff([
    'no-unsafe-argument',
    'no-unsafe-assignment',
    'no-unnecessary-condition',
    'restrict-plus-operands',
    'restrict-template-expressions',
  ]),
}

const nodeGlobals = Object.fromEntries(
  ['AbortSignal', 'Buffer', 'URL', 'clearTimeout', 'console', 'fetch', 'performance', 'process', 'setTimeout'].map(
    (name) => [name, 'readonly'],
  ),
)

function language(typed) {
  return {
    files: allCode,
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: ['.vue'],
        ...(typed && { project: ['tsconfig.app.json', 'tsconfig.node.json'], tsconfigRootDir: root }),
      },
    },
    // Rules are changed here, where it is visible, and never inside a file.
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'off' },
  }
}

export function createConfig({ typed }) {
  const typescriptRules = typed ? tseslint.configs.strictTypeChecked : tseslint.configs.strict
  return [
    includeIgnoreFile(fileURLToPath(new URL('../.gitignore', import.meta.url))),
    { ignores: ['tests/fixtures/violations/'] },
    ...typescriptRules.map((config) => ({ ...config, files: config.files ?? allCode })),
    { files: allCode, plugins: { sonarjs }, rules: sonarjs.configs.recommended.rules },
    ...vue.configs['flat/recommended'],
    language(typed),
    { files: allCode, rules: typed ? typescriptChoices : {} },
    likelyMistakes,
    readableCode,
    vueRules,
    architecture,
    onlyInData,
    {
      files: allCode,
      plugins: { laesel: { rules: { 'no-danish-outside-texts': noDanishOutsideTexts } } },
      rules: { 'laesel/no-danish-outside-texts': ['error', { strings: false }] },
    },
    {
      files: app,
      ignores: ['src/texts/**'],
      rules: { 'laesel/no-danish-outside-texts': ['error', { strings: true }] },
    },
    { files: app, rules: { 'no-restricted-syntax': ['error', ...appSyntax, ...firebaseSyntax] } },
    { files: ['src/data/**'], rules: { 'no-restricted-syntax': ['error', ...appSyntax] } },
    { files: ['src/**/*.vue'], rules: { 'vue/no-restricted-syntax': ['error', ...templateSyntax] } },
    { files: ['**/*.{js,mjs,cjs,jsx}'], rules: plainJavaScript },
    // defineProps and the like are explained by vue-tsc only, so every component would be reported.
    { files: ['**/*.vue'], rules: withoutUnknownValues },
    importsVueFiles,
    noFeatureSwitchesYet,
    // git, gh and npm are installed differently on each machine, so they are found through PATH.
    { files: ['scripts/**', 'tests/**'], rules: { 'sonarjs/no-os-command-from-path': 'off' } },
    // A describe block is one long function by nature.
    { files: ['tests/**'], rules: { 'max-lines-per-function': 'off' } },
    { files: ['**/*.{js,mjs,cjs}'], languageOptions: { globals: nodeGlobals }, rules: { 'no-undef': 'error' } },
  ]
}
