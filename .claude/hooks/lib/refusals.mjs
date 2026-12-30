// What Claude is told when something is stopped: what, why, and what to do instead. Where Jannie has to do
// something herself, there is a sentence in Danish to pass on.

const BRANCH =
  'Work on a branch: `git switch -c work/<name>`, commit there, `git push -u origin work/<name>`, and `gh pr create`.'

const refusal = (what, why, instead, danish) => ({ what, why, instead, danish })

export const REFUSALS = {
  pushToMain: refusal(
    'a push to main',
    'main only changes through a pull request with green checks. GitHub refuses it as well.',
    BRANCH,
  ),
  unclearPush: refusal(
    'a push where the branch cannot be read from the command',
    'It could be main.',
    'Write the name of the branch: `git push -u origin work/<name>`.',
  ),
  forcePush: refusal(
    'a push with force, or of every branch at once',
    'It can remove work that others have, and it cannot be undone.',
    'Bring the branch up to date with `git merge origin/main` on the work branch instead of a rebase, and push normally.',
  ),
  noVerify: refusal(
    'a Git command that skips the checks (--no-verify)',
    'They stop keys and private files before they reach a public repository, where they stay for ever.',
    'Run it without that option, and fix what the check reports. If the check itself is wrong, explain why to the user.',
  ),
  changeMain: refusal(
    'a Git command that changes main on this machine',
    'main here must stay the same as main on GitHub.',
    `${BRANCH} To get the newest main: \`git pull --ff-only\`.`,
  ),
  gitConfig: refusal(
    'a change of the Git settings or hooks',
    'They are what stops keys and private files. `npm run setup` sets them.',
    'Read settings with `git config --get <name>`. If the setup is broken, run `npm run setup`.',
  ),
  firebase: refusal(
    'a Firebase command that logs in or reaches a real project',
    'Nothing on this machine has access to QA or production. Only GitHub publishes, after its checks.',
    'Practice locally with `npm run dev`. To publish, go through a pull request to main (QA) and a release (production).',
    'Udgivelse sker på GitHub, når kontrollerne er grønne, og ikke fra din Mac.',
  ),
  firebaseTool: refusal(
    'a Firebase tool that is not on the list of reading tools',
    'The others can publish, change or delete real data.',
    'Look things up with Context7 or on firebase.google.com, and try the rules with `npm run check -- --only=tests`.',
  ),
  googleLogin: refusal(
    'a login to Google Cloud',
    'Nothing on this machine may have access to QA or production.',
    'Explain what you need the access for. Changes to the setup are made by Lars.',
    'Det her kræver adgang til Google, og den har Lars.',
  ),
  githubLogin: refusal(
    'a command that changes or shows the GitHub login',
    'The login is a key. It must not be in the conversation, and Claude must not get more rights.',
    'Check the login with `gh auth status`. If it is missing or too weak, the user has to do it in their own terminal.',
    'Claude mangler adgang til GitHub. Følg afsnittet om GitHub-adgang i guiden, eller spørg Lars. Skriv aldrig nøglen her i samtalen.',
  ),
  githubLocks: refusal(
    'a change of the locks or approvals on GitHub',
    'Only a person may approve production or change what protects main.',
    'Read them with a plain `gh api <path>` if you need to know them. Give the user a link when an approval is waiting.',
    'Det her skal du selv godkende på github.com. Jeg finder linket til dig.',
  ),
  githubWrites: refusal(
    'a merge or a change of files through the GitHub API',
    'It goes round Git and the checks on this machine.',
    'Change files with a commit and a normal push, and merge as in the skill laeg-i-qa when the checks are green.',
  ),
  mergeForm: refusal(
    'a merge in another form than the one we use',
    'It could put something on main before its checks are green, or make single ideas impossible to undo.',
    'Read that "Klar til main" is green for this commit, and then: `gh pr merge --merge --match-head-commit "$(git rev-parse HEAD)"`.',
  ),
  ownLogin: refusal(
    "a tool that acts with the user's own login on GitHub or on the screen",
    'It could approve or merge as the user, and GitHub could not see the difference.',
    'Use `gh` for work on GitHub, and the preview for looking at the app.',
    'Det gør jeg ikke i din egen browser eller med din egen GitHub-adgang. Er det en godkendelse, finder jeg linket til dig.',
  ),
  githubSettings: refusal(
    'a change of the repository settings or secrets on GitHub',
    'They decide who can publish. Only a person changes them.',
    'Explain what should be changed and why, and let the user do it on github.com.',
    'Det her er en indstilling på GitHub. Spørg Lars, før du ændrer den.',
  ),
  keyFile: refusal(
    'reading a file with keys (.env, a service account, a login or a private key)',
    'What Claude reads becomes part of the conversation.',
    'Ask for the name of the setting, never for its value. The web configuration in src/data/firebaseConfig.ts is public and may be read.',
  ),
  keptData: refusal(
    "deleting the user's own data (.emulator-data, the private notes or the Git history)",
    'It exists only on this machine and cannot be brought back.',
    'Name exactly what should be deleted, without these. To start over with empty practice data, ask first, stop the app, and move the folders `current` and `previous` in .emulator-data to a new folder beside them.',
    'Vil du begynde forfra med tomme øvedata? Så lægger jeg de gamle til side, så du kan få dem igen.',
  ),
  forPeople: refusal(
    'a setup script that only a person may run',
    'It makes the repository public, moves it, sets the locks and handles keys, with the full login of whoever runs it.',
    'Read it if you need to know what it does. tests/scripts/start.test.ts runs its parts with a fake GitHub.',
    'Det script skal I selv køre i Terminal, når I sidder sammen. Jeg må ikke starte det, for det kan ændre låsene.',
  ),
  unreadable: refusal(
    'a command that could not be read, and that mentions something forbidden',
    'It is safer to stop than to guess.',
    'Write it more simply: one command at a time, without eval, variables or code in quotes. Put longer code in a file.',
  ),
}

export function explain({ what, why, instead, danish }) {
  const lines = [`Stopped: ${what}.`, `Why: ${why}`, `Instead: ${instead}`]
  if (danish) lines.push(`If the user has to know or do something, say it in Danish, for example: "${danish}"`)
  return lines.join('\n')
}
