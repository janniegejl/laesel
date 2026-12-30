// The settings that protect main, the releases and production. The words in the titles are those of docs/flytning.md.
import { Stop } from '../../lib/github.mjs'
import { matches } from './steps.mjs'

/** The app on GitHub that runs our checks. Without it anybody could set a green mark with the same name. */
const GITHUB_ACTIONS = 15368
const REQUIRED_CHECK = 'Klar til main'

/** A setting that is read and written at the same address, in the same form. */
const setting = (title, path, wanted, { method = 'PUT', address = path } = {}) => ({
  title,
  isDone: async ({ github }) => matches(await github.api('GET', path), wanted),
  run: ({ github }) => github.api(method, address, wanted),
})

/** One that is either on or off: GitHub answers 404 when it is off. */
const isOn = (answer) => answer !== undefined && answer.enabled !== false
const switchOn = (title, path) => ({
  title,
  isDone: async ({ github }) => isOn(await github.api('GET', path)),
  run: ({ github }) => github.api('PUT', path),
})

export const onlyOrdinaryMerges = setting(
  'Kun almindelige merges',
  '',
  { allow_merge_commit: true, allow_squash_merge: false, allow_rebase_merge: false, allow_auto_merge: false },
  { method: 'PATCH' },
)

export const findsSecrets = setting(
  'GitHub leder efter nøgler og stopper dem',
  '',
  {
    security_and_analysis: {
      secret_scanning: { status: 'enabled' },
      secret_scanning_push_protection: { status: 'enabled' },
    },
  },
  { method: 'PATCH' },
)

export const warnsAboutPackages = switchOn('Advarsler om huller i pakker', 'vulnerability-alerts')
export const lockedReleases = switchOn('Udgivne versioner kan ikke ændres', 'immutable-releases')

/** Everybody in CODEOWNERS must be there twice, or a lock on owners shuts out the only one. */
async function hasTwoOwners({ github }) {
  const text = (await github.fileOnMain('.github/CODEOWNERS')) ?? ''
  const lines = text.split('\n').filter((line) => line.startsWith('/'))
  return lines.length > 0 && lines.every((line) => new Set(line.match(/@[\w-]+/g)).size >= 2)
}

const flat = (found) =>
  found && {
    strict: found.required_status_checks?.strict,
    checks: found.required_status_checks?.checks,
    admins: found.enforce_admins?.enabled,
    reviews: found.required_pull_request_reviews,
    force: found.allow_force_pushes?.enabled,
    deletions: found.allow_deletions?.enabled,
  }

export function protectionOf(needsOwners) {
  const checks = [{ context: REQUIRED_CHECK, app_id: GITHUB_ACTIONS }]
  const reviews = {
    dismiss_stale_reviews: true,
    require_code_owner_reviews: needsOwners,
    require_last_push_approval: needsOwners,
    required_approving_review_count: 0,
  }
  return {
    body: {
      required_status_checks: { strict: true, checks },
      enforce_admins: true,
      required_pull_request_reviews: reviews,
      restrictions: null,
      allow_force_pushes: false,
      allow_deletions: false,
    },
    seen: { strict: true, checks, admins: true, reviews, force: false, deletions: false },
  }
}

const PROTECTION = 'branches/main/protection'

/** While there is one owner. The full lock counts as well, so a new run never makes it weaker. */
export const firstLockOnMain = {
  title: 'Første lås på main',
  async isDone({ github }) {
    const found = flat(await github.api('GET', PROTECTION))
    return [false, true].some((needsOwners) => matches(found, protectionOf(needsOwners).seen))
  },
  async run({ github, terminal }) {
    terminal.say('Godkendelse af beskyttede filer slås først til, når I begge står i CODEOWNERS.')
    await github.api('PUT', PROTECTION, protectionOf(false).body)
  },
}

export const lockedMain = {
  title: 'Lås på main',
  isDone: async ({ github }) => matches(flat(await github.api('GET', PROTECTION)), protectionOf(true).seen),
  async run(context) {
    if (!(await hasTwoOwners(context))) {
      throw new Stop(
        'Hver linje i .github/CODEOWNERS skal have jer begge, før låsen kan sættes. Få Lars til at rette det.',
      )
    }
    await context.github.api('PUT', PROTECTION, protectionOf(true).body)
  },
}

const TAG_RULE = 'Intet tag må hedde main'
const tagRule = {
  name: TAG_RULE,
  target: 'tag',
  enforcement: 'active',
  bypass_actors: [],
  conditions: { ref_name: { include: ['refs/tags/main'], exclude: [] } },
  rules: [{ type: 'creation' }],
}
export const noTagNamedMain = {
  title: TAG_RULE,
  async isDone({ github }) {
    const all = (await github.api('GET', 'rulesets')) ?? []
    // The list only has the names. One with the right name may still let somebody through.
    for (const { id } of all.filter(({ name }) => name === TAG_RULE)) {
      if (matches(await github.api('GET', `rulesets/${id}`), tagRule)) return true
    }
    return false
  },
  run: ({ github }) => github.api('POST', 'rulesets', tagRule),
}

