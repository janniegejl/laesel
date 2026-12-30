// The rules for the code. eslint.config.js uses all of them. eslint.fast.config.js leaves out
// the ones that need type information, so it is quick enough to run after every edit.
import { fileURLToPath } from 'node:url'
import boundaries from 'eslint-plugin-boundaries'
import sonarjs from 'eslint-plugin-sonarjs'
import vue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'
import filePlace from './file-place.js'
import noDanishOutsideTexts from './no-danish-outside-texts.js'
import noFirebaseReexport from './no-firebase-reexport.js'
import noFixedTextInTemplate, { TEXT_ATTRIBUTES } from './no-fixed-text-in-template.js'
import onlyWebKey from './only-web-key.js'
import testsAsAUser from './tests-as-a-user.js'

const root = fileURLToPath(new URL('..', import.meta.url))

/**
 * Written here and not read from .gitignore. Otherwise one more line there would quietly take a
 * file away from the rules. In two parts, as code may not name the private folder.
 */
const NOT_OURS = [
  'dist',
  'dist-e2e',
  'coverage',
  'test-results',
  'playwright-report',
  '.tools',
  '.cache',
  '.emulator-data',
  '.superpowers',
  ['pri', 'vat'].join(''),
  // Free of rules: drawn quickly, never in a build, and refused by scripts/checks/sketches.mjs on the way to main.
  'src/sketches',
  // Broken on purpose.
  'tests/fixtures/violations',
].map((folder) => `${folder}/`)

const allCode = ['**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,vue}']
const app = ['src/**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,vue}']

/** Each layer may only import the layers before it. */
const LAYERS = ['atoms', 'molecules', 'organisms', 'templates', 'pages']

