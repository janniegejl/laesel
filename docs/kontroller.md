# Kontroller

## Den hurtige og den fulde kontrol

- **`npm run check:quick`** ser på typerne, leder efter skjulte filer og kører appens egne tests. Den tager 1-2 sekunder.
- **`npm run check`** kører alt, også de tests, der afprøver selve kontrolprogrammet (`tests/scripts/`). Den tager ca. 15 sekunder. Er `scripts/`, `eslint/` eller en indstilling ændret, siger den hurtige kontrol, at den fulde skal køres.
- **Tests af komponenter** ligger i `tests/components/` og kører i en efterligning af en browser (happy-dom).
- **Tests, der bruger emulatorerne,** ligger i `tests/rules/`, `tests/security/` eller `tests/emulator/`.
- **Tre steder har en undtagelse:** Firebases web-nøgle må kun stå i `src/data/firebaseConfig.ts`, danske værdier fra det gamle kopiformat kun i `src/data/copyFormatValues.ts`, og `package-lock.json` må fylde over 500 KB.
- **Det ses ikke:** dansk tekst uden æ, ø og å, der ligger i en konstant i `<script>`, og farvenavne, der ligger i en variabel.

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
- **Resultat** (sekunder, Macen var samtidig belastet af andet arbejde):

| Opsætning | Fem målinger | Median |
|---|---|---|
| Uden sonarjs, uden typer | 0,72 0,36 0,34 0,36 0,35 | 0,36 |
| Med sonarjs, uden typer | 0,68 0,55 0,50 0,50 0,51 | 0,51 |
| Med sonarjs, med typer | 0,90 0,87 0,90 0,90 0,92 | 0,90 |

- Til sammenligning (median): `eslint --version` 0,07 s, kun indlæsning af sonarjs-pakken 0,27 s.
- Opstarten fylder mest. Sonarjs koster ca. 0,15 s, og ifølge `TIMING=8` er selve reglerne kun få hundrededele af et sekund.
- **Kontrol:** et glemt `await` meldes kun med typer (`no-floating-promises`), så typeoplysningerne var slået til. Med `void` foran: ingen fejl.
- **Afgør:** hookens konfiguration (`eslint.fast.config.js`) beholder sonarjs og kører uden typeoplysninger.
- **Målt igen 2026-12-29 med projektets egne regler** på `src/components/pages/StartPage.vue`, fem kørsler: 0,52 0,61 0,52 0,47 0,48 s, median 0,52 s (`node node_modules/eslint/bin/eslint.js -c eslint.fast.config.js <fil>`).
- **Ikke bekræftet:** tiden, når appen er vokset. Regler, der kræver typer, må forventes ikke at virke i hookens konfiguration; de skal fanges af `check:quick` eller `check`.

### 3. `vue-tsc` med TypeScript 6.0.3

- **Prøvet:** et lille projekt (to `.vue`, én `.ts`), der henter vue, vue-router, firebase og zod. `vue-tsc` 3.4.5.
- **Kommando:** `vue-tsc --noEmit -p tsconfig.json`
- **Resultat:** en stavefejl i en template meldes (TS2551), og en forkert type til en underkomponent meldes (TS2322). Uden fejl: exit 0. Tre kørsler: 0,60 0,56 0,54 s.
- **`skipLibCheck`:** målingerne er med `true`. Med `false` fejler Firebases typer (`Cannot find namespace 'Temporal'`), medmindre `esnext.temporal` står i `lib`; så tager det ca. 1,8 s.
- **Inkrementel** (`--incremental --tsBuildInfoFile`): virker. Filen skrives, fejl meldes også ved næste kørsel uden ændringer, forsvinder når de rettes, og en ændret prop-type i en underkomponent giver fejl i den uændrede forælder. Gevinsten var lille: 0,48 mod 0,55 s.
- **Afgør:** `vue-tsc` kører i `check:quick` (budget 10 s), uden inkrementel tilstand. `tsconfig.base.json` sætter `skipLibCheck: true`. Typerne kontrolleres i to halvdele: `tsconfig.app.json` til browseren, uden Nodes typer, og `tsconfig.node.json` til tests, scripts og opsætning.
- **Ikke bekræftet:** tiden, når appen er vokset.

### 4. Emulatorer med JRE fra `.tools/`

- **Prøvet:** auth på port 9210 og Firestore på 8210 med Temurin JRE 25.0.5.1+2 først i `PATH`.
- **Kommando:** `firebase emulators:exec --project demo-laesel --only auth,firestore 'node probe.mjs'`
- **Resultat:** oprettelse af en testbruger virker, Firestore kan skrive og læse, og en anonym læsning afvises (403). Java-processen kom fra `.tools/`. Start, prøve og stop tog 3 s, når emulatoren var hentet.
- **Kontrol:** uden JRE'en fra `.tools/` stopper kommandoen med `Unable to locate a Java Runtime`.
- **Afgør:** JRE er nok; `tools.json` ændres ikke.
- **Placering:** Firestore-emulatoren (133 MB) hentes som standard til `~/.cache/firebase/emulators`. Med `FIREBASE_EMULATORS_PATH` lagt i `.tools/firebase-emulators` bliver den i projektmappen. Scripts, der starter emulatorer, skal sætte den.