export const limitedActions = [
  setting('Kun kendte actions, med fast nummer', 'actions/permissions', {
    enabled: true,
    allowed_actions: 'selected',
    sha_pinning_required: true,
  }),
  setting('Listen over actions, der må bruges', 'actions/permissions/selected-actions', {
    github_owned_allowed: true,
    verified_allowed: false,
    patterns_allowed: ['google-github-actions/auth@*', 'SonarSource/sonarqube-scan-action@*'],
  }),
  setting('Workflows må kun læse, og ikke godkende', 'actions/permissions/workflow', {
    default_workflow_permissions: 'read',
    can_approve_pull_request_reviews: false,
  }),
  setting('Fremmedes workflows venter på et ja', 'actions/permissions/fork-pr-contributor-approval', {
    approval_policy: 'all_external_contributors',
  }),
  setting('Kørsler gemmes i 90 dage', 'actions/permissions/artifact-and-log-retention', { days: 90 }),
]

/** `rules`: which branches and tags may use it. `reviewer`: the number of the one who must approve. */
function environment(name, rules, needsReviewer) {
  const address = `environments/${name}`
  const wantedRules = rules.map(([type, pattern]) => `${type} ${pattern}`).sort()
  const rulesOf = async (github) => {
    const { branch_policies: found = [] } = (await github.api('GET', `${address}/deployment-branch-policies`)) ?? {}
    return found.map((rule) => `${rule.type ?? 'branch'} ${rule.name}`).sort()
  }
  const reviewersOf = (found) =>
    (found.protection_rules ?? [])
      .filter(({ type }) => type === 'required_reviewers')
      .flatMap(({ reviewers }) => reviewers.map(({ reviewer }) => reviewer.id))
  return {
    title: `Miljøet ${name}`,
    async isDone({ github, me }) {
      const found = await github.api('GET', address)
      if (!found?.deployment_branch_policy?.custom_branch_policies) return false
      const isReviewed = !needsReviewer || matches(reviewersOf(found), [me.id])
      return isReviewed && matches(await rulesOf(github), wantedRules)
    },
    async run({ github, me }) {
      await github.api('PUT', address, {
        reviewers: needsReviewer ? [{ type: 'User', id: me.id }] : null,
        prevent_self_review: false,
        deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
      })
      const found = await rulesOf(github)
      const strange = found.filter((rule) => !wantedRules.includes(rule))
      if (strange.length > 0) {
        throw new Stop(
          `Miljøet ${name} må også bruges af: ${strange.join(', ')}. Fjern det på ${github.page('/settings/environments')}.`,
        )
      }
      for (const [type, pattern] of rules) {
        if (!found.includes(`${type} ${pattern}`)) {
          await github.api('POST', `${address}/deployment-branch-policies`, { name: pattern, type })
        }
      }
    },
  }
}

export const environments = [
  environment('qa', [['branch', 'main']], false),
  environment(
    'production',
    [
      ['tag', 'v*'],
      ['branch', 'main'],
    ],
    true,
  ),
]

/** GitHub's documentation has no way to set this from a program, so she does it, and it is read afterwards. */
export const noWayRoundProduction = {
  title: 'Ejeren kan ikke gå uden om godkendelsen af produktion',
  async isDone({ github, confirmed }) {
    const found = await github.api('GET', 'environments/production')
    return found?.can_admins_bypass === false || (found?.can_admins_bypass === undefined && confirmed.has('bypass'))
  },
  async run({ github, terminal, confirmed }) {
    terminal.open(github.page('/settings/environments'))
    await terminal.pause(
      'Åbn "production" på siden, der kom frem. Fjern hakket ved "Allow administrators to bypass configured\n' +
        'protection rules", og tryk "Save protection rules".',
    )
    confirmed.add('bypass')
  },
}

/** An empty list may also mean that GitHub is not through the history yet, so a person looks as well. */
export const noSecretsFound = {
  title: 'GitHub har ikke fundet nøgler i historikken',
  isUnseen: true,
  async isDone({ github, confirmed }) {
    const found = await github.api('GET', 'secret-scanning/alerts?state=open')
    return confirmed.has('secrets') && Array.isArray(found) && found.length === 0
  },
  async run({ github, terminal, confirmed }) {
    const page = github.page('/security/secret-scanning')
    terminal.open(page)
    await terminal.pause(
      `Se ${page}. Vent, til GitHub har været historikken igennem. Er der fund, så skriv stop,\n` +
        'og luk nøglen dér, hvor den er lavet, før du går videre.',
    )
    confirmed.add('secrets')
  },
}

export const beforeOwners = [onlyOrdinaryMerges, findsSecrets, warnsAboutPackages, firstLockOnMain]
export const afterTransfer = [
  ...environments,
  noWayRoundProduction,
  onlyOrdinaryMerges,
  lockedReleases,
  noTagNamedMain,
  ...limitedActions,
  findsSecrets,
  warnsAboutPackages,
  noSecretsFound,
  // GitHub does not say whether the lock follows along in a transfer.
  firstLockOnMain,
]
