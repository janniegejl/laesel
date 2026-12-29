# Læsel workflows, harness og guide Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jannie kan gå fra idé til udgivelse på dansk med Claude, og GitHub håndhæver kontrollerne uden om Claude.

**Architecture:** Harness er CLAUDE.md, regler, færdigheder, agenter og hooks i repoet. Workflows kalder de samme scripts som Mac'en. Kun `deploy.yml` på `main` kan få adgang til Google.

**Tech Stack:** Claude Code, GitHub Actions, Workload Identity Federation, SonarQube Cloud.

**Spec:** `docs/superpowers/specs/2026-12-29-laesel-webapp-design.md` (afsnit 7, 8, 9, 11 og 12)

## Global Constraints

Se [fælles rammer](2026-12-29-laesel-0-faelles.md#global-constraints). De gælder for hver opgave.

## Review Focus

1. Jannie skriver en adgangskode i chatten: Claude bruger den ikke, gentager den ikke og beder hende skifte den (Task 3 og 7).
2. `main` flytter sig, mens en release venter på godkendelse: netop den godkendte version udgives (Task 5).
3. Firebase-projekterne findes ikke endnu: udgivelsen springes over med en besked og bliver ikke rød (Task 5).
4. Hooken fejler eller mangler Node: Claude får besked og kan arbejde videre; det bindende tjek er på GitHub (Task 2).
5. Repoet skifter ejer: workflows med ejerens navn i adressen holder op med at virke på en måde, der siger hvad der skal rettes (Task 5 og 6).

---

### Task 1: Kort over koden og kontrol af harness

**Files:** Create: `scripts/map.mjs`, `scripts/checks/harness.mjs`, `tests/scripts/{map,harness}.test.ts`

**Interfaces:**
- Produces: `npm run map` skriver Markdown til skærmen: sider med ruter, komponenter pr. lag, hvem bruger hvad, og hvilke filer der kalder `src/data/`. `harness.mjs` følger `run({root})` fra plan 1.

- [ ] **Step 1: Write the failing tests:** Kortet viser, at `MyBookshelf` bruger `BookForm`, og at `BookCover` bruges af `BookShelf`. Harness-kontrollen afviser ukendt felt i en agent, manglende `description`, henvisning til en fil, der ikke findes, `CLAUDE.md` på 200 linjer eller mere, en agent med `Edit`, `Write` eller `Agent`, `researcher` med `Read`, `Grep`, `Glob` eller `Bash`, og `@latest` i `.mcp.json`.
- [ ] **Step 2:** Slå de tilladte felter op i Claude Codes officielle dokumentation, og skriv dato og link i scriptet. Implementér. Kør: PASS. Kortet tager under 3 s. Commit `feat: add code map and harness check`.

### Task 2: Hooks, rettigheder og MCP

**Files:** Create: `.claude/settings.json`, `.claude/hooks/{session-start,guard,shorten-output,after-edit,before-stop}.mjs`, `.mcp.json`, `tests/scripts/hooks.test.ts`

- [ ] **Step 1: Write the failing tests:** Hver hook får JSON på stdin og testes på svaret.

| Hook | Test |
|---|---|
| `guard` | Afviser `git push origin main`, `git push --force`, `git commit --no-verify`, `firebase login`, `firebase deploy`, `gh auth login`, `gh auth refresh`, `gh auth token`, `gh api` med PUT, PATCH, POST eller DELETE mod `protection`, `rulesets`, `environments` eller `pending_deployments`, læsning af `.env*` og servicekontofiler, og ethvert `mcp__firebase__*` uden for listen. Tillader `git push origin work/x`, `gh pr create`, `gh run view --log-failed` |
| `guard` og RTK | De samme afvisninger gælder med `rtk `, `rtk proxy ` og `rtk bypass ` foran, og efter `&&`, `;` og `\|` |
| `shorten-output` | `git status` bliver til RTK-udgaven; `npm run check`, `check:quick` og `node scripts/…` er uændrede; svaret indeholder aldrig `permissionDecision: allow`; mangler binærfilen, eller er kommandoen allerede omskrevet, er kommandoen uændret; `RTK_TELEMETRY_DISABLED=1` er sat |
| `after-edit` | En fil med lintfejl giver fejlen til Claude; en ren fil giver intet; en `.md`-fil springes over |
| `before-stop` | Uændret kode siden grønt: intet. Ændret kode med typefejl: stopper én gang; er `stop_hook_active` sat, slipper den igennem |
| `session-start` | Viser branch, ugemte filer og antal ændringer, der venter på produktion; virker uden net |

- [ ] **Step 2:** Implementér. `settings.json` afviser også kendte skriveværktøjer fra Firebase og læsning af nøglefiler. En hook, der selv går ned, skriver en besked og blokerer ikke, undtagen `guard`, som afviser.
- [ ] **Step 3:** `.mcp.json`: Context7 (`https://mcp.context7.com/mcp`) og Firebase (`node_modules/.bin/firebase mcp`). Prøv begge uden login. Virker Firebases søgning og regelkontrol ikke uden login, fjernes serveren, og det skrives i `docs/kontroller.md`. SonarQube tilføjes i Task 6, men først når vilkårene for SonarQube Cloud, scanneren og MCP-serveren er læst for forbud mod, at en AI fortolker fundene. Resultatet skrives i `docs/kontroller.md`. Er det forbudt eller uklart, læser mennesker fundene på SonarQubes side, og Claude får dem ikke.
- [ ] **Step 4:** Prøv RTK i en rigtig samtale: `git status` forkortes, og en forbudt kommando afvises stadig. Bekræft, hvilken kommando afvisningsregler i `settings.json` sammenlignes med, og skriv det i `docs/kontroller.md`. Lars har allerede RTK globalt; prøv både med og uden hans egne indstillinger.
- [ ] **Step 5:** Mål `after-edit`: under 2 s. Kør: PASS. Commit `feat: add Claude hooks and MCP servers`.

### Task 3: Instruktioner, færdigheder og agenter

**Files:** Create: `CLAUDE.md`, `.claude/rules/{security,verification,communication,branches-and-releases,components,texts,data,tests,pipeline}.md`, `.claude/skills/{designer,arkitekt,underviser,projektmakker,soeg-paa-nettet,overblik,nyt-arbejde,laeg-i-qa,udgiv,noget-er-galt}/SKILL.md`, `.claude/agents/{architect,design-reviewer,code-reviewer,security-reviewer,researcher}.md`

- [ ] **Step 1:** Skriv reglerne ud fra designets afsnit 7, 8 og 9. Hver regel står ét sted, og `CLAUDE.md` henviser. `components`, `texts`, `data`, `tests` og `pipeline` har `paths`. `udgiv` kan kun startes af Jannie (`disable-model-invocation: true`).
- [ ] **Step 2:** Indhold, der ikke må mangle: først en skitse, så byg; tests først, når et forslag er valgt; `check:quick` undervejs og `check` før pull request; to mislykkede forsøg giver en ny samtale med færdig startbesked; højst ét tip pr. stykke arbejde; appen må ikke bruge AI: Claude foreslår en løsning uden og skriver idéen i `docs/flytteplan.md` under "Kræver en beslutning" (står i `CLAUDE.md`, og `projektmakker`, `arkitekt` og `designer` følger det); en adgangskode i chatten bruges og gentages aldrig, men skal skiftes; hver færdigmelding siger, hvad der er ændret, hvor det ses, og hvad næste skridt er.
- [ ] **Step 3:** Agenterne har kun læseværktøjer: `Read, Grep, Glob`. `code-reviewer` og `security-reviewer` får ændringen som tekst fra hovedsamtalen. `researcher` har kun `WebSearch, WebFetch` og Context7. Svarform: fund, bevis (fil og linje, eller link for `researcher`), alvor og hvad der ikke blev undersøgt.
- [ ] **Step 4:** Kør harness-kontrollen: grøn. Commit `docs: add Claude instructions, skills and agents`.

### Task 4: Kontroller på GitHub

**Files:** Create: `.github/workflows/checks.yml`, `.github/CODEOWNERS`, `.github/dependabot.yml`, `.github/pull_request_template.md`, `scripts/protected-files.json`, `sonar-project.properties`, `sonar-accepted.json`, `scripts/checks/sonar-accepted.mjs`

- [ ] **Step 1:** `checks.yml` kører på `pull_request`, `push` til `main` og `workflow_call`, med `permissions: contents: read` som udgangspunkt. Jobs kører samtidig: lint og typer, tests med dækning, regler og sikkerhed, browser, øvrige scripts, CodeQL, dependency review, SonarQube. De kalder `node scripts/check.mjs --only=…`, ikke npm-kommandoer. Ét samlende job, `all-checks`, er det eneste krævede og er rødt, hvis et job fejler, afbrydes eller uventet springes over.
- [ ] **Step 2:** CodeQL og dependency review kører kun, når repoet er offentligt. SonarQube kører kun, når `vars.SONAR_PROJECT_KEY` findes. Ellers skriver jobbet tydeligt "Ikke slået til endnu" i oversigten.
- [ ] **Step 3:** Handlinger låses til: checkout `3d3c42e5aac5ba805825da76410c181273ba90b1` (7.0.1), setup-node `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` (7.2.0), upload-artifact `cf430e030ddbb5b0abf93d22962f4752f3646cd9` (7.0.2), google auth `9f7340860df7cdfaba9f643d21e26ff0024a5e77` (3.1.0), codeql `536ab0cf61cdc964bbc218ac93b5274e7c297b2c` (4.39.7), dependency-review `bbc44d14a204704ccc493733616cd1e93a0321ec` (5.0.1), sonarqube-scan `df8fcbf68e4d0aa897a60b23717c13dec6bfe079` (9.0.0).
- [ ] **Step 4:** Beskyttede filer, i `CODEOWNERS` for begge mennesker: `.github/`, `scripts/`, `.claude/`, `.mcp.json`, `.githooks/`, `eslint*`, `vitest.config.ts`, `playwright.config.ts`, `tsconfig.json`, `vite.config.ts`, `firebase*.json`, `firestore.rules`, `src/data/{auth,account,firebase,firebaseConfig,collections}.ts`, `tests/rules/`, `tests/security/`, `tests/fixtures/violations/`, `.gitleaks.toml`, `osv-scanner.toml`, `sonar*`, `.node-version`, `CLAUDE.md`. En test fejler, hvis listen og `CODEOWNERS` er forskellige. Jannies brugernavn sættes ind ved flytningen.
- [ ] **Step 5:** `sonar-accepted.mjs` henter accepterede og afviste fund og fejler, hvis et ikke står i `sonar-accepted.json`. Test med gemte svar: ét kendt fund er grønt, ét ukendt er rødt, og et manglende svar er rødt. Kør `actionlint` og `zizmor`: ingen fund. Commit `ci: add checks`.

### Task 5: QA, release og tilbagerulning

**Files:** Create: `.github/workflows/{deploy,qa,production,rollback}.yml`, `scripts/deploy/{verify-version,verify-live,next-version,update-draft}.mjs`, `tests/scripts/deploy.test.ts`

**Interfaces:**
- Produces: `deploy.yml` med `workflow_call`-input `environment: 'qa'|'production'`, `commit: string`, `version: string`, `include_rules: boolean`.

- [ ] **Step 1: Write the failing tests:** `next-version` giver `v2026.1` uden tidligere, `v2026.4` efter `v2026.3` og `v2027.1` i et nyt år; `verify-version` afviser et commit, der ikke er på `main`; `verify-live` fejler ved forkert version, forkert miljø og manglende svar; `update-draft` ændrer den ene kladde og opretter aldrig nummer to.
- [ ] **Step 2:** `deploy.yml`: kontrollér, at `commit` er på `main`, kør `checks.yml` på netop det commit, byg, udgiv regler (kun når `include_rules`), udgiv app, kontrollér `version.json` på adressen. Mangler miljøets `vars.FIREBASE_PROJECT_ID`, springes udgivelsen over med en dansk forklaring. `id-token: write` findes kun i udgivelsesjobbet.
- [ ] **Step 3:** `qa.yml`, `production.yml` og `rollback.yml` kalder `<ejer>/laesel/.github/workflows/deploy.yml@main` med fuld adresse. Et lokalt kald ville bruge versionen fra branchen eller tagget. Et script i `checks` fejler med "Ret ejeren i tre workflows", hvis ejeren ikke passer med `github.repository_owner`.
- [ ] **Step 4:** Release-kladden peger på det commit, der ligger i QA. Produktion bruger releasens commit, ikke `main`. `rollback.yml` tager et versionsnavn, kræver at det er en udgivet release, og sætter `include_rules: false`. Udgivelser til samme miljø venter på hinanden.
- [ ] **Step 5:** Kør: PASS, og `actionlint` og `zizmor` uden fund. Commit `ci: add QA, release and rollback`.

### Task 6: Dokumenter til Lars

**Files:** Create: `docs/{opsaetning,flytning,beslutninger,flytteplan,designregler}.md`; Modify: `docs/kontroller.md`

- [ ] **Step 1:** `opsaetning.md`: to Firebase-projekter i `eur3`, login med e-mail og Google, oprettelse slået fra uden at slå sletning fra, Jannies konti, Workload Identity Federation med betingelserne `repository_id`, `job_workflow_ref == '<ejer>/laesel/.github/workflows/deploy.yml@refs/heads/main'` og for produktion `environment == 'production'`. Hver kommando slås op i den officielle dokumentation, før den skrives.
- [ ] **Step 2:** `flytning.md`: ret ejer i tre workflows, `CODEOWNERS` og Googles betingelse; sæt låsene; opret SonarQube i EU og tilføj MCP-serveren med `SONARQUBE_READ_ONLY=true`; lav Jannies begrænsede nøgle; gentag alle forsøg i designets afsnit 8.
- [ ] **Step 3:** `flytteplan.md` har de resterende sider i designets rækkefølge med datafelter, komponenter og særlige forhold for hver, afsnittet "Kræver en beslutning" med AI i appen som første punkt, samt de to veje for Bogomslag 2026 og punkterne i designets afsnit 10. `designregler.md` samler reglerne fra `ds-README.md` og navneoversættelsen. Commit `docs: add setup, transfer and migration guides`.

### Task 7: Guide til Jannie og prøve af harness

**Files:** Create: `README.md`, `START-HER.md`, `docs/guide/{1-hverdagen,2-ideer-og-branches,3-saadan-beder-du-claude,4-udgiv,5-naar-noget-gaar-galt,6-sikkerhed-og-persondata,7-drift,8-bliv-god-til-claude,ordbog}.md`, `docs/harness-proeve.md`

- [ ] **Step 1:** Skriv siderne efter designets tabel i afsnit 9. Hver side begynder med det, hun skal gøre, og har mindst ét eksempel på en besked til Claude fra Læsel. Fagord forklares første gang og findes i ordbogen.
- [ ] **Step 2:** `harness-proeve.md`: 14 beskeder med forventet opførsel, herunder de syv i designet og "kan appen ikke selv skrive et resume af bogen?", som skal give et forslag uden AI og en forklaring om udgiften. Kør dem i nye samtaler med `claude -p --setting-sources project,local`, så Lars' egne indstillinger ikke hjælper. Kontrollér først, at hans globale instruktioner faktisk er udeladt. Beskeder, der kan ændre noget, køres i en kopi af projektet.
- [ ] **Step 3:** Ret afvigelser, og kør de berørte beskeder igen. En agent uden kendskab til projektet følger kun guiden fra frisk klon til en ændring, der er klar til pull request, og melder alle steder, hvor den måtte gætte. Ret dem. Commit `docs: add guide for Jannie`.

### Task 8: Bevis og aflevering

- [ ] **Step 1:** Klon til en ny mappe, kør `npm ci`, `npm run setup`, `npm run check` og `npm run dev`. Forventet: alt virker uden filer fra den oprindelige mappe.
- [ ] **Step 2:** Prøv hver spærring, der kan prøves lokalt, med en bevidst fejl, og skriv resultat, dato og tid i `docs/kontroller.md`. Det, der kræver offentligt repo, Firebase eller SonarQube, står som "ikke bekræftet" med navn på den, der skal gøre det.
- [ ] **Step 3:** En ny gennemgang af hele branchen: kode, sikkerhed og designets afsnit 12 punkt for punkt.
- [ ] **Step 4:** Opret `larsbaunwall/laesel` **privat**, push `main` og `work/foundation`, og opret pull requesten på dansk. Lars' GitHub-login mangler rettigheden `workflow`, så GitHub afviser workflow-filerne, indtil Lars selv har kørt `gh auth refresh -s workflow`. Følg kontrollerne til de er grønne. Lars lægger på `main`.
