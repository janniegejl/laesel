// Jannie's part of the setup, which setup-jannie.sh starts: the environments, the locks, the connections, and at
// last the small key for Claude. Claude may not run it: .claude/hooks/lib/commands.mjs and requireHuman() refuse.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Stop, runProgram } from '../lib/github.mjs'
import { ownerInWorkflows } from './lib/changes.mjs'
import { publishing, sonar } from './lib/connections.mjs'
import { createGitHub } from './lib/gh.mjs'
import { giveClaudeKey } from './lib/key.mjs'
import { afterTransfer, lockedMain } from './lib/locks.mjs'
import { borrowLogin } from './lib/login.mjs'
import { runSteps, showSteps } from './lib/steps.mjs'
import { createTerminal, requireHuman } from './lib/terminal.mjs'

/** Also those who are invited and have not said yes. */
async function othersWithAccess({ github, me }) {
  const people = await github.api('GET', 'collaborators?per_page=100')
  const invited = await github.api('GET', 'invitations?per_page=100')
  if (!people || !invited) throw new Stop('GitHub viser ikke, hvem der har adgang. Er du logget ind som ejeren?')
  const names = [...people.map(({ login }) => login), ...invited.map(({ invitee, email }) => invitee?.login ?? email)]
  return names.filter((login) => login !== me.login)
}

const onlyUs = {
  title: 'Kun I to har adgang',
  isDone: async (context) => context.confirmed.has('people') || (await othersWithAccess(context)).length === 0,
  async run(context) {
    const { github, terminal, confirmed } = context
    const others = await othersWithAccess(context)
    terminal.say(`Disse kan også ændre i Læsel: ${others.join(', ')}. Det skal kun være Lars.`)
    if (!(await terminal.confirm('Er det rigtigt?'))) {
      throw new Stop(`Fjern de andre på ${github.page('/settings/access')}, og kør linjen igen.`)
    }
    confirmed.add('people')
  },
}

const newOwner = {
  title: 'Lars’ rettelse af ejeren ligger på main',
  isDone: async ({ github }) => (await ownerInWorkflows(github)) === github.owner(),
  async run({ github, terminal }) {
    while ((await ownerInWorkflows(github)) !== github.owner()) {
      const [pull] = await github.api('GET', `pulls?state=open&head=${github.owner()}:work/new-owner`)
      if (pull) terminal.open(pull.html_url)
      await terminal.pause(
        pull
          ? 'Tryk "Merge pull request" på siden, der åbnede, når "Klar til main" er grøn.'
          : 'Vent, til Lars’ script har lavet pull requesten "Ret ejeren efter flytningen".',
      )
    }
  },
}

export const steps = [
  onlyUs,
  ...afterTransfer,
  newOwner,
  // After the new owner is there: from then on protected files need the other person.
  lockedMain,
  sonar,
  publishing('qa'),
  publishing('production'),
]

function runVisibly(program, args, folder) {
  const { status } = spawnSync(program, args, { cwd: folder, stdio: 'inherit' })
  if (status !== 0) throw new Stop(`Det gik ikke: ${program} ${args.join(' ')}. Kør linjen igen, eller spørg Lars.`)
}

/** Her own folder, as START-HER.md has it. One that is there is kept as it is but for the address and the name. */
export function prepareFolder({ github, terminal, me }, { folder = join(homedir(), 'laesel'), run = runVisibly } = {}) {
  const address = `https://github.com/${github.repository}.git`
  const isNew = !existsSync(folder)
  if (isNew) run('git', ['clone', address, folder], homedir())
  else if (!existsSync(join(folder, '.git'))) {
    terminal.say(`Mappen ${folder} findes, men er ikke Læsel. Den er ikke rørt. Få Lars til at se på den.`)
    return
  }
  run('git', ['remote', 'set-url', 'origin', address], folder)
  // Commits are public, so they carry GitHub's anonymous address.
  run('git', ['config', '--local', 'user.name', me.login], folder)
  run('git', ['config', '--local', 'user.email', `${me.id}+${me.login}@users.noreply.github.com`], folder)
  if (!existsSync(join(folder, 'node_modules'))) run('npm', ['ci'], folder)
  run('npm', ['run', 'setup'], folder)
}

async function main() {
  requireHuman()
  const args = process.argv.slice(2)
  const unknown = args.find((arg) => !['--show', '--key'].includes(arg))
  if (unknown) throw new Stop(`Ukendt valg: ${unknown}. Brug --show for kun at se eller --key for en ny nøgle.`)
  const repository = process.env.LAESEL_REPOSITORY
  if (!/^[\w-]+\/laesel$/.test(repository ?? '')) throw new Stop('Start med setup-jannie.sh.')
  const terminal = createTerminal()
  if (args.includes('--key')) {
    await giveClaudeKey({ github: createGitHub({ repository }), terminal })
    return
  }

  const login = borrowLogin({ terminal })
  let context
  let isClosed
  try {
    const github = createGitHub({ repository, env: login.env })
    const me = await github.api('GET', '/user')
    if (me.login.toLowerCase() !== github.owner().toLowerCase()) {
      throw new Stop(`Du er logget ind som ${me.login}, men Læsel ejes af ${github.owner()}. Kør linjen igen.`)
    }
    github.repository = (await github.api('GET', '')).full_name
    context = { github, terminal, me, confirmed: new Set() }
    await (args.includes('--show') ? showSteps : runSteps)(steps, context)
  } finally {
    // Before Claude's key is made, so the two are never there at the same time.
    isClosed = login.giveBack()
  }
  if (args.includes('--show')) return
  if (!isClosed) await terminal.pause('Luk dit fulde login som beskrevet ovenfor, før Claude får sin egen nøgle.')
  terminal.say('\n→ Claudes egen nøgle')
  if (await terminal.confirm('Skal Claude have en ny nøgle nu? Sig ja første gang.')) await giveClaudeKey(context)
  terminal.say('\n→ Mappen laesel på din Mac')
  prepareFolder(context)
  terminal.say(
    '\nFærdig. Luk Terminal, åbn Claude-appen, og vælg mappen laesel. Du får ikke brug for Terminal igen før om 90 dage.',
  )
}

if (import.meta.main) await runProgram(main)