const PLAIN_FOLDERS = ['data', 'design', 'logic', 'texts']
/** What components share in Vue, such as the message at the bottom of the page. Without Firebase. */
const SHARED_STATE = 'composables'
const OTHER_FOLDERS = [...PLAIN_FOLDERS, SHARED_STATE]
/** Only with `npm run dev`. A build stops if one of them comes along: scripts/lib/dev-pages.mjs. */
const ONLY_IN_DEV = ['dev', 'sketches']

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
      ...[...OTHER_FOLDERS, ...ONLY_IN_DEV].map((folder) => ({
        type: folder,
        pattern: `src/${folder}`,
        partialMatch: false,
      })),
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
          ...[{ element: { type: [...LAYERS, ...OTHER_FOLDERS] } }, APP_FILE].map((from) => ({
            from,
            disallow: { to: { element: { type: ONLY_IN_DEV } } },
            message: 'Skitser og src/dev/ er kun til "npm run dev". Byg den valgte skitse rigtigt i src/components/.',
          })),
          {
            // Otherwise a file outside the layers could pass a component on to any of them.
            from: { element: { type: OTHER_FOLDERS } },
            disallow: { to: [{ element: { type: LAYERS } }, APP_FILE] },
            message: 'Filer uden for src/components/ må ikke hente komponenter. Kun App.vue og router.ts må.',
          },
          {
            from: { element: { type: ['atoms', 'molecules', ...PLAIN_FOLDERS] } },
            disallow: { to: { element: { type: SHARED_STATE } } },
            message: `Kun organisms, templates og pages må bruge src/${SHARED_STATE}/. Send værdien ind som prop.`,
          },
          {
            from: { element: { type: SHARED_STATE } },
            disallow: { to: { element: { type: ['design', SHARED_STATE] } } },
            message: `Filer i src/${SHARED_STATE}/ må kun hente fra src/logic/, src/data/ og src/texts/.`,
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

const GLOBAL_COMPONENT =
  'En komponent, der er fælles for hele appen, kan bruges uden import, og så ses det ikke, hvis et lag bruger et højere. Importér den der, hvor den bruges.'

const LAZY_PAGE =
  'Importér siden øverst i filen. En fane, der var åben før en ny udgivelse, ville ellers bede om en fil, der er væk. Kun siden med alle komponenter må vente, for den er ikke til brugerne.'

const lazyPages = [
  { selector: 'ImportExpression[source.value!="./components/pages/ComponentGallery.vue"]', message: LAZY_PAGE },
]

const HTML_WRITERS = `/^(${[
  'innerHTML',
  'outerHTML',
  'insertAdjacentHTML',
  'setHTMLUnsafe',
  'parseHTMLUnsafe',
  'createContextualFragment',
  'DOMParser',
  'srcdoc',
].join('|')})$/`

const appSyntax = [
  { selector: 'ImportExpression[source.type!="Literal"]', message: DYNAMIC_IMPORT },
  { selector: 'MemberExpression[object.type="MetaProperty"][property.name=/^glob/]', message: DYNAMIC_IMPORT },
  { selector: 'MemberExpression[object.type="MetaProperty"][computed=true]', message: DYNAMIC_IMPORT },
  { selector: `Identifier[name=${HTML_WRITERS}]`, message: RAW_HTML },
  { selector: `Literal[value=${HTML_WRITERS}]`, message: RAW_HTML },
  { selector: 'MemberExpression[object.name="document"][property.name=/^write(ln)?$/]', message: RAW_HTML },
  { selector: 'MemberExpression[object.property.name="document"][property.name=/^write(ln)?$/]', message: RAW_HTML },
  { selector: 'CallExpression[callee.property.name="component"]', message: GLOBAL_COMPONENT },
  { selector: 'CallExpression[callee.property.value="component"]', message: GLOBAL_COMPONENT },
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
    // Without lang="ts" nothing in the file has its types checked.
    'vue/block-lang': [
      'error',
      { script: { lang: 'ts' }, template: { allowNoLang: true }, style: { allowNoLang: true } },
    ],
    'vue/no-undef-components': 'error',
    'vue/no-bare-strings-in-template': [
      'error',
      {
        attributes: { '/.+/': TEXT_ATTRIBUTES },
        directives: ['v-text'],
        // Digits and symbols, such as (3/5) or ★, are the same in every language.
        allowlist: ['/\\P{L}+/u'],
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
    'no-eval': 'error',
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

const NO_JAVASCRIPT = 'JavaScript får ikke kontrolleret sine typer. Skriv filen som .ts.'
const VUE_PLACE = 'Komponenter ligger i src/components/, så reglerne for lagene gælder. Flyt filen dertil.'

const ownRules = [
  {
    files: allCode,
    plugins: {
      laesel: {
        rules: {
          'file-place': filePlace,
          'no-danish-outside-texts': noDanishOutsideTexts,
          'no-firebase-reexport': noFirebaseReexport,
          'no-fixed-text-in-template': noFixedTextInTemplate,
          'only-web-key': onlyWebKey,
          'tests-as-a-user': testsAsAUser,
        },
      },
    },
    rules: { 'laesel/no-danish-outside-texts': ['error', { strings: false }] },
  },
  {
    files: app,
    // The old copy format has Danish values. They are data, and only this file may hold them.
    ignores: ['src/texts/**', 'src/data/copyFormatValues.ts'],
    rules: { 'laesel/no-danish-outside-texts': ['error', { strings: true }] },
  },
  { files: ['src/**/*.vue'], rules: { 'laesel/no-fixed-text-in-template': 'error' } },
  {
    files: ['src/**/*.{js,mjs,cjs,jsx}'],
    rules: { 'laesel/file-place': ['error', { message: NO_JAVASCRIPT }] },
  },
  {
    files: ['src/**/*.vue'],
    ignores: ['src/components/**', 'src/dev/**', 'src/App.vue'],
    rules: { 'laesel/file-place': ['error', { message: VUE_PLACE }] },
  },
  { files: ['src/data/**'], rules: { 'laesel/no-firebase-reexport': 'error' } },
  {
    files: ['src/data/firebaseConfig.ts'],
    rules: { 'sonarjs/no-hardcoded-secrets': 'off', 'laesel/only-web-key': 'error' },
  },
  {
    files: ['tests/components/**', 'tests/composables/**', 'tests/browser/**'],
    // The one place that knows how the pages are built, so the tests need not.
    ignores: ['tests/components/user.ts'],
    rules: { 'laesel/tests-as-a-user': 'error' },
  },
  // The practice login only exists in the local emulator.
  { files: ['scripts/seed.mjs'], rules: { 'sonarjs/no-hardcoded-passwords': 'off' } },
]

/** const { id, ...rest } = book is how a value is left out. */
const unusedVariables = {
  files: allCode,
  rules: { '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }] },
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
  files: ['**/*.vue', 'src/main.ts', 'src/router.ts', 'src/dev/**', 'tests/**'],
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
    { ignores: NOT_OURS },
    ...typescriptRules.map((config) => ({ ...config, files: config.files ?? allCode })),
    { files: allCode, plugins: { sonarjs }, rules: sonarjs.configs.recommended.rules },
    ...vue.configs['flat/recommended'],
    language(typed),
    { files: allCode, rules: typed ? typescriptChoices : {} },
    unusedVariables,
    likelyMistakes,
    readableCode,
    vueRules,
    architecture,
    onlyInData,
    ...ownRules,
    { files: app, rules: { 'no-restricted-syntax': ['error', ...appSyntax, ...firebaseSyntax] } },
    {
      files: ['src/router.ts'],
      rules: { 'no-restricted-syntax': ['error', ...appSyntax, ...firebaseSyntax, ...lazyPages] },
    },
    // It opens the sketch that stands in the address.
    { files: ['src/dev/showSketches.ts'], rules: { 'no-restricted-syntax': 'off' } },
    // The practice login and its books stand in scripts/, where the emulator gets them from.
    { files: ['src/dev/**'], rules: { 'boundaries/no-unknown-dependencies': 'off' } },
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
