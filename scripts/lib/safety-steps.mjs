// The steps that use the pinned tools in .tools/: secrets, known security holes and workflows.
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, extname, join, relative } from 'node:path'
import { LOCK_FILES } from '../checks/public-content.mjs'
import { git, listAllFiles, readContent } from './files.mjs'
import { runCommand } from './run-command.mjs'
import { failed, isRollback, root, withTemporaryFolder } from './step-tools.mjs'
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
 * Runs gitleaks on a folder or a history with the project's rules. The Git hooks may run in a linked
 * worktree, which has no tools of its own.
 */
async function searchForSecrets(command, target, reportFolder, { project = root, toolsFolder } = {}) {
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

// gitleaks does not say that it passes over a file. It does so when the name holds the ending of a packed
// file anywhere (x.browser.ts holds ".br"), when the name is on its own list (images, package-lock.json),
// and when the content begins like a binary or packed file. So every file is also copied under a number,
// with an empty line in front: then neither the name nor the first bytes tell what it is.
// Names of packed files. The content tells most of them too, but not all, such as Brotli.
const ARCHIVE_NAMES = new Set(
  'zip jar war ear apk ipa whl nupkg gz tgz tar bz2 tbz tbz2 xz txz 7z rar zst tzst lz4 br sz cab dmg'
    .split(' ')
    .map((ending) => `.${ending}`),
)
// How packed files begin: zip, gzip, xz, 7-Zip, rar, zstd, lz4 and cab. Nothing can look for keys
// inside them.
const ARCHIVE_STARTS = [
  '504b0304',
  '504b0506',
  '1f8b',
  'fd377a585a00',
  '377abcaf271c',
  '526172211a07',
  '28b52ffd',
  '04224d18',
  '4d5343460000',
].map((hex) => Buffer.from(hex, 'hex'))
// "BZh", the level, and the mark of the first block. Text that only begins with BZh is not packed.
const BZIP2 = /^BZh[1-9]1AY&SY/
// A tar file has its mark a bit further in. There are two kinds, and "gustar " in a text is neither.
const TAR_MARKS = ['ustar\0', 'ustar  \0'].map((mark) => Buffer.from(mark))
const TAR_MARK_AT = 257
const ARCHIVE =
  'Det er en pakket fil, som ikke kan kontrolleres for nøgler. Gem indholdet upakket, eller lad filen være ude af Git.'
// A few of gitleaks' rules only look in files of these kinds.
const KINDS_WITH_RULES = new Set(['.yaml', '.yml', '.tf', '.hcl'])
// The one file where .gitleaks.toml allows a key, which it knows by this path.
const WEB_KEY_FILE = 'src/data/firebaseConfig.ts'

const startsWith = (content, start, at = 0) => content.subarray(at, at + start.length).equals(start)

const isArchive = (file, content) =>
  ARCHIVE_NAMES.has(extname(file).toLowerCase()) ||
  ARCHIVE_STARTS.some((start) => startsWith(content, start)) ||
  BZIP2.test(content.subarray(0, 10).toString('latin1')) ||
  TAR_MARKS.some((mark) => startsWith(content, mark, TAR_MARK_AT))

/** False when the folder cannot hold the name, as for two names that differ only in case on a Mac. */
async function writeNew(path, content) {
  try {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, content, { flag: 'wx' })
    return true
  } catch (error) {
    if (['EEXIST', 'ENOTDIR', 'EISDIR', 'ENAMETOOLONG'].includes(error.code)) return false
    throw error
  }
}

/** Puts both copies of every file in `scan`, and tells which file each copy is of. */
async function copyForSearch(entries, scan) {
  const copies = new Map()
  for (const [index, { file, content }] of entries.entries()) {
    const named = join(scan, 'files', file)
    if (await writeNew(named, content)) copies.set(named, { file, added: 0 })
    const kind = extname(file).toLowerCase()
    const numbered = `${index}${KINDS_WITH_RULES.has(kind) ? kind : '.txt'}`
    // The web key's file keeps its path in both places, so that the exception covers both copies.
    const neutral = join(scan, 'neutral', file === WEB_KEY_FILE ? join('files', file) : numbered)
    await writeNew(neutral, Buffer.concat([Buffer.from('\n'), content]))
    copies.set(neutral, { file, added: 1 })
  }
  return copies
}

/**
 * Looks for keys in these { file, content }, whatever they are called. Used by the full check and by the
 * Git hooks. `folder` is an empty temporary folder.
 */
export async function searchContents(entries, folder, options) {
  const archives = entries.filter(({ file, content }) => isArchive(file, content))
  const scan = join(folder, 'scan')
  await mkdir(scan)
  const copies = await copyForSearch(entries, scan)
  const found = await searchForSecrets('dir', scan, folder, options)
  const findings = found.map((finding) => {
    const copy = copies.get(finding.file)
    return copy ? { ...finding, file: copy.file, line: finding.line - copy.added } : finding
  })
  // Most keys are found in both copies.
  const unique = new Map(findings.map((finding) => [`${finding.file}:${finding.line}:${finding.message}`, finding]))
  return [...archives.map(({ file }) => ({ file, message: ARCHIVE })), ...unique.values()]
}

/** Looks at copies of the files Git knows, so ignored folders such as privat are left alone. */
export const secretsInFiles = () =>
  withTemporaryFolder(async (folder) => {
    const files = await listAllFiles(root)
    const entries = await Promise.all(files.map(async (file) => ({ file, content: await readContent(root, file) })))
    return { findings: await searchContents(entries, folder) }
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

/** A hole that was found after a release must not keep the users on a version that is worse. */
export async function vulnerabilities() {
  const { findings, notes = [] } = await findVulnerabilities()
  if (!isRollback) return { findings, notes }
  return {
    findings: [],
    notes: [...findings.map(({ message }) => `Stopper ikke en tilbagerulning: ${message}`), ...notes],
  }
}

async function findVulnerabilities() {
  const lists = LOCK_FILES.filter((file) => existsSync(join(root, file))).map((file) => `--lockfile=${file}`)
  const args = ['scan', 'source', '--config=osv-scanner.toml', ...lists, '--format=json']
  const result = await runTool('osv-scanner', args)
  // 0 is no known holes and 1 is some. Other codes mean that it got no answer.
  if (result.problem || result.code > 1) {
    const message =
      'Pakkerne kunne ikke slås op i listen over kendte sikkerhedshuller. Tjek internetforbindelsen, og prøv igen.'
    return { findings: [failed(LOCK_FILES[0], message, result)] }
  }
  const all = JSON.parse(result.stdout).results.flatMap(({ source, packages }) =>
    packages.flatMap(readVulnerabilities).map((hole) => ({ ...hole, file: relative(root, source.path) })),
  )
  // The two lists mostly hold the same packages, and each hole is shown once.
  const found = all.filter(({ message }, index) => all.findIndex((hole) => hole.message === message) === index)
  if (result.code === 1 && found.length === 0) throw new Error('osv-scanner meldte huller, men viste ingen.')
  return {
    findings: found.filter(({ serious }) => serious).map(({ file, message }) => ({ file, message })),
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
  const message = 'package.json og package-lock.json passer ikke sammen. Kør i mappen: npm install --ignore-scripts'
  const findings = []
  for (const file of LOCK_FILES.filter((name) => existsSync(join(root, name)))) {
    const result = await runCommand('npm', args, { cwd: join(root, dirname(file)) })
    if (!result.ok) findings.push(failed(file, message, result))
  }
  return { findings }
}
