// The steps that use the pinned tools in .tools/: secrets, known security holes and workflows.
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, sep } from 'node:path'
import { git, listAllFiles, readContent } from './files.mjs'
import { runCommand } from './run-command.mjs'
import { failed, root, withTemporaryFolder } from './step-tools.mjs'
import { isInstalled, toolPath } from './tools.mjs'

/** Runs one of the pinned tools, or explains that it is missing. */
async function runTool(name, args, { toolsFolder, ...options } = {}) {
  const where = toolsFolder === undefined ? {} : { target: toolsFolder }
  if (!isInstalled(name, where)) {
    throw new Error(`Værktøjet ${name} mangler eller har en forkert version. Kør: npm run setup`)
  }
  return runCommand(toolPath(name, where), args, { cwd: root, ...options })
}

const LEAKS_FOUND = 3

/**
 * Runs gitleaks on a folder or a history with the project's rules. The commit hook uses it too, where
 * the project may be a linked worktree that has no tools of its own.
 */
export async function searchForSecrets(command, target, reportFolder, { project = root, toolsFolder } = {}) {
  if (existsSync(join(project, '.gitleaksignore'))) {
    return [{ file: '.gitleaksignore', message: 'Filen skjuler fundne nøgler for kontrollen. Slet den.' }]
  }
  const report = join(reportFolder, 'secrets.json')
  const options = ['--no-banner', '--redact', '--ignore-gitleaks-allow', `--exit-code=${LEAKS_FOUND}`]
  const output = ['--report-format=json', `--report-path=${report}`]
  const config = `--config=${join(project, '.gitleaks.toml')}`
  const result = await runTool('gitleaks', [command, config, ...options, ...output, target], { toolsFolder })
  if (result.ok) return []
  if (result.problem || result.code !== LEAKS_FOUND)
    return [{ ...failed('.gitleaks.toml', 'Gitleaks kunne ikke køre.', result), broken: true }]
  return JSON.parse(await readFile(report, 'utf8')).map(({ File, StartLine, RuleID, Commit }) => ({
    file: File,
    line: StartLine,
    message: Commit
      ? `Ligner en hemmelig nøgle (${RuleID}) i commit ${Commit.slice(0, 8)}. Luk nøglen der, hvor den er lavet. Spørg, før historikken ændres.`
      : `Ligner en hemmelig nøgle (${RuleID}). Fjern den fra filen, og luk den der, hvor den er lavet.`,
  }))
}

/** Looks at copies of the files Git knows, so ignored folders such as privat are left alone. */
export const secretsInFiles = () =>
  withTemporaryFolder(async (folder) => {
    const copies = join(folder, 'files')
    for (const file of await listAllFiles(root)) {
      await mkdir(dirname(join(copies, file)), { recursive: true })
      await writeFile(join(copies, file), await readContent(root, file))
    }
    const findings = await searchForSecrets('dir', copies, folder)
    const prefix = `${copies}${sep}`
    return { findings: findings.map((found) => ({ ...found, file: found.file.replace(prefix, '') })) }
  })

export const secretsInHistory = () =>
  withTemporaryFolder(async (folder) => {
    if ((await git(root, 'rev-parse', '--is-shallow-repository')).trim() !== 'false') {
      throw new Error(
        'Kun en del af historikken er hentet, så resten kan ikke kontrolleres. Kør: git fetch --unshallow',
      )
    }
    return { findings: await searchForSecrets('git', root, folder) }
  })

export async function vulnerabilities() {
  const lockFile = 'package-lock.json'
  const args = ['scan', 'source', '--config=osv-scanner.toml', `--lockfile=${lockFile}`, '--format=json']
  const result = await runTool('osv-scanner', args)
  // 0 is no known holes and 1 is some. Other codes mean that it got no answer.
  if (result.problem || result.code > 1) {
    const message =
      'Pakkerne kunne ikke slås op i listen over kendte sikkerhedshuller. Tjek internetforbindelsen, og prøv igen.'
    return { findings: [failed(lockFile, message, result)] }
  }
  const found = JSON.parse(result.stdout).results.flatMap(({ packages }) => packages.flatMap(readVulnerabilities))
  if (result.code === 1 && found.length === 0) throw new Error('osv-scanner meldte huller, men viste ingen.')
  return {
    findings: found.filter(({ serious }) => serious).map(({ message }) => ({ file: lockFile, message })),
    notes: found.filter(({ serious }) => !serious).map(({ message }) => message),
  }
}

function readVulnerabilities({ package: { name, version }, groups, vulnerabilities: details }) {
  return groups.map(({ ids, max_severity: score }) => {
    const labels = details.filter(({ id }) => ids.includes(id)).map((detail) => detail.database_specific?.severity)
    const isMild = labels.every((label) => label === undefined || ['LOW', 'MODERATE'].includes(label))
    const isKnown = Number(score) > 0 || labels.some(Boolean)
    const serious = !isKnown || Number(score) >= 7 || !isMild
    const severity = isKnown ? `alvor ${score || labels.join('/')}` : 'ukendt alvor'
    const advice = serious ? ' Opdatér pakken til en version uden hullet.' : ''
    return { serious, message: `${name} ${version}: kendt sikkerhedshul ${ids.join(', ')} (${severity}).${advice}` }
  })
}

export async function workflowSyntax() {
  const folder = '.github/workflows'
  const files = (await readdir(join(root, folder)))
    .filter((name) => /\.ya?ml$/.test(name))
    .map((name) => `${folder}/${name}`)
  if (files.length === 0) throw new Error(`Der er ingen workflows i ${folder}.`)
  // The two extra programs are only on some machines, so they would give different answers.
  const result = await runTool('actionlint', ['-oneline', '-no-color', '-shellcheck=', '-pyflakes=', ...files])
  const findings = [...result.stdout.matchAll(/^(.+?):(\d+):\d+: (.+)$/gm)].map(([, file, line, message]) => ({
    file,
    line: Number(line),
    message: `Fejl i workflow: ${message}`,
  }))
  if (!result.ok && findings.length === 0) findings.push(failed(folder, 'Actionlint kunne ikke køre.', result))
  return { findings }
}

export async function workflowSecurity() {
  const args = ['--offline', '--no-ignores', '--strict-collection', '--no-progress', '--color=never', '.github']
  const result = await runTool('zizmor', args)
  return { findings: result.ok ? [] : [{ file: '.github', message: `Zizmor melder:\n${lastWordsOf(result)}` }] }
}

const lastWordsOf = ({ problem, stdout, stderr }) => [problem, stdout.trim(), stderr.trim()].filter(Boolean).join('\n')

export async function lockFile() {
  const args = ['ci', '--dry-run', '--ignore-scripts', '--no-audit', '--no-fund']
  const result = await runCommand('npm', args, { cwd: root })
  const message = 'package.json og package-lock.json passer ikke sammen. Kør: npm install'
  return { findings: result.ok ? [] : [failed('package-lock.json', message, result)] }
}
