// Runs the project's checks. Exit code 0 means that everything ran and found nothing.
// node scripts/check.mjs [--quick | --all] [--only=a,b | --part=a] [--json]
// The tests of the check program itself are skipped when nothing they depend on has changed since they
// were green. --all runs them anyway, and GitHub always uses it, with one job for each part in parts.mjs.
import { existsSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { fingerprint, removeProof, writeProof } from './lib/fingerprint.mjs'
import { PARTS } from './lib/parts.mjs'
import { killAll } from './lib/run-command.mjs'
import { schedule } from './lib/schedule.mjs'
import { NOT_CREATED_YET, isNotCreatedYet, isRollback } from './lib/step-tools.mjs'
import { STEPS } from './lib/steps.mjs'
import { projectRoot } from './lib/tools.mjs'

const BUDGETS = {
  quick: { name: 'den hurtige kontrol', seconds: 10 },
  // What the owner waits for before work is handed over.
  full: { name: 'den almindelige kontrol', seconds: 90 },
  all: { name: 'alle eller udvalgte kontroller', seconds: 180 },
}
const MAX_SHOWN = 20

const GREEN = 'grøn'
const RED = 'rød'
const NOT_RELEVANT = 'ikke relevant endnu'
const SKIPPED = 'sprunget over'

class Stop extends Error {}

function readArguments(args) {
  const options = { quick: false, all: false, json: false, only: undefined, part: undefined }
  for (const arg of args) {
    if (arg === '--quick') options.quick = true
    else if (arg === '--all') options.all = true
    else if (arg === '--json') options.json = true
    else if (arg.startsWith('--only=')) options.only = arg.slice('--only='.length).split(',')
    else if (arg.startsWith('--part=')) options.part = arg.slice('--part='.length)
    else throw new Stop(`Ukendt valg: ${arg}. Brug --quick, --all, --only=navn,navn, --part=navn eller --json.`)
  }
  if (options.quick && options.all) throw new Stop('Ukendt valg: --quick og --all kan ikke bruges sammen.')
  if (options.only && options.part !== undefined)
    throw new Stop('Ukendt valg: --only og --part kan ikke bruges sammen.')
  return options
}

const isUnknownPart = (part) => part !== undefined && !Object.keys(PARTS).includes(part)

/** The chosen steps and everything they need. */
function chooseSteps({ quick, only, part }) {
  const available = quick ? STEPS.filter((step) => step.quick) : STEPS
  if (isUnknownPart(part)) {
    throw new Stop(`Ukendt del: "${part}". Vælg mellem ${Object.keys(PARTS).join(', ')}.`)
  }
  const named = only ?? PARTS[part]
  if (!named) return available
  const names = available.map((step) => step.name)
  const unknown = named.filter((name) => !names.includes(name))
  if (unknown.length > 0) throw new Stop(`Ukendt kontrol: "${unknown.join(', ')}". Vælg mellem ${names.join(', ')}.`)
  const wanted = new Set(named)
  // Needs always stand earlier in the list, so going backwards finds them all.
  for (const step of available.toReversed()) {
    if (wanted.has(step.name)) step.needs?.forEach((name) => wanted.add(name))
  }
  return available.filter((step) => wanted.has(step.name))
}

/** Compares the step's folders with the list of folders that are not created yet. */
function checkFolders({ folders = [] }) {
  const missing = folders.filter((folder) => !existsSync(join(projectRoot, folder)))
  const lost = missing.filter((folder) => !NOT_CREATED_YET.includes(folder))
  const arrived = folders.filter((folder) => !missing.includes(folder) && NOT_CREATED_YET.includes(folder))
  return [
    ...lost.map((folder) => ({
      file: folder,
      message: 'Mappen mangler, så intet i den bliver kontrolleret. Hent den tilbage fra Git.',
    })),
    ...arrived.map((folder) => ({
      file: 'scripts/lib/step-tools.mjs',
      message: `${folder}/ findes nu. Fjern den fra listen NOT_CREATED_YET, så det opdages, hvis den forsvinder.`,
    })),
  ]
}

async function runStep(step, results, context) {
  const started = performance.now()
  const outcome = await findProblems(step, results, context)
  return {
    name: step.name,
    label: step.label,
    seconds: (performance.now() - started) / 1000,
    notes: [],
    tests: [],
    ...outcome,
  }
}

async function findProblems(step, results, context) {
  const red = [...(step.needs ?? []), ...(step.after ?? [])].find((name) => results.get(name)?.status === RED)
  if (red) return { status: RED, findings: [{ message: `Kunne ikke køre, fordi "${red}" er rød. Ret den først.` }] }

  const folderFindings = checkFolders(step)
  if (folderFindings.length > 0) return { status: RED, findings: folderFindings }
  if (!step.partly && step.folders?.every(isNotCreatedYet)) return { status: NOT_RELEVANT, findings: [] }

  try {
    const { findings, notes = [], tests = [], skipped = false } = await step.run(context)
    const green = skipped ? SKIPPED : GREEN
    return { status: findings.length === 0 ? green : RED, findings, notes, tests }
  } catch (error) {
    const message = `Kontrollen gik i stykker, så koden er ikke kontrolleret.\n${error.stack ?? error}`
    return { status: RED, findings: [{ message }] }
  }
}

const namesWith = (steps, status) => steps.filter((step) => step.status === status).map((step) => step.name)

const inDanish = (number) => number.toLocaleString('da-DK', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function printFinding({ file, line, message }) {
  const place = [file, line].filter(Boolean).join(':')
  const lines = message.split('\n').join('\n      ')
  console.log(place ? `    ${place}\n      ${lines}` : `    ${lines}`)
}

function printStep({ name, label, status, seconds, findings, notes }) {
  const time = status === NOT_RELEVANT ? '' : ` (${inDanish(seconds)} s)`
  console.log(`${status === RED ? 'X' : ' '} ${label} [${name}]: ${status}${time}`)
  findings.slice(0, MAX_SHOWN).forEach(printFinding)
  if (findings.length > MAX_SHOWN) console.log(`    ... og ${findings.length - MAX_SHOWN} mere.`)
  notes.forEach((note) => console.log(`    Bemærk: ${note}`))
}

const nameOf = ({ isPart, mode }) => {
  if (isPart) return ['De valgte kontroller', 'GRØNNE', 'RØDE']
  return [mode === 'quick' ? 'Den hurtige kontrol' : 'Kontrollen', 'GRØN', 'RØD']
}

function printReport({ ok, mode, isPart, seconds, budget, steps, slowestTests }) {
  steps.forEach(printStep)
  if (slowestTests.length > 0) {
    console.log('\nLangsomste tests:')
    slowestTests.forEach(({ file, name, ms }) => console.log(`  ${inDanish(ms / 1000)} s  ${name} (${file})`))
  }
  console.log(`\nTid: ${inDanish(seconds)} s. Budget for ${budget.name}: ${budget.seconds} s.`)
  if (seconds > budget.seconds) {
    console.log('ADVARSEL: Kontrollen er langsommere end budgettet. Se de langsomste trin og tests ovenfor.')
  }
  const red = namesWith(steps, RED)
  const [name, green, notGreen] = nameOf({ isPart, mode })
  console.log(ok ? `${name} er ${green}.` : `${name} er ${notGreen}. Ret: ${red.join(', ')}.`)
}

/** Leaves out the full list of tests, which is long and rarely needed. */
const asJson = (report) => JSON.stringify(report, (key, value) => (key === 'tests' ? undefined : value), 2)

async function runChecks({ quick, all, only, part }) {
  const mode = quick ? 'quick' : 'full'
  const isPart = Boolean(only ?? part)
  const budget = BUDGETS[!quick && (all || isPart) ? 'all' : mode]
  const steps = chooseSteps({ quick, only, part })
  const proof = `check-${mode}`
  // Half the machine, so it can still be used for other things meanwhile.
  const limit = Math.max(1, Math.floor(availableParallelism() / 2))

  const started = performance.now()
  if (!isPart) await removeProof(proof)
  const before = isPart ? undefined : await fingerprint()
  // A step that is asked for by name always runs.
  const context = { quick, mayReuse: !all && !isPart, workers: Math.min(2, limit) }
  const results = await schedule(steps, limit, (step, done) => runStep(step, done, context))

  const finished = steps.map((step) => results.get(step.name))
  const ok = finished.length > 0 && finished.every(({ status }) => status !== RED)
  // Code that was edited along the way has not been checked as a whole.
  if (ok && before && before === (await fingerprint())) {
    await writeProof(proof, { fingerprint: before, skipped: namesWith(finished, SKIPPED) })
  }
  const slowestTests = finished
    .flatMap(({ tests }) => tests)
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 5)
  const seconds = (performance.now() - started) / 1000
  return { ok, mode, isPart, seconds, budget, steps: finished, slowestTests }
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    killAll()
    console.error('Kontrollen blev afbrudt og er ikke færdig.')
    process.exit(1)
  })
}

// Only a finished green run counts. A check that ends the program, or never answers, does not.
let isGreen = false
process.on('exit', () => {
  if (!isGreen) process.exitCode = 1
})

try {
  const options = readArguments(process.argv.slice(2))
  // GitHub asks as the newest checks.yml does. A part that came later is no reason to keep users from an old version.
  if (isRollback && isUnknownPart(options.part)) {
    console.log(`Delen "${options.part}" er kommet til efter denne version og springes over i en tilbagerulning.`)
    isGreen = true
  } else {
    const report = await runChecks(options)
    if (options.json) console.log(asJson(report))
    else printReport(report)
    isGreen = report.ok
  }
} catch (error) {
  console.error(error instanceof Stop ? error.message : `Kontrollen gik i stykker og er ikke færdig.\n${error.stack}`)
}
