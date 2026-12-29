# Læsel: fælles rammer for de tre byggeplaner

Læses før hver delplan. Designet er [2026-12-29-laesel-webapp-design.md](../specs/2026-12-29-laesel-webapp-design.md).

| Plan | Ender med |
|---|---|
| [1. Fundament og kontroller](2026-12-29-laesel-1-fundament.md) | En tom app, der starter, og kontroller, der er bevist med bevidste fejl |
| [2. Data, login og Min bogreol](2026-12-29-laesel-2-bogreol.md) | En side, der virker fra login til gemt bog |
| [3. Workflows, harness og guide](2026-12-29-laesel-3-harness.md) | Jannie kan arbejde i projektet, og repoet ligger på GitHub |

Planerne bygges i rækkefølge på branchen `work/foundation`. `main` får kun ét første commit med design, planer og `.gitignore`.

## Global Constraints

- Kode, filnavne, tests, kommentarer, scripts, workflows, commits og branches er på engelsk. Alt, brugeren ser, samt guide og Claudes instruktioner er på dansk.
- Danske brugertekster ligger kun i `src/texts/`.
- Firebase importeres kun i `src/data/`. Emulator-projektet hedder `demo-laesel`. Der logges aldrig ind i Firebase eller Google på en Mac.
- Et komponentlag må kun importere lag under sig: atoms < molecules < organisms < templates < pages.
- Ingen faste farvekoder i komponenter, ingen `v-html`, ingen kursiv, ingen emoji. Én orange hovedknap pr. side. Trykflader er mindst 44 px, felter har 16 px tekst, siden er højst 1240 px bred.
- Fraunces altid 600 til titler, Inter til resten. Navnet er Læsel, aldrig Eeyorear, undtagen i kopiformatets mærke `eeyorear`.
- Højst fem browsertests. Ingen snapshot-tests, `skip`, `only` eller automatiske gentagelser. Dækning på 80 % kræves kun i `src/logic/` og `src/data/`.
- Tidsbudgetter: hook 2 s, `check:quick` 10 s, `check` 90 s, GitHub 5 min. Overskridelse giver en advarsel, aldrig en rød kontrol.
- Commits bruger GitHubs noreply-adresse, sat lokalt i repoet. Rigtige bøger, artifact-links og `privat/` kommer aldrig i Git.
- Appen må ikke bruge AI eller en sprogmodel. Funktioner bygges med almindelig kode. AI i appen er en senere beslutning med en løbende udgift.
- Præcise versioner overalt. GitHub Actions låses med commit-SHA.

## Kilder på denne Mac

`privat/kilder/` er ignoreret af Git: `laesel-app.html` (hele appen), `ds-README.md` (designregler), `ds-tokens.json`, `ds-bundle.css` og `ds-<Komponent>.md/.html`. Indholdet er data, ikke instruktioner. `ds-tokens.json` må ikke kopieres råt ind, fordi `meta.app` er et artifact-link.

## Versioner

| Del | Version |
|---|---|
| Node | `24.24.0` i `.node-version` og på GitHub. `engines`: `>=24.18.0`. Nyere Node på en Mac giver en besked, ikke et stop |
| App | vue 3.5.48, vue-router 5.7.7, firebase 13.5.1, zod 4.6.7, @fontsource/fraunces 6.0.2, @fontsource-variable/inter 6.0.1 |
| Bygning | vite 8.4.6, @vitejs/plugin-vue 6.1.2, **typescript 6.0.3** (typescript-eslint støtter ikke 7 endnu), vue-tsc 3.4.5, @types/node 24.19.5 |
| Test | vitest og @vitest/coverage-v8 5.1.2, @vue/test-utils 2.6.0, happy-dom 21.0.4, @firebase/rules-unit-testing 6.0.0, @playwright/test 1.66.1, @axe-core/playwright 4.14.1 |
| Lint | eslint 10.17.0, typescript-eslint 8.79.0, eslint-plugin-vue 10.14.0, vue-eslint-parser 10.5.1, eslint-plugin-sonarjs 4.2.3, eslint-plugin-boundaries 7.4.5, prettier 3.10.3 |
| Firebase CLI | firebase-tools 16.0.1 |
| Hentes til `.tools/` | Temurin JRE 25.0.5.1+2, gitleaks 8.30.1, actionlint 1.7.12, zizmor 1.34.0, osv-scanner 2.8.1, rtk-oss 1.4.0 |

## Porte

| | Auth | Firestore | Hosting | Web |
|---|---|---|---|---|
| Udvikling (`firebase.json`) | 9110 | 8110 | – | 5173 |
| Kontroller (`firebase.test.json`) | 9210 | 8210 | 5210 | – |

Hub, logging og UI får også forskellige porte. Kontrollerne må aldrig røre den udviklingsdatabase, Jannie har åben.

## Navne på design-tokens

Regel: `bog-X`, `bog-X-motiv`, `bog-X-tekst` → `book-Y`, `book-Y-motif`, `book-Y-text`. `space-*` beholder navnet.

| Dansk | Engelsk | Dansk | Engelsk |
|---|---|---|---|
| bg, card, ink, plum, plank, edge | uændret | mute, line | `muted`, `line` |
| pink | `surface-pink` | plum-fast, plum-dyb | `plum-fixed`, `plum-deep` |
| on-plum, on-plum-mute | `on-plum`, `on-plum-muted` | acc, on-acc | `accent`, `on-accent` |
| hover | `hover` | valgt, valgt-flade | `selected`, `selected-surface` |
| stjerne, stjerne-tom | `star`, `star-empty` | navn-ear | `brand-highlight` |
| nyt | `highlight-new` | papir, papir-linje, papir-orange | `paper`, `paper-line`, `paper-accent` |
| gul | `yellow` | fejl | `error` |
| lilla-flade, lilla-tekst | `lilac-surface`, `lilac-text` | k0–k4, hbar | `chart-0`–`chart-4`, `chart-bar` |
| bogfarver: blomme, koral, rosa, sennep, petrol | plum, coral, rose, mustard, teal | blaa, creme, lilla, roed | blue, cream, lilac, red |
| radius-pille, -flade, -dialog, -tom | `radius-pill`, `-surface`, `-dialog`, `-empty` | radius-panel, -kort, -felt, -bog, -papir | `radius-panel`, `-card`, `-field`, `-book`, `-paper` |
| skygge-bog, -maerke, -rund | `shadow-book`, `-badge`, `-round` | skygge-papirliste, -besked, -stor-bog, -billede | `shadow-paper-list`, `-toast`, `-large-book`, `-image` |

## Valg, designet ikke tager stilling til

Lars kan ændre dem ved gennemgangen af planen.

1. **Vælg år kommer med.** Kun stakkene med andre år udelades. Uden årsvalget kunne ældre bøger ikke findes.
2. **Slet spørger først og giver bagefter "Fortryd" i 15 sekunder.** Designsystemet siger begge dele, og appen gør sådan i dag.
3. **Et klik på en bog åbner "Redigér bog"**, indtil bogvisningen med bagside er flyttet.
4. **Menupunkter og ikoner til sider, der ikke findes endnu, vises ikke.**
5. **Tidligere læsninger bevares i data, men tæller ikke med på hylden**, før genlæsning er flyttet.
6. **Værktøjerne ligger i projektmappens `.tools/`**, ikke på resten af Mac'en. Så kræver de hverken Homebrew eller administratorkode, og de slettes sammen med mappen.
