# Kontroller

## Den hurtige og den fulde kontrol

- **`npm run check:quick`** ser på typerne, leder efter skjulte filer og kører de af appens tests, som ændringerne siden `main` kan påvirke, også når man står på `main`. Uden ændringer på `main` køres alle. Den tager 2-4 sekunder efter en lille ændring og 7-10, når alt er ændret.
- **`npm run check`** kører resten med. Efter en almindelig ændring i appen tager den ca. 71 sekunder.
- **Kontrolprogrammets egne tests** (`tests/scripts/`) gør, at den fulde kontrol tager ca. 136 sekunder. `npm run check` springer dem over, når intet, de afhænger af, er ændret, siden de sidst var grønne på denne Mac, og siger det. Alt uden for appen (`src/`, `public/`), appens egne tests og dokumenterne tæller med: `scripts/`, `eslint/`, Git-kontrollerne, indstillingerne, pakkerne, værktøjerne og versionen af Node og Git. Efter en rød kørsel køres de altid igen.
- **`npm run check -- --all`** springer intet over. Den bruges på GitHub. `.cache/check-full.json` viser under `skipped`, om noget blev sprunget over.
- **To grænser for tiden:** `npm run check` må tage 90 sekunder, for den venter man på, før arbejde afleveres. `npm run check -- --all` må tage 180, for den er til GitHub og til ændringer af kontrolprogrammet, og de to tunge trin kører med vilje ikke samtidig. Kontrollen skriver, hvilken grænse der gælder.
- **Delt i job på GitHub:** `npm run check -- --all --part=<job>` kører trinene i ét job. Hvilke det er, står i `scripts/lib/parts.mjs`, og en test fejler, hvis et trin ikke står i præcis ét.
- **På GitHub** kommer CodeQL, nye pakker og SonarQube til. Se [Kontroller på GitHub](#kontroller-på-github).
- **Når en test er rød,** er svaret kort, fordi Claude læser det hele: højst 15 linjer om hver fejl og kun de fem første forklaret, uden sidens HTML og uden linjer fra pakkerne. Hele teksten ligger i `.cache/` i en fil for hvert trin, f.eks. `red-tests.txt`. Kontrollen skriver hvor. Den fil kan være lang, så søg i den.
- **`npm run check -- --only=browser`** kører browsertestene alene. I den fulde kontrol venter de på de andre tests og køres ikke, hvis de er røde.
- Er `scripts/`, `eslint/` eller en indstilling ændret, siger den hurtige kontrol, at den fulde skal køres.
- **Tests af komponenter** ligger i `tests/components/` og kører i en efterligning af en browser (happy-dom). De holder fast i, hvad man kan gøre, og hvad der sker med bøgerne, ikke i ord og udseende. Reglen `laesel/tests-as-a-user` afviser faste tekster, klasser og snapshots i dem, i `tests/composables/` og i `tests/browser/`. Den ser ikke en tekst, der først er lagt i en `const`, for sådan får opdigtede bøger navn.
- **Tests, der bruger emulatorerne,** ligger i `tests/rules/`, `tests/security/` eller `tests/emulator/`. De kører sammen med de andre tests i den fulde kontrol, så deres dækning tæller med. Alle tests kører i tilstanden `e2e` og rører aldrig øvedatabasen. Andre tests af appen, også af komponenter, får en fejl, hvis de prøver at bruge en emulator (`tests/no-emulators.ts`). Undtagelsen er `tests/scripts/dev.test.ts`, som afprøver selve start og stop. Den bruger kopier af projektet med egne porte og kører kun i den fulde kontrol.
- **Browsertests** bruger deres egen udgave af appen i `dist-e2e/`, bygget til emulatorerne. `dist/` er den, brugerne får.
- **Browsertests** ligger i `tests/browser/` og henter `test` fra `tests/browser/fixtures.ts`. Så fejler de, hvis browseren afviser noget på grund af sikkerhedsheaderne, og ved enhver fejl i konsollen. En fejl, testen selv fremkalder (f.eks. et afvist login), skrives med `expectConsoleError`. Hver test opretter sin egen bruger, for de kører samtidig. De fire brugerforløb og en test af forsiden er alt, der må være (højst fem tests). De ser også efter fejl i tilgængeligheden (axe) i lyst og mørkt tema på reolen, formularen, login og Din konto. Forløbene finder knapper og felter med ordene fra `src/texts/`. Det, flere af dem gør, ligger i `tests/browser/steps.ts`. De venter højst 15 sekunder på det, de skal se, og en test må tage 60. Trinnet tager 9-15 sekunder og 18-22, når Mac'en er travl. Målet er højst 20.
- **Små reoler i browsertests:** højst 150 bøger og æselører tilsammen. Firestores emulator sender kun sine sidste 200 beskeder igen, når browseren spørger en gang til, så en større reol kan mangle sin begyndelse og aldrig blive vist. Af samme grund kan `npm run dev` med en stor reol kræve, at siden genindlæses.
- **Vagten i `fixtures.ts`** prøves i `tests/scripts/browser-guard.test.ts` på små sider, der skal fejle. Kontrollen `tests-policy` afviser browsertests, der går uden om den: Playwright hentes kun dér, og `bypassCSP`, `newContext`, `browser` og lignende er forbudt. Alle tests skal ligge i `tests/browser/`, og `fixtures.ts` må kun give `test` og `expect` videre. En side fra appens adresse skal komme med præcis de regler, der står i `firebase.test.json`, også når testen selv svarer med `page.route`.
- **Vagten overser to ting med vilje:**
  - Billedet `https://www.google.com/images/cleardot.gif`. Firebase beder om det, når forbindelsen er væk. Sikkerhedsheaderne afviser det stadig, og det skal de blive ved med.
  - Status 400 fra Firestore-emulatoren om en forbindelse, den selv har givet et nummer (`SID`). Når den har travlt, glemmer den nogle gange en ny forbindelse, og Firebase åbner straks en anden. En forbindelse, der bliver afvist fra begyndelsen, tæller stadig som en fejl.
- **Det ser vagten ikke:** noget, browseren afviser inde i en worker, og fejl, der kommer efter testens sidste linje. Slut derfor med at vente på det, brugeren til sidst skal se.
- **Den byggede app** (`build-output`) må ikke indeholde noget fra udvikling og tests. Kontrollen leder også efter siden med alle komponenter, på ruten `component-gallery` og titlen `Komponentsiden`.
- **Skitser** i `src/sketches/` er fri for regler: ingen typer, ESLint, Prettier eller tests, og den hurtige kontrol ser dem ikke. Nøgler og privat indhold bliver stadig fundet. Den fulde kontrol (`sketches`) afviser dem, så de ikke kommer på `main`.
- **Kun med `npm run dev`:** siden `/sketches` og øveloginet, der logger ind af sig selv, ligger i `src/dev/`. Vite sætter dem ind (`scripts/lib/dev-pages.mjs`), når udviklingsserveren kører, og en bygning stopper, hvis appen henter noget fra `src/dev/` eller `src/sketches/`. `tests/scripts/dev-pages.test.ts` bygger appen i alle udgaver, også med forkerte indstillinger.
- **`src/composables/`** er til tilstand, som flere komponenter deler, uden Firebase. Kun organisms, templates og pages må bruge den, og den må kun hente fra `src/logic/`, `src/data/` og `src/texts/`.
- **Sider hentes ikke først, når de skal bruges.** En fane, der var åben før en udgivelse, ville bede om en fil, der er væk. En regel for `src/router.ts` afviser det, undtagen for siden med alle komponenter.
- **Claudes opsætning** (`harness`) ser på `CLAUDE.md`, `.claude/` og `.mcp.json`: ukendte felter, filer, der ikke findes, og længden. Kun navne på filer i kodeskrift bliver slået efter, ikke dem i kodeblokke og links. Et produktnavn, der ligner en fil, skrives uden kodeskrift.
- **RTK** forkorter det, nogle Git-kommandoer svarer Claude. Projektets egen hook forkorter kun `git status`, `git log`, `gh pr list` og `gh pr view`. Har brugeren selv RTK på sin Mac, kan også en lang `git diff` mangle noget. Skal alt med, bruges `git diff-tree -p --merge-base`.
- **Tre steder har en undtagelse:** Firebases web-nøgle må kun stå i `src/data/firebaseConfig.ts`, danske værdier fra det gamle kopiformat kun i `src/data/copyFormatValues.ts`, og `package-lock.json` må fylde over 500 KB.
- **Det ses ikke:** dansk tekst uden æ, ø og å, der ligger i en konstant i `<script>`, og farvenavne, der ligger i en variabel.
- **Kendt fejl uden forklaring:** 2026-12-30 stoppede en test i `tests/scripts/dev.test.ts` én gang med "Emulatorerne kunne ikke starte", mens Mac'en var hårdt belastet. Den er ikke set i over 30 kørsler siden. Sker det igen, viser testens fejl nu de sidste linjer af loggen.

## Opdateringer

- **Appens pakker:** Dependabot samler nye versioner i én pull request om måneden. Den ændrer aldrig en beskyttet fil.
- **Actions i workflows og værktøjerne til kontrollerne:** Lars gør det selv hvert kvartal i en almindelig pull request, som Jannie godkender. Så er der altid en forfatter, der ikke selv kan godkende. Se versionerne på hver actions side under Releases, og skriv det fulde nummer på commit'et. `firebase-tools` skiftes to steder: i roden og med `npm install --package-lock-only --ignore-scripts` i `scripts/firebase-tools/`, efter at versionen er rettet i mappens `package.json`. Googles tjekliste i `.claude/skills/firebase-security-rules-auditor/` opdateres samtidig: læs ændringerne på den adresse, der står øverst i filen, kopiér teksten ind, og ret nummeret på commit'et. Værktøjernes nye versioner skrives både i `package.json` (med `npm install`), i `scripts/check-tools.json` og, for dem uden for npm, i `scripts/tools.json`.
- **Sikkerhedshuller:** GitHub viser en advarsel under "Security and quality", og `npm run check` bliver rød ved alvorlige huller i pakkerne. Vent ikke på næste måned.

## Kontroller på GitHub

`.github/workflows/checks.yml` kører på hver pull request, når noget lander på `main`, og før hver udgivelse. `main` kræver kun jobbet **Klar til main** (`all-checks` i filen).

| Job | Ser på |
|---|---|
| **Regler** | Alt det, der kan afgøres uden at køre kode fra ændringen: typer, regler, nøgler, pakker og workflows |
| **Appen** | Appens tests, bygningen og browsertestene |
| **Kontrolprogrammet** | Kontrollernes egne tests |
| **CodeQL** | Farlige mønstre i koden og i workflows. Ethvert fund gør jobbet rødt |
| **Nye pakker** | Kendte sårbarheder i de pakker, en pull request tilføjer |
| **SonarQube** | Kravet "Sonar way", og om nogen har accepteret et fund, der ikke står i `sonar-accepted.json` med en grund |
| **Klar til main** | Rød, hvis et af de andre er rødt, afbrudt, væk eller sprunget over uden en kendt grund |

- **"Ikke slået til endnu"** er en kendt grund: CodeQL og nye pakker kræver et offentligt repo, og SonarQube kræver variablen `SONAR_PROJECT_KEY`. En release sammenlignes ikke med `main` og sendes ikke til SonarQube.
- **Klar til main kan ikke gøres grøn ved at fjerne et job.** Listen over job står både i workflowet, i `scripts/github/all-checks.mjs` og i `tests/scripts/github.test.ts`.
- **Et accepteret fund i SonarQube** skrives i `sonar-accepted.json` med regel, fil, besked og grund. Filen er beskyttet. To ens fund skal stå der to gange. Listen og indstillingerne i `sonar-project.properties` læses fra `main`, så en ny linje skal lægges på `main` i sin egen pull request, før den gælder for ændringen med fundet.
- **Dobbeltkode måles ikke** i de to lister med feltnavne (`src/texts/copy.ts` og `src/data/copyFormatValues.ts`). De har samme form med vilje, og hvert nyt felt på en bog ville gøre kontrollen rød.
- **Låsene i workflows** (`workflow-locks`): Kun jobbet, der udgiver, må bede Google om adgang. De tre workflows, der udgiver, kalder `deploy.yml` på `main` hos repoets ejer. `pull_request_target` og `workflow_run` er forbudt, og intet gemmes mellem kørsler.
- **Det kan en test stadig forfalske:** Tests er kode og kører på samme maskine som det, der tæller dem. En ondsindet test kunne derfor få jobbet **Appen** til at se grønt ud: tests, dækning, bygning og browsertests. Den kan ikke nå de andre job, ikke Google og ikke det, der bliver udgivet, for appen bygges igen i et job uden tests. Værnet er, at en test læses, før den kommer på `main`.
- **En tilbagerulning i produktion** går kun til en version, der har været i QA og ude hos brugerne. Er kørslerne slettet på grund af alder, se de [kendte grænser](beslutninger.md).
- **En tilbagerulning** kører de samme kontroller på den gamle version, men dommen fældes af `main`. Kendte sikkerhedshuller i pakker og nye fund fra CodeQL bliver fortalt og stopper ikke. Et job eller et værktøj, der er kommet til siden, springes over.
- **Hvor pakkerne kommer fra** (`packages`): Hver pakke i `package-lock.json` skal hentes fra npm under sit eget navn og sin egen version og have en kontrolsum. Fire pakker må ligge under et andet navn, og de står i kontrollen. `package.json` må kun have kendte felter og bestemte versioner. På GitHub kører den, før noget installeres. `.npmrc` får desuden npm selv til at afvise alt andet end npm.
- **Versionerne af værktøjerne til kontrollerne** står i `scripts/check-tools.json`, som er beskyttet. `packages` sammenligner dem med `package.json` og `package-lock.json`. `package.json` er ikke selv beskyttet, så en ny pakke til appen kræver ikke Lars.
- **Det, der udgiver,** har sin egen beskyttede mappe, `scripts/firebase-tools/`. Kun derfra installeres der noget i det job, der kan bede Google om adgang, og hver pakke er låst. På Mac'en bruger emulatorerne `firebase-tools` fra roden. `packages` fejler, hvis de to ikke har samme version.
- **Kendt grænse:** De andre værktøjers egne pakker er ikke låst på den måde. En ændring i `package-lock.json` kan give for eksempel ESLint eller Vite en anden version af en pakke, de bruger, så længe den findes på npm. En forgiftet version kunne ændre svaret fra en kontrol eller det, Vite bygger. Den kan ikke nå Google. Se derfor efter i en pull request, om `package-lock.json` er ændret, uden at `package.json` er det.
- **Indstillinger til værktøjerne** (`settings-files`): ESLint, Prettier, Vite, Vitest, Playwright og TypeScript har hver sin fil i roden. Kontrollerne giver værktøjet filen ved navn, og en ekstra fil af samme slags afvises overalt i projektet. Ellers kunne `src/eslint.config.js` slå reglerne fra.
- **Beskyttede filer** står i `scripts/protected-files.json` og i `.github/CODEOWNERS`. En test fejler, hvis de er forskellige, eller hvis en ny indstillingsfil i roden mangler.
- **To undtagelser i `.github/zizmor.yml`:** `deploy.yml` kaldes på `main` og ikke på et fast nummer, for andet afviser Google. Og `./` bruges i stedet for `$/`, til `actionlint` kender `$/`.
- **Efter en udgivelse** ser `verify-live.mjs` på den rigtige adresse: version, commit, miljø, sikkerhedsheadere, og at siden og dens filer kan hentes.
- **På GitHub:** Kontrollerne kørte første gang 2026-12-30, på Linux og Node 24, og blev grønne på 4½ minut. CodeQL, nye pakker og SonarQube er ikke prøvet, for de kræver et offentligt repo eller en opsætning.

## Adgangsreglerne til databasen

- **`firestore.rules`** giver kun en bruger adgang til sine egne data og kontrollerer hvert felt, når noget gemmes. `tests/rules/` fejler, hvis felter, grænser eller faste valg ikke passer med `src/logic/`, eller hvis en samling mangler i `USER_COLLECTIONS`.
- **Det kan reglerne ikke se:** hvad der står inde i `previousReads` (kun at det er en liste på højst 100), værdierne i `goalsByYear` (kun årstallene), og om noget i en liste med id'er er andet end tekst, f.eks. et tal. De to første kan derfor rumme meget lang tekst, op til Firestores grænse på 1 MiB pr. dokument. Der er heller ikke noget loft over antallet af dokumenter. Det gælder kun brugerens egne data. En anden enhed, der stadig er logget ind, kan skrive i op til en time, efter at kontoen er slettet.
- **Plads til flere felter:** Firestore evaluerer højst 1.000 udtryk. En bog med alle felter bruger ca. 730 i emulatoren. Målt 2026-12-30 var der plads til 54 små udtryk mere, og et nyt tekstfelt bruger 4 af dem. I emulatoren tælles hver bog for sig, også når 200 gemmes på én gang. Firebases dokumentation siger ikke, om det også gælder i den rigtige database, så det skal prøves i QA.

## Sikkerhedsheadere

- **`firebase.json`** har to udgaver af appens hosting, `qa` og `production`. De er ens, bortset fra at QA beder søgemaskiner om at holde sig væk. Alt står også i `tests/scripts/hosting.test.ts`, så en ændring skal laves begge steder med vilje. Bliver reglerne mere åbne, skal ejeren sige ja først.
- **`firebase.test.json`** er lavet af den til `production` og tilføjer kun emulatorernes adresser. Er `firebase.json` ændret, så kør `node scripts/make-test-hosting.mjs`. Indtil da er browsertestene røde. Den kan ikke udgives ved en fejl.
- **Browseren gemmer kun filerne i `assets/`,** som får et nyt navn, når de ændres. Mangler en af dem, svarer hosting 404 med siden `public/404.html` og ikke med forsiden. Dens tekst ligger i selve filen, for den virker uden appen.
- **I koden:** Ingen `style="..."` eller `<script>` med indhold i `index.html`. Vues `:style` virker. Zod må ikke lave kode af tekst; det er slået fra i `src/logic/schemas.ts`.
- **Kommer der nye tjenester til,** skal deres adresser med i reglerne. Det gælder f.eks. Firebase App Check.
- **Ikke prøvet endnu:** headerne på den rigtige Firebase Hosting og login med Google dér. Det skal ske i QA. Se også dér, at en fil, der mangler i `assets/`, svarer med `Cache-Control: no-store`. I emulatoren gør den ikke, for dér vinder reglen for `assets/`.

## Spærring ved commit og push

Git kører kontroller fra `.githooks/`, som `npm run setup` slår til:

- **Ved commit, og ved et merge, der laver sit eget commit:** ikke på `main`, ingen filer i `privat/`, ingen `.env`-filer, nøgler til servicekonti eller filer, der er lavet til nøgler (`.p12`, `.pfx`, `.jks`, `.keystore`, `.pem`, `.key`, `.p8`), ingen filer over 500 KB (undtagen `package-lock.json`), ingen pakkede filer (zip, gz og lignende) og ingen hemmelige nøgler i det, der er ved at blive gemt. Typefejl og fejlende tests stopper ikke et commit, så halvfærdigt arbejde kan gemmes på en branch.
- **Ikke stoppet lokalt:** fast-forward, cherry-pick og revert kan flytte `main` uden kontrol. Et push til `main` afvises stadig.
- **Ved push:** aldrig til `main` (undtagen første gang, når GitHub endnu ikke har nogen `main`) og ingen tags, der starter med `v`.
- **Hvad nøglesøgningen ikke kan se,** hverken ved commit eller i den fulde kontrol: indhold, der først skal pakkes ud (for eksempel tekst gemt komprimeret inde i et billede eller en PDF), og tekst gemt som UTF-16. Gennemgangen af historikken i den fulde kontrol ser desuden ikke i binære filer, billeder (også `.svg`), PDF-filer, skrifttyper (f.eks. `.woff2`), kendte biblioteker som `jquery.min.js`, `bootstrap.min.js` og `swagger-ui.js` (men ikke alle `.min.js`-filer), `package-lock.json`, `pnpm-lock.yaml`, `poetry.lock`, `yarn.lock`, `go.sum`, `node_modules/` og filer, der hedder noget med `gitleaks.toml`. Dér opdages en nøgle kun, så længe filen stadig findes.
- **Mangler gitleaks eller Node,** eller går kontrollen i stykker, afvises det. Kør `npm run setup`.
- Kontrollerne kan omgås med `--no-verify`, så de er ikke en lås; den rigtige spærring ligger på GitHub.

Målt 2026-12-30 på Mac'en fra forsøgene nedenfor, mens den var i ro. Er den travl, kan det tage flere gange så længe.

| Kontrol | Tid | Grænse |
|---|---|---|
| Ved commit | under 1 s | 2 s |
| `npm run check:quick` efter en lille ændring | 2-4 s | 10 s |
| `npm run check:quick`, når alt er ændret | 7-10 s | 10 s |
| `npm run check` efter en ændring i appen | 71 s | 90 s |
| `npm run check`, også med kontrolprogrammets egne tests | 136 s | 180 s med `--all` |

## Appen på Mac'en med øvelogin og øvedatabase

- **Start:** `npm run dev`. Appen åbner på http://localhost:5173. Øveloginet er Anna (anna@example.com); adgangskoden står i `scripts/seed.mjs` og virker kun her. Har Anna ingen bøger, lægges 25 opdigtede bøger og nogle æselører ind (`scripts/practice-books.mjs`). Har Anna bare én bog, røres intet.
- **Stop:** Ctrl+C, eller stop forhåndsvisningen i Claude. Testdata gemmes i `.emulator-data/current`, og kopien før ligger i `.emulator-data/previous`. En ny kopi tages først i brug, når den er hel. Er den nyeste kopi beskadiget, åbnes den før, og `npm run dev` siger det. Den beskadigede flyttes til `.emulator-data/damaged`.
- **Startes den to gange,** gemmer og stopper den første, og den nye tager over.
- **Stop Læsel, før Mac'en slukkes eller genstartes.** Stoppes alle programmerne på én gang, går det tabt, der er lavet siden sidste stop. Den sidst gemte kopi bevares, og næste start rydder selv op.
- **Brat stop:** Lukkes kun `npm run dev` brat, gemmes testdata alligevel. Stopper databasen af sig selv, stopper Læsel også og siger det. Så går det tabt, der er lavet siden sidste stop.
- **Mappen `.cache/`** må slettes når som helst, også mens Læsel kører. `.emulator-data/` må ikke.
- **Port optaget:** Er det et andet program, står dets navn og nummer i beskeden. Det bliver aldrig stoppet af `npm run dev`.
- **Fejl:** Beskeden viser, hvor logfilerne ligger. Efter en fejl er det `.emulator-data/work-failed/` for appen og `.cache/emulators/test-failed/` for kontrollerne. De bliver der til næste fejl. Mens Læsel kører, er det `.emulator-data/work/emulators.log`.
- **Kontrollerne** har deres egne emulatorer på andre porte og rører ikke øvedatabasen: `node scripts/with-emulators.mjs --only=auth,firestore -- <kommando>`. Kommandoen og alt, den har startet, stoppes sammen med emulatorerne, senest efter 3 sekunder.

Prøvet 2026-12-30 på Mac'en fra forsøgene nedenfor:

| Prøve | Resultat |
|---|---|
| Fra `npm run dev` til klar | 2,3-2,6 s |
| Stop med SIGTERM, til alt er væk | 0,6 s |
| Dokument oprettet, `with-emulators` kørt samtidig, stop og start igen | Dokumentet findes |
| `npm` og `dev.mjs` stoppet brat, start igen | Klar efter 2,5 s, dokumentet findes |
| Også `keeper.mjs` stoppet brat, start igen | Starter uden oprydning, det nyeste er tabt |
| SIGTERM til alle programmerne på én gang, tre gange (efterligner, at Mac'en slukkes; ikke prøvet med en rigtig nedlukning) | Det nyeste er tabt, den sidst gemte kopi findes, starter uden oprydning |
| Fra gemt `.vue`-fil til opdateret side i Chromium, fem gange | 189-195 ms |

## Spærringer prøvet med en bevidst fejl

Prøvet 2026-12-30 på Mac'en i en klon af projektet, én fejl ad gangen. Intet blev pushet eller udgivet: Spærringen ved push og vagten foran Claude fik kun den tekst, som Git og Claude ville have givet dem.

| Fejl | Stoppet af |
|---|---|
| Opdigtet nøgle i en fil | Nøgler i filerne |
| Test, der springes over | Regler for koden |
| Kontrol slået fra i en fil | Kontroller slået fra |
| En pakke til AI, og et kald til en AI-tjeneste | Ingen AI i appen |
| Rå HTML på en side | Regler for koden |
| En farve uden for designet | Farver |
| Appen bruger en skitse | Regler for koden |
| Et trin i et workflow uden fast version | Workflows, sikkerhed |
| Alle må læse alle bøger i `firestore.rules` | 148 røde tests af adgangsreglerne |
| En fil med hemmelige indstillinger, og en nøgle i et commit | Spærring ved commit |
| Push til `main`, og et tag, der starter med `v` | Spærring ved push. Et push til en anden branch slipper igennem, som det skal |
| Claude kører `firebase deploy`, pusher til `main`, bruger `--no-verify` eller `gh pr merge` i en anden form end den, vi bruger | `guard.mjs` |
| Claude udgiver gennem Firebases egen MCP-server | Serveren er ikke sat op i projektet, og `.claude/settings.json` forbyder dens værktøjer til login, udgivelse og ændring af data. Læst, ikke prøvet |
| Claude starter et af opsætningens scripts i `scripts/start/` | `guard.mjs`, og scriptet stopper selv uden et menneske ved terminalen |
| Claude gør repoet offentligt, flytter det eller sletter det med `gh api` eller `curl` | `guard.mjs` |
| Claude laver en release med `gh release create` | Appen spørger først. `/udgiv` bruger `gh release edit`, som er tilladt, og produktion venter stadig på Jannies knap |

## Prøver, der mangler

Skriv dato og resultat her, når de er taget. Hvad der skal ske, står i de to dokumenter.

| Prøve | Dato | Resultat |
|---|---|---|
| Låsene på GitHub og hos Google, forsøg 1-13 ([flytning.md](flytning.md#8-forsøg)) | ikke prøvet | |
| Appen i QA ([opsaetning.md](opsaetning.md#5-prøv-i-qa)) | ikke prøvet | |
| Opsætningens scripts på rigtige konti. `tests/scripts/start.test.ts` prøver dem kun mod et opdigtet GitHub og Google | ikke prøvet | |

- **Kendt hul:** Claudes nøgle handler som sin ejer og kan teknisk set godkende en andens ændring i en beskyttet fil. `guard` afviser det gennem `gh`, `gh api`, appens terminal, GitHub-værktøjer, Chrome og styring af skærmen. Det dækker ikke den indbyggede browser og Playwright, hvis nogen logger ind på GitHub dér, eller en connector, hvis navn og værktøjer hedder noget helt andet. Log derfor aldrig ind på GitHub i Claudes browser.
- **Ikke bekræftet:** at Google afviser andre branches og tags, før forsøg 6 er taget.

## Forsøg

Kørt 2026-12-29 på en Mac med Apple M2 (8 kerner, 16 GB), macOS 27.0.1. Node var v26.8.1, ikke projektets 24.24.0. Forsøgsfilerne lå uden for repoet og er slettet.

### 1. Sonarjs i `.vue`

- **Prøvet:** en `if` med to ens grene i en `.vue`-fil og i en `.ts`-fil, med `sonarjs.configs.recommended` og `vue-eslint-parser`.
- **Kommando:** `eslint src/<fil>`
- **Resultat:** `sonarjs/no-all-duplicated-branches` meldes i begge (exit 1). Med forskellige grene: ingen fejl (exit 0).
- **Afgør:** sonarjs-reglerne bruges på både `.ts` og `.vue`.
- **Licens:** licensfilen i `eslint-plugin-sonarjs` 4.2.3 (Sonar Source-Available License v1.0) er en anden end den, `package.json` oplyser (LGPL-3.0-only). Lars godkendte brugen 2026-12-29. En ny version gør kontrollen rød, så licensen bliver læst igen.

### 2. Hvor lang tid tager `eslint` på én fil

- **Prøvet:** en `.vue`-fil på 124 linjer, fem kørsler efter hinanden med vue- og TypeScript-reglerne.
- **Kommando:** `node node_modules/eslint/bin/eslint.js src/ShelfList.vue`
- **Skift af opsætning:** forsøgets `eslint.config.js` læste miljøvariablen `MODE`. Den stod til `base`, `sonar` og `typed` i tabellens tre rækker. Alt andet var ens.
- **Resultat** (sekunder, Macen var samtidig belastet af andet arbejde):

| Opsætning | Fem målinger | Median |
|---|---|---|
| Uden sonarjs, uden typer | 0,72 0,36 0,34 0,36 0,35 | 0,36 |
| Med sonarjs, uden typer | 0,68 0,55 0,50 0,50 0,51 | 0,51 |
| Med sonarjs, med typer | 0,90 0,87 0,90 0,90 0,92 | 0,90 |

- Til sammenligning (median): `eslint --version` 0,07 s, kun indlæsning af sonarjs-pakken 0,27 s.
- Opstarten fylder mest. Sonarjs koster ca. 0,15 s, og ifølge `TIMING=8` er selve reglerne kun få hundrededele af et sekund.
- **Kontrol:** et glemt `await` meldes kun med typer (`no-floating-promises`), så typeoplysningerne var slået til. Med `void` foran: ingen fejl.
- **Afgør:** hookens konfiguration (`eslint.fast.config.js`) beholder sonarjs og kører uden typeoplysninger. 0,51 s ligger under hookens grænse på 2 s.
- **Målt igen 2026-12-29 med projektets egne regler** på en side i `src/components/pages/`, fem kørsler: 0,52 0,61 0,52 0,47 0,48 s, median 0,52 s (`node node_modules/eslint/bin/eslint.js -c eslint.fast.config.js <fil>`).
- **Ikke bekræftet:** tiden, når appen er vokset. Regler, der kræver typer, må forventes ikke at virke i hookens konfiguration; de fanges kun af `check`, for `check:quick` kører ikke ESLint.

### 3. `vue-tsc` med TypeScript 6.0.3

- **Prøvet:** et lille projekt (to `.vue`, én `.ts`), der henter vue, vue-router, firebase og zod. `vue-tsc` 3.4.5.
- **Kommando:** `vue-tsc --noEmit -p tsconfig.json`
- **Resultat:** en stavefejl i en template meldes (TS2551), og en forkert type til en underkomponent meldes (TS2322). Uden fejl: exit 0. Tre kørsler: 0,60 0,56 0,54 s.
- **`skipLibCheck`:** målingerne er med `true`. Med `false` fejler Firebases typer (`Cannot find namespace 'Temporal'`), medmindre `esnext.temporal` står i `lib`; så tager det ca. 1,8 s.
- **Inkrementel** (`--incremental --tsBuildInfoFile`): virker. Filen skrives, fejl meldes også ved næste kørsel uden ændringer, forsvinder når de rettes, og en ændret prop-type i en underkomponent giver fejl i den uændrede forælder. Gevinsten var lille: 0,48 og 0,49 s mod 0,60, 0,56 og 0,54 s uden (median 0,56 s).
- **Afgør:** `vue-tsc` kører i `check:quick` (budget 10 s), uden inkrementel tilstand. `tsconfig.base.json` sætter `skipLibCheck: true`. Typerne kontrolleres i to halvdele: `tsconfig.app.json` til browseren, uden Nodes typer, og `tsconfig.node.json` til tests, scripts og opsætning.
- **Ikke bekræftet:** tiden, når appen er vokset.

### 4. Emulatorer med JRE fra `.tools/`

- **Prøvet:** auth på port 9210 og Firestore på 8210 med Temurin JRE 25.0.5.1+2 først i `PATH`.
- **Kommando:** `firebase emulators:exec --project demo-laesel --only auth,firestore 'node probe.mjs'`
- **Resultat:** oprettelse af en testbruger virker, Firestore kan skrive og læse, og en anonym læsning afvises (403). Java-processen kom fra `.tools/`. Start, prøve og stop tog 3 s, når emulatoren var hentet.
- **Kontrol:** uden JRE'en fra `.tools/` stopper kommandoen med `Unable to locate a Java Runtime`.
- **Afgør:** JRE er nok; `tools.json` ændres ikke.
- **Placering:** Firestore-emulatoren (133 MB) hentes som standard til `~/.cache/firebase/emulators`. Når `FIREBASE_EMULATORS_PATH` peger på `.tools/firebase-emulators`, ligger den i projektmappen i stedet. `scripts/lib/emulators.mjs` sætter variablen.
- **Ekstra port:** Firestore åbner også en websocket-port, som standard 9150. Den er 9160 i `firebase.json` og 9260 i `firebase.test.json`, så de to sæt emulatorer kan køre samtidig.
