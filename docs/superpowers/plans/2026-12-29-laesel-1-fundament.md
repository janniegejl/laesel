# Læsel fundament og kontroller Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En tom Vue-app med hurtige, deterministiske kontroller, som alle er bevist med en bevidst fejl.

**Architecture:** Kontroller er små Node-scripts i `scripts/`. `check.mjs` kører dem samtidig og måler tiden. GitHub kalder de samme scripts direkte. Værktøjer uden for npm hentes med fast version og SHA-256 til `.tools/`.

**Tech Stack:** Vue 3, Vite 8, TypeScript 6.0.3, ESLint 10, Vitest 5, Playwright, Firebase-emulatorer.

**Spec:** `docs/superpowers/specs/2026-12-29-laesel-webapp-design.md` (afsnit 3, 4 og 8)

## Global Constraints

Se [fælles rammer](2026-12-29-laesel-0-faelles.md#global-constraints). De gælder for hver opgave.

## Review Focus

1. Jannie har appen åben, mens `check` kører: hendes lokale bøger er urørte (Task 5).
2. En download afbrydes eller er ændret: `setup` afviser filen og kan køres igen (Task 1).
3. Projektmappen ligger på en sti med mellemrum eller æøå: scripts virker (Task 1).
4. En kontrol går ned i stedet for at finde fejl: resultatet er rødt, ikke grønt (Task 4).
5. Vinduet med udviklingsserveren lukkes brat: næste start virker, og porte er ikke låst (Task 5).

---

### Task 1: Repo og værktøjer

**Files:** Create: `.gitignore`, `.node-version`, `package.json`, `.npmrc`, `scripts/tools.json`, `scripts/setup.mjs`, `scripts/lib/tools.mjs`, `tests/scripts/tools.test.ts`

**Interfaces:**
- Produces: `toolPath(name: 'java'|'gitleaks'|'actionlint'|'zizmor'|'osv-scanner'|'rtk'): string`, `verifyChecksum(file: string, sha256: string): Promise<boolean>`, `installTool(name, {target?: string}): Promise<void>` i `scripts/lib/tools.mjs`. `npm run setup [-- --yes] [-- --only=a,b]`.

- [ ] **Step 1:** `git init -b main`. Sæt repo-lokalt `user.name` til `larsbaunwall` og `user.email` til `<id>+larsbaunwall@users.noreply.github.com`, hvor id kommer fra `gh api user --jq .id`. Commit `.gitignore` (`privat/`, `node_modules/`, `dist/`, `.tools/`, `.emulator-data/`, `.cache/`, `coverage/`, `test-results/`, `.env*`, `*service-account*.json`, `.DS_Store`), design og planer. Opret `work/foundation`.
- [ ] **Step 2:** Opret `package.json` (`private: true`, `type: module`, `license: UNLICENSED`) med versionerne fra fælles rammer. `.npmrc`: `save-exact=true`. Kør `npm install`. Forventet: ingen peer-konflikter.
- [ ] **Step 3: Write the failing tests** i `tests/scripts/tools.test.ts`:

```ts
it('rejects a file whose checksum differs', async () => { expect(await verifyChecksum(file, 'deadbeef')).toBe(false) })
it('leaves no tool behind when the checksum is wrong', async () => {
  await expect(installTool('gitleaks', { target })).rejects.toThrow(/checksum/)
  expect(existsSync(join(target, 'gitleaks'))).toBe(false)
})
it('works in a folder named "Læsel projekt"', async () => { expect(await verifyChecksum(fileInThatFolder, realHash)).toBe(true) })
```

- [ ] **Step 4:** `npx vitest run tests/scripts/tools.test.ts`. Forventet: FAIL, modulet findes ikke.
- [ ] **Step 5:** Implementér. `tools.json` har `version`, `url` og `sha256` pr. platform (`darwin-arm64`, `darwin-x64`, `linux-x64`). SHA-256 hentes fra udgivernes egne checksum-filer. Der hentes til en midlertidig fil i `.tools/`, som først flyttes på plads efter kontrol. `setup.mjs` viser navn, størrelse og kilde på dansk, spørger om ja, installerer kun det, der mangler, sætter `core.hooksPath` til `.githooks`, henter Chromium til Playwright og melder, hvis `gh` mangler eller er logget ind med administratorrettigheder.
- [ ] **Step 6:** Kør testen igen: PASS. Kør `npm run setup -- --yes` to gange. Forventet: anden gang "Alt er på plads" uden download, og `java -version` fra `.tools/` viser 25.
- [ ] **Step 7:** Commit `chore: add toolchain and setup script`.

### Task 2: Forsøg, der afgør opsætningen

**Files:** Create: `docs/kontroller.md` (afsnittet "Forsøg")

- [ ] **Step 1:** Lav en midlertidig `.vue`-fil med to identiske grene i en `if`. Kør ESLint med `sonarjs/recommended`. Forventet: `sonarjs/no-all-duplicated-branches` melder fejl i `.vue`. Gør den ikke, bruges reglerne kun i `.ts`, og det skrives ned.
- [ ] **Step 2:** Mål `eslint <fil>` fem gange uden og med typeoplysninger. Er medianen uden typer over 2 s med sonarjs, fjernes sonarjs fra hookens konfiguration og bliver i `check:quick`.
- [ ] **Step 3:** Kør `vue-tsc --noEmit` med TypeScript 6.0.3 og en bevidst typefejl i en template. Forventet: fejlen meldes.
- [ ] **Step 4:** Start auth- og firestore-emulator med JRE fra `.tools/`. Forventet: begge svarer. Kræver de en fuld JDK, skiftes filen i `tools.json`.
- [ ] **Step 5:** Skriv målinger og resultat ned. Slet forsøgsfilerne. Commit `docs: record toolchain experiments`.

### Task 3: App-skelet, tokens og skrifter

**Files:** Create: `index.html`, `vite.config.ts`, `tsconfig.json`, `src/main.ts`, `src/App.vue`, `src/router.ts`, `src/design/{tokens,fonts,base}.css`, `src/design/bookColors.ts`, `src/texts/common.ts`, `src/data/environment.ts`, `scripts/import-tokens.mjs`, `tests/scripts/tokens.test.ts`

**Interfaces:**
- Produces: `environment: 'development'|'e2e'|'qa'|'production'`, `appVersion: string`, `isFeatureOn(name: FeatureName): boolean` fra `src/data/environment.ts`. `BOOK_PALETTE: readonly {name, background, motif, text}[]` i rækkefølgen plum, coral, rose, mustard, teal, blue, cream, lilac, red. CSS-variabler efter navnetabellen.

- [ ] **Step 1: Write the failing test:** `tokens.css` indeholder `--accent: #ff7a3d`, `--bg: light-dark(#fbf8f4, #17121a)`, `--shadow-book: 7px 0 12px -5px rgba(0,0,0,.4)`, ingen danske navne og ikke teksten `claude.ai`. `BOOK_PALETTE` har ni farver, og nummer 5 er `#1f5c57`, `#f0c987`, `#fdf3e4`.
- [ ] **Step 2:** Kør: FAIL. Skriv `import-tokens.mjs`, som læser `privat/kilder/ds-tokens.json` én gang, og commit kun resultatet. Kør: PASS.
- [ ] **Step 3:** Skelet med ruten `/`. Vite-tilstande er `development`, `e2e`, `qa` og `production`; `appVersion` kommer fra `VITE_APP_VERSION`. Temaet følger Mac'en. `base.css` har fokusring, `prefers-reduced-motion` og 16 px felter fra `ds-bundle.css` linje 1–25.
- [ ] **Step 4:** Kør `npx vite build --mode production` og se siden i browseren i lyst og mørkt tema. Forventet: skrifterne hentes fra appen selv, ingen fejl i konsollen. Commit `feat: add app shell and design tokens`.

### Task 4: Lint og kontrolprogrammet

**Files:** Create: `eslint.config.js`, `eslint.fast.config.js`, `eslint/no-danish-outside-texts.js`, `.prettierrc.json`, `vitest.config.ts`, `scripts/check.mjs`, `scripts/checks/{colors,suppressions,tests-policy,public-content,licenses,no-ai,build-output}.mjs`, `.gitleaks.toml`, `osv-scanner.toml`, `tests/scripts/checks.test.ts`, `tests/fixtures/violations/`

**Interfaces:**
- Produces: hvert modul i `scripts/checks/` eksporterer `run({root: string}): Promise<{file: string, line?: number, message: string}[]>`. `node scripts/check.mjs [--quick] [--only=a,b] [--json]` med exitkode 0 eller 1. Efter grønt skrives kodens fingeraftryk i `.cache/check-<quick|full>.json`; `fingerprint(): Promise<string>` ligger i `scripts/lib/fingerprint.mjs`.

- [ ] **Step 1: Write the failing tests:** Én fil pr. overtrædelse i `tests/fixtures/violations/`, og for hver en test, der forventer netop den fejl. Den samme rettede fil giver ingen fejl.

| Kontrol | Skal afvises |
|---|---|
| eslint | atom importerer organisme; `firebase/firestore` i en komponent; `v-html`; `const bøger`; dansk tekst i en template |
| colors | `#ff0000`, `rgb(`, `hsl(` i `src/components/` |
| suppressions | `NOSONAR`, `@ts-ignore`, `@ts-nocheck`, `eslint-disable`, `v8 ignore` |
| tests-policy | `it.skip`, `test.only`, `toMatchSnapshot`, `retries: 1`, seks browsertests |
| public-content | `privat/x`, `id="eeyorear"` uden for `tests/fixtures/copy/`, `claude.ai/artifact`, mailadresse uden for `example.com` og noreply, servicekonto-JSON, fil over 500 KB, billede uden for `public/` og `docs/guide/billeder/` |
| licenses | pakke med `GPL-3.0`. Tilladt: MIT, ISC, Apache-2.0, BSD-2/3, 0BSD, BlueOak-1.0.0, CC0-1.0, CC-BY-4.0, Python-2.0, MPL-2.0, OFL-1.1. Pakkens egen licensfil kontrolleres også. Undtagelser, låst til præcis version: `eslint-plugin-sonarjs` (godkendt af Lars), `@sonarsource/analyzer-commons-configurations` og `deep-freeze` |
| no-ai | en afhængighed som `openai`, `@anthropic-ai/sdk`, `@google/genai`, `@ai-sdk/openai`, `ai` eller `langchain`; import af `firebase/ai`; adresser som `api.openai.com`, `api.anthropic.com` og `generativelanguage.googleapis.com` i `src/`, `index.html` eller `firebase.json`. Filer til Claude selv (`.claude/`, `CLAUDE.md`, `docs/`) er ikke omfattet |
| build-output | `demo-laesel`, `laesel-emulator-enabled` eller `ComponentGallery` i `dist/` til produktion |

Desuden: `it('reports red when a check crashes')`, hvor et modul kaster en fejl og exitkoden er 1.

- [ ] **Step 2:** Kør: FAIL. Implementér. `eslint` køres med `--no-inline-config`, så regler ikke kan slås fra i en fil. `eslint.fast.config.js` er den samme uden typeregler. Tekst i templates fanges med `vue/no-bare-strings-in-template`.
- [ ] **Step 3:** `check.mjs --quick` kører `vue-tsc` og `vitest --changed main`. Den fulde kører alt i tabellen, `vitest` med dækning, regeltests, browsertests, bygning, `gitleaks` (filer og historik), `osv-scanner`, `actionlint`, `zizmor --offline` og `npm ci --dry-run`. Uafhængige trin kører samtidig, højst halvdelen af maskinens kerner. Udskriften er dansk: status, tid, budget og de fem langsomste tests. Trin, hvis mapper endnu ikke findes, står som "ikke relevant endnu" og fjernes i den plan, der opretter dem.
- [ ] **Step 4:** Kør: PASS. Kør begge kommandoer på det rigtige projekt: grønne. Commit `feat: add deterministic checks`.

### Task 5: Emulatorer og udviklingsserver

**Files:** Create: `firebase.json`, `firebase.test.json`, `firestore.rules` (lukker alt), `scripts/dev.mjs`, `scripts/with-emulators.mjs`, `scripts/seed.mjs`, `.claude/launch.json`, `tests/scripts/dev.test.ts`

**Interfaces:**
- Produces: `npm run dev`; `node scripts/with-emulators.mjs --only=auth,firestore[,hosting] -- <kommando>`, som returnerer kommandoens exitkode.

- [ ] **Step 1: Write the failing tests:** Ingen port går igen mellem de to konfigurationer. `with-emulators` giver exitkode 3 videre, når kommandoen slutter med 3. Efter kørsel er portene 9210 og 8210 fri.
- [ ] **Step 2:** Implementér. `dev.mjs` starter emulatorerne med `--project demo-laesel --import .emulator-data --export-on-exit`, venter på dem, lægger testdata ind første gang og starter Vite. SIGTERM og SIGINT lukker begge pænt. Er en port optaget af en tidligere kørsel af `dev.mjs`, står dens procesnummer i `.cache/dev.pid`, og kun den stoppes. Er porten optaget af noget andet, forklares det på dansk.
- [ ] **Step 3:** Prøv i praksis: start `dev`, opret et dokument, kør `with-emulators` samtidig, stop med SIGTERM og start igen. Forventet: dokumentet findes stadig. Stop brat og start igen. Forventet: starter uden manuel oprydning. Data siden sidste start kan gå tabt ved brat stop; det skrives i `docs/kontroller.md`.
- [ ] **Step 4:** Mål tiden fra gemt `.vue`-fil til opdateret side. Forventet: under 1 s. Commit `feat: add local emulators and dev server`.

### Task 6: Spærring ved commit

**Files:** Create: `.githooks/pre-commit`, `.githooks/pre-push`, `scripts/pre-commit.mjs`, `tests/scripts/pre-commit.test.ts`

- [ ] **Step 1: Write the failing tests** i et midlertidigt git-repo: commit på `main` afvises, commit med en falsk privat nøgle afvises, commit af kode med typefejl på en branch lykkes, `git push origin HEAD:main` afvises.
- [ ] **Step 2:** Implementér med `gitleaks` på det, der er ved at blive gemt. Beskeder er danske og siger, hvad Claude skal gøre. Kør: PASS. Forventet tid: under 2 s.
- [ ] **Step 3:** Kør `npm run check` og `npm run check:quick`, og skriv tiderne i `docs/kontroller.md`. Commit `feat: guard commits`.
