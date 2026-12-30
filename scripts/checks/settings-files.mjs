// The tools that check the code each have one settings file, which is protected. Many of them also look for other
// names and in other folders, so a second file could switch a rule off without anybody seeing it.
import { basename } from 'node:path'
import { listFiles } from '../lib/files.mjs'

const KNOWN = new Set([
  '.gitleaks.toml',
  '.npmrc',
  '.prettierignore',
  '.prettierrc.json',
  'eslint.config.js',
  'eslint.fast.config.js',
  'osv-scanner.toml',
  'package.json',
  'package-lock.json',
  'playwright.config.ts',
  'sonar-project.properties',
  'tsconfig.app.json',
  'tsconfig.base.json',
  'tsconfig.json',
  'tsconfig.node.json',
  'vite.config.ts',
  'vitest.config.ts',
  '.github/codeql.yml',
  '.github/zizmor.yml',
  // Only for the deploy: see packages.mjs.
  'scripts/firebase-tools/.npmrc',
  'scripts/firebase-tools/package.json',
  'scripts/firebase-tools/package-lock.json',
])

const SETTINGS = [
  // Such as eslint.config.mjs, vitest.workspace.ts and playwright-ct.config.ts.
  /^(?:eslint|vite|vitest|playwright|prettier|postcss|babel)\b.*\.(?:config|workspace|projects)\.\w+$/,
  /^(?:eslint|vite|vitest|playwright|prettier|postcss|babel)\.(?:config|workspace|projects)\.\w+$/,
  /^\.(?:eslint|prettier|postcss|babel|swc|browserslist|nyc|c8|firebase)rc(?:\.\w+)?$/,
  /^\.(?:eslintignore|prettierignore|gitleaksignore|editorconfig|browserslistrc|npmrc|gitleaks\.toml)$/,
  /^[jt]sconfig\b.*\.json$/,
  /^package(?:-lock)?\.(?:json5?|ya?ml)$|^npm-shrinkwrap\.json$/,
  /^(?:osv-scanner\.toml|sonar-project\.properties|\.sonarlint|(?:codeql|zizmor|actionlint)\.ya?ml)$/,
]

export async function run({ root }) {
  return (await listFiles(root))
    .filter((file) => !KNOWN.has(file) && SETTINGS.some((pattern) => pattern.test(basename(file).toLowerCase())))
    .map((file) => ({
      file,
      message: 'Et værktøj kan bruge filen i stedet for de godkendte indstillinger. Slet den, og ret i filen i roden.',
    }))
}
