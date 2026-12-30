// Every step of the check program. A step returns { findings, notes, tests, skipped } and is only green
// when it ran to the end and found nothing. Whatever could not run is a finding. `skipped` is for a step
// that was green before with exactly the same files.
import { EMULATOR_TESTS, browser, build, format, lint, scripts, tests, types } from './code-steps.mjs'
import {
  lockFile,
  secretsInFiles,
  secretsInHistory,
  vulnerabilities,
  workflowSecurity,
  workflowSyntax,
} from './safety-steps.mjs'
import { root } from './step-tools.mjs'

/** A module in scripts/checks/. It is loaded here, so an error in it only turns its own step red. */
const module = (name) => async () => {
  const { run } = await import(`../checks/${name}.mjs`)
  const findings = await run({ root })
  if (!Array.isArray(findings) || findings.some((found) => typeof found?.message !== 'string')) {
    throw new Error(`scripts/checks/${name}.mjs svarede ikke med en liste over fund.`)
  }
  return { findings }
}

/**
 * weight: roughly how many processor cores the step keeps busy.
 * needs: steps that must be green first. They run even when only this one is asked for.
 * after: the same, but only when they run anyway.
 * folders: what the step looks at. See NOT_CREATED_YET in step-tools.mjs.
 */
export const STEPS = [
  { name: 'types', label: 'Typer', quick: true, run: types },
  {
    name: 'tests',
    label: 'Tests',
    quick: true,
    weight: 3,
    folders: ['src/data', 'src/logic', ...EMULATOR_TESTS],
    partly: true,
    run: tests,
  },
  { name: 'scripts', label: 'Kontrolprogrammets tests', weight: 3, run: scripts },
  { name: 'ignored-files', label: 'Skjulte filer', quick: true, run: module('ignored-files') },
  { name: 'sketches', label: 'Skitser', run: module('sketches') },
  { name: 'eslint', label: 'Regler for koden', run: lint },
  { name: 'format', label: 'Opsætning af koden', run: format },
  { name: 'build', label: 'Bygning af appen', run: build },
  { name: 'build-output', label: 'Den byggede app', needs: ['build'], run: module('build-output') },
  // The tests use the same emulators.
  { name: 'browser', label: 'Browsertests', weight: 2, after: ['tests'], folders: ['tests/browser'], run: browser },
  {
    name: 'harness',
    label: 'Claudes opsætning',
    folders: ['.claude/rules', '.claude/skills', '.claude/agents'],
    partly: true,
    run: module('harness'),
  },
  { name: 'colors', label: 'Farver', run: module('colors') },
  { name: 'suppressions', label: 'Kontroller slået fra', run: module('suppressions') },
  { name: 'tests-policy', label: 'Regler for tests', run: module('tests-policy') },
  { name: 'public-content', label: 'Privat indhold', run: module('public-content') },
  { name: 'licenses', label: 'Licenser', run: module('licenses') },
  { name: 'no-ai', label: 'Ingen AI i appen', run: module('no-ai') },
  { name: 'gitleaks-files', label: 'Nøgler i filerne', run: secretsInFiles },
  { name: 'gitleaks-history', label: 'Nøgler i historikken', run: secretsInHistory },
  { name: 'osv-scanner', label: 'Sikkerhedshuller', run: vulnerabilities },
  { name: 'actionlint', label: 'Workflows', folders: ['.github/workflows'], run: workflowSyntax },
  { name: 'zizmor', label: 'Workflows, sikkerhed', folders: ['.github/workflows'], run: workflowSecurity },
  {
    name: 'workflow-locks',
    label: 'Låsene i workflows',
    folders: ['.github/workflows'],
    run: module('workflow-locks'),
  },
  { name: 'settings-files', label: 'Indstillinger til værktøjerne', run: module('settings-files') },
  { name: 'packages', label: 'Hvor pakkerne kommer fra', run: module('packages') },
  { name: 'npm-ci', label: 'Pakkelisten', run: lockFile },
]
