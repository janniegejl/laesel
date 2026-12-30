# Læsel data, login og Min bogreol Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En bruger kan oprette sig, logge ind, passe sin bogreol, flytte en kopi ind og ud og slette sin konto, uden at kunne nå andres data.

**Architecture:** `src/logic/` er rene funktioner uden Vue og Firebase. `src/data/` er det eneste sted, der kender Firebase, og leverer composables. Komponenterne viser data og sender hændelser op.

**Tech Stack:** Vue 3, Firestore, Firebase Authentication, Zod 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-laesel-webapp-design.md` (afsnit 4, 5, 6 og 8). Opførsel, der ikke er beskrevet, findes i `privat/kilder/laesel-app.html`.

## Global Constraints

Se [fælles rammer](2026-12-29-laesel-0-faelles.md#global-constraints). De gælder for hver opgave.

## Beslutninger fra fundamentet

Kontrollerne håndhæver dem, så planen følger dem.

- **Danske værdier fra den gamle kopi** (`Børnebog`, `Kvinde` osv.) ligger i `src/data/copyFormatValues.ts`, den eneste kodefil, der må indeholde dem. `src/logic/legacyCopy.ts` får tabellerne som parameter og kender kun engelske navne.
- **Kopiens kendetegn** må ikke stå direkte i koden som `id="eeyorear"` eller `"eeyorear":1`. Det bygges af en konstant.
- **En gammel HTML-kopi åbnes aldrig som HTML.** `DOMParser` er forbudt. Dataelementet findes som tekst, og kun dets JSON læses.
- **Firebase bliver i `src/data/`.** Intet derfra eksporteres videre, heller ikke typer. Resten af appen bruger vores egne typer.
- **Tests med emulator** ligger i `tests/emulator/`, `tests/rules/` og `tests/security/`. De kører i tilstanden `e2e` på testportene og rører aldrig øvelsesdatabasen. Deres dækning tæller med.
- **Miljøet i betingelser:** Kode, der ikke må komme i produktion (emulatorer, `demo-laesel`, komponentsiden), pakkes ind i en direkte sammenligning med `import.meta.env.MODE`. Med `environment` bliver koden liggende i den byggede app.
- **Komponenter bruger kun mindre dele.** `IconButton` får ikonet ind gennem en slot. Siden sætter `BookForm` ind i `AppDialog` gennem en slot.
- **`src/composables/`** er til fælles tilstand i Vue uden Firebase, f.eks. `useToast`. Organismer, templates og sider må bruge den.
- **Faste valg på komponenter** skrives med små bogstaver, f.eks. `variant="primary"`.
- **Testadgangskoden** hentes fra `scripts/seed.mjs`.
- En ny mappe fjernes fra `NOT_CREATED_YET` i samme commit, som den oprettes i.
- Farver til omslag ligger i `src/design/bookColors.ts`.

## Review Focus

1. Nettet forsvinder, mens hun gemmer: appen siger "Ikke gemt endnu" og advarer, før fanen lukkes (Task 4 og 9).
2. Samme bog rettes i to faner: kun de ændrede felter skrives, så den anden rettelse overlever (Task 4).
3. En kopi har en gammel genre i fri tekst: genren vises og overlever en redigering (Task 1 og 8).
4. En bog har meget lang titel uden mellemrum eller 0 sider: omslag, ryg og procent går ikke i stykker (Task 2 og 7).
5. Indlæsning afbrydes halvvejs: samme fil kan lægges ind igen uden dubletter (Task 5).

---

### Task 1: Datamodel og kopiformat

**Files:** Create: `src/logic/types.ts`, `src/logic/legacyCopy.ts`, `src/logic/schemas.ts`, `src/data/copyFormatValues.ts`, `tests/fixtures/copy/sample.json`, `tests/fixtures/copy/sample.html`, `tests/logic/legacyCopy.test.ts`

**Interfaces:**
- Produces: `Book`, `DogEar`, `Goals`, `UserLibrary = {books: Book[], dogEars: DogEar[], goals: Goals|null, extra: string|null}`; `readCopy(text: string): {library: UserLibrary, savedOn: string, rejected: Rejection[]}`; `writeCopy(library: UserLibrary, today: string): {json: string, html: string}`; `class NotACopyError`; `Rejection = {kind: 'book'|'dogEar'|'goal', id: string, title: string, reason: 'invalid-id'|'missing-title'|'unknown-status'|'missing-book'|'empty'|'too-large'}`; `bookSchema`, `dogEarSchema`.

Oversættelsen er bekræftet i appens kode. Felter, designet kalder "samme navn", beholder navnet.

| Gammelt | Nyt | Betydning |
|---|---|---|
| `drawn` | `showDrawnCover` | Vis den tegnede forside, selv om der er en rigtig |
| `ryg {ink, m}` | `spineColors {text, stripe}` | Ryggens farver, når bogen har en rigtig forside |
| `fellows` | `companionNotes` | Fri tekst om bogfæller |
| `genl` | `readBefore` | Også læst en gang før Læsel |
| `gender` `Kvinde/Mand/Begge/''` | `authorGender` `woman/man/both/''` | |
| `genre`: Roman, Novellesamling, Novelle, Grafisk roman, Faglitteratur, Essays, Erindringer, Drama, Børnebog, `''` | `novel, shortStoryCollection, shortStory, graphicNovel, nonfiction, essays, memoir, drama, childrensBook, ''` | Anden tekst: `genre: 'other'` og teksten i `customGenre` |
| `motif`: sol, bue, bolge, bjerg, prik, blad, dor, maane, hus, tom, `''` | `sun, rainbow, waves, mountains, dots, sprout, door, moon, house, none, auto` | `''` er automatisk, `tom` er uden motiv |
| æseløre `page` | `page` | Mangler i designets tabel |

Regler:
- Manglende felt forbliver manglende; `undefined` skrives aldrig. Tom streng forbliver tom streng.
- `rating`, `pages` og `page` bliver til tal som i appen (`+x || 0`).
- Datofelter må være `''`, `YYYY` eller `YYYY-MM-DD`. Et kendt felt med forkert type eller ukendt værdi, og alle ukendte felter, gemmes i `legacy` som JSON-tekst under det gamle navn, højst 50.000 tegn.
- Et id skal passe med `^[\w-]{1,80}$`, må ikke være `lists` og må ikke passe med `^__.*__$`, som Firestore reserverer.
- Intet kasseres i stilhed. Det, der ikke kan komme med, står i `rejected`.

- [ ] **Step 1:** Lav en opdigtet kopi med 12 bøger, der bruger hvert felt, hver fast værdi, en gammel fritekstgenre, kun årstal, `<script>` i en anmeldelse, et ukendt felt på bog, æseløre og yderst, og ét eksempel på hver `reason`.
- [ ] **Step 2: Write the failing tests:**

```ts
it('round-trips every accepted record', () => {
  const { library } = readCopy(sampleJson)
  expect(JSON.parse(writeCopy(library, '2026-12-29').json)).toEqual(expectedSample) // sample minus rejected, gemt = 2026-12-29
})
it('reads the same library from html and json')
it('keeps an unknown genre as customGenre', () => expect(book('b7')).toMatchObject({ genre: 'other', customGenre: 'Krimi' }))
it('reports each rejected record with its reason')
it('escapes </script> and user text in the html copy')
it('throws NotACopyError for other html, other json and an empty file')
```

- [ ] **Step 3:** Kør: FAIL. Implementér, så `extra` rummer ukendte yderste felter, og HTML-kopien har samme synlige opbygning som `kopiFil` i kilden (linje 1492–1497). Kør: PASS. Commit `feat: add data model and copy format`.

### Task 2: Regler for bøger, år og omslag

**Files:** Create: `src/logic/{dates,years,shelf,search,covers}.ts`, `tests/logic/{years,shelf,covers}.test.ts`

**Interfaces:**
- Produces: `formatDate(value: string): string`, `yearOf(value: string): number|null`, `validateDates({started, finished, status, today}): 'ok'|'finished-before-started'|'invalid-year'`; `availableYears(books): number[]`, `booksInYear(books, year: number|'all'): Book[]`; `sortBooks(books, order: 'date'|'title'|'author'|'favorite'): Book[]`, `filterBooks(books, {status, query}): Book[]`, `progressPercent(book): number|null`; `coverLook(book): {background, motifColor, text, variant, motif}`, `spineSize(book): {height, width}`, `coverTitleSize(title): number`.

- [ ] **Step 1: Write the failing tests** med facit, der er beregnet af den nuværende apps egen kode:

| Bog | Baggrund, motiv, tekst | Variant, motiv | Ryg h × b | Titel |
|---|---|---|---|---|
| Haven om natten, Ida Lund, 312 s. | `#1f5c57 #f0c987 #fdf3e4` | 4 dots | 182.4 × 38.48 | 13.5 |
| Fyret, Otto Falk, novelle | `#b79ad6 #3b1d5c #23103a` | 0 sun | 140 × 16 | 17 |
| Åen & øen, uden forfatter | `#f2c4d2 #c2456b #3d1230` | 6 door | 170 × 36 | 17 |
| Bjerget, Otto Falk, 480 s. | `#2f4a8a #ff9fb2 #f3f1ff` | 5 sprout | 215 × 45.2 | 17 |
| Regnbuehuset, Lea Skov, 135×210×22 mm | `#e9c15a #a8431c #33170c` | 0 sun | 185.84 × 39.64 | 10.8 |
| Bjerget, farve `#123456`, moon | `#123456 #94a4b3 #ffffff` | 3 moon | 170 × 36 | 17 |
| Bjerget, farve `#F2F2F2`, none | `#f2f2f2 #73666f #100a12` | 3 none | 170 × 36 | 17 |

Mål sammenlignes med `toBeCloseTo`. Desuden: `finished: '2025'` hører til 2025; en læst bog uden dato hører til nyeste år; ulæste bøger vises kun i nyeste år; 1. januar vises sidste år med læste bøger, ikke et tomt år; søgning på "orn" finder "Ørn" ikke, men "aen" finder "Åen" (appens egen regel); forfatter sorteres efter efternavn og uden forfatter sidst; `progressPercent` er `null` ved 0 sider og højst 100.

- [ ] **Step 2:** Kør: FAIL. Portér fra kilden: `PAL`, `ART`, `MOTIF`, `hsh`, `palette`, `look` (linje 797–886), `cover` (893–897), `ryggen` (988), år (865–873), `sorted` og `flad` (1004–1008). Rækkefølgen af farver og motiver må ikke ændres. Kør: PASS. Commit `feat: add bookshelf rules`.

### Task 3: Adgangsregler

**Files:** Modify: `firestore.rules`; Create: `src/data/collections.ts`, `tests/rules/{access,validation}.test.ts`

**Interfaces:**
- Produces: `USER_COLLECTIONS = ['books', 'dogEars', 'settings'] as const`, `LIMITS` (samme tal som reglerne).

Grænser: titel 1–500 tegn, forfatter, land, forlag, `customGenre` og `characterName` 500, `summary`, `review`, `blurb`, `companionNotes` og æselørets `text` 20.000, `legacy` 50.000, id-lister 500, `previousReads` 100, `rating` heltal 0–5, sider 0–100.000. Kun kendte feltnavne. `settings` har kun `goals` og `legacy`. Regler må ikke bruge `exists()` eller `get()`, fordi store indlæsninger så rammer grænsen for opslag.

- [ ] **Step 1: Write the failing tests:** For hver samling i `USER_COLLECTIONS` og hver af `get, list, create, update, delete`: ejer må, anden bruger må ikke, uden login må ikke. Også: `collectionGroup('books')` afvises, ukendt samling under egen bruger afvises, `users/{uid}` selv afvises, hvert loft afvises ved én over og tillades på grænsen, ukendt felt afvises. Én test læser `firestore.rules` og fejler, hvis en samling mangler i `USER_COLLECTIONS`.
- [ ] **Step 2:** Kør med `with-emulators`: ejertests FAIL, fordi alt er lukket. Skriv reglerne. Kør: PASS.
- [ ] **Step 3:** Åbn reglerne bevidst (`allow read: if request.auth != null`). Forventet: rød. Sæt tilbage. Commit `feat: add firestore access rules`.

### Task 4: Login og bogdata

**Files:** Create: `src/data/{firebase,firebaseConfig,auth,library}.ts`, `src/texts/{auth,errors}.ts`, `tests/emulator/{auth,library}.test.ts`; Modify: `scripts/seed.mjs`, `src/main.ts`

**Interfaces:**
- Produces: `useAuth(): {user: Ref<{uid, email}|null>, ready: Ref<boolean>, signUp(email, password), signIn(email, password), signInWithGoogle(), sendPasswordReset(email), signOut()}`; fejl kastes som `AppError` med `code: 'wrong-credentials'|'email-in-use'|'weak-password'|'sign-up-closed'|'too-many-attempts'|'popup-closed'|'offline'|'unknown'`. `useLibrary(): {books, dogEars, loaded, error, hasUnsavedChanges, addBook(book), updateBook(id, changes: Partial<Book>), deleteBook(id): Promise<DeletedBook>, restoreBook(deleted)}`.

- [ ] **Step 1: Write the failing tests** mod emulatoren: `updateBook` skriver kun ændrede felter, så to samtidige rettelser i forskellige felter begge overlever; `legacy` er uændret efter en redigering; `deleteBook` fjerner bogen og dens æselører samlet, og `restoreBook` giver præcis det samme igen; et ødelagt dokument springes over og meldes i `error`, mens resten vises; efter `signOut` er alle bøger væk fra hukommelsen; `auth/admin-restricted-operation` bliver til `sign-up-closed`.
- [ ] **Step 2:** Implementér. Firestore bruger kun hukommelse som mellemlager. `hasUnsavedChanges` kommer fra `metadata.hasPendingWrites`. Emulatorer tilsluttes kun i `development` og `e2e`, og kun dér findes teksten `laesel-emulator-enabled`. `firebaseConfig` har `qa: null` og `production: null`, indtil projekterne findes. Kør: PASS.
- [ ] **Step 3:** `seed.mjs` lægger ca. 25 opdigtede bøger fra flere år ind til testbrugeren Anna. Har hun allerede en bruger, men ingen bøger, lægges de også ind; findes der én bog, røres intet. Commit `feat: add sign-in and library data`.

### Task 5: Kopi ind, kopi ud og sletning af konto

**Files:** Create: `src/data/{copy,account}.ts`, `tests/emulator/copy.test.ts`, `tests/security/account.test.ts`

**Interfaces:**
- Produces: `planImport(text): Promise<{newBooks, newDogEars, skipped: number, importsGoals: boolean, rejected}>`, `runImport(plan, onProgress): Promise<void>`, `exportCopy(): Promise<{filename: string, html: string}>`, `deleteAccount(credentials): Promise<void>`.

- [ ] **Step 1: Write the failing tests:** ind og ud igen giver samme kopi; anden indlæsning af samme fil giver 0 nye og intet overskrevet; afbrydelse efter første portion og ny indlæsning giver fuldt resultat uden dubletter; mål kommer kun med, hvis brugeren ingen har; et for stort felt stopper, før noget er gemt; 1.000 bøger kan lægges ind. For sletning: alle samlinger i `USER_COLLECTIONS` er tomme på serveren, før login slettes; forkert adgangskode sletter intet; afbrudt sletning kan køres igen; en anden brugers data er urørte.
- [ ] **Step 2:** Implementér med portioner på 200 skrivninger og `getDocsFromServer` til kontrol. Filnavn: `Mine-boeger-YYYY-MM-DD.html`. Kør: PASS. Commit `feat: add copy import, export and account deletion`.

### Task 6: Atomer og komponentsiden

**Files:** Create: `src/components/atoms/{AppButton,RoundButton,IconButton,AppChip,TextField,SelectField,OptionToggle,CornerRibbon,PageTitle,AppIcon,StarRating}.vue`, `src/components/pages/ComponentGallery.vue`, `src/design/icons.ts`, `src/texts/gallery.ts`

Navne med ét ord får `App` foran, så de ikke støder sammen med HTML. `docs/designregler.md` (plan 3) viser oversættelsen.

- [ ] **Step 1:** Byg efter `ds-Knap`, `ds-RundKnap`, `ds-IkonKnap`, `ds-Chip`, `ds-Felt`, `ds-Tilvalg`, `ds-SideTitel` og de tilhørende klasser i `ds-bundle.css`. `AppButton` har `variant: 'primary'|'ghost'`. `TextField` har `label`, `error` og `modelValue` og kobler fejlteksten til feltet med `aria-describedby`. Ikoner er rå SVG-stier fra kilden, vist med `currentColor`.
- [ ] **Step 2:** `/components` viser hver komponent i alle tilstande i lyst og mørkt tema side om side. Ruten findes ikke i produktion, og `build-output`-kontrollen beviser det.
- [ ] **Step 3:** Se siden i 375 px og 1280 px. Forventet: ingen sidelæns rulning, alle trykflader mindst 44 px. Tag skærmbilleder. Commit `feat: add atoms and component gallery`.

### Task 7: Bøger på hylden

**Files:** Create: `src/components/molecules/{BookCover,BookSpine,SearchAndSort,YearPicker,PaperList,AppToast,EmptyState,ConfirmDialog}.vue`, `src/components/organisms/{SpineShelf,BookShelf,CurrentlyReading,TopMenu}.vue`, `src/composables/useToast.ts`, `src/texts/bookshelf.ts`, `tests/components/SearchAndSort.test.ts`

**Interfaces:**
- Consumes: `coverLook`, `spineSize`, `coverTitleSize`, `sortBooks`.
- Produces: `BookCover {book}` med `open` og `toggleFavorite`; `BookShelf {title, books}`; `useToast(): {show(message, {undo?, seconds?})}`; `ConfirmDialog {title, message, confirmLabel, cancelLabel}`.

- [ ] **Step 1:** Byg efter `ds-BogHylde`, `ds-BogRyg`, `ds-LaeserNu`, `ds-SoegOgSorter`, `ds-Besked`, `ds-TomTilstand` og `ds-Topmenu`. Tekster hentes ordret fra kilden, f.eks. "Reolen er tom", "Din første bog", "Ingen bøger matcher.", "Søg i titel, forfatter, land eller genre". Beskeder vises i 6 sekunder, efter sletning i 15.
- [ ] **Step 2: Write the failing test** for `SearchAndSort`: menuen kan bruges med piletaster, Enter og Escape, og fokus vender tilbage til knappen. Kør: FAIL, implementér, PASS.
- [ ] **Step 3:** Vis i `/components` en bog med 200 tegn uden mellemrum, en uden forfatter, en med 0 sider og en hylde med 300 bøger. Sammenlign side om side med `ds-BogHylde.html` og `ds-BogRyg.html`. Commit `feat: add bookshelf components`.

### Task 8: Tilføj og redigér bog

**Files:** Create: `src/components/organisms/{AppDialog,BookForm}.vue`, `src/texts/bookForm.ts`, `tests/components/BookForm.test.ts`

**Interfaces:**
- Produces: `BookForm {book?: Book, today: string}` med `save(changes: Partial<Book>)`, `remove()`, `cancel(isDirty: boolean)`.

- [ ] **Step 1: Write the failing tests:** tom titel viser fejl og gemmer ikke; ny bog har status "Læser nu" og dags dato; skift til "Læst" sætter dags dato som færdig; "Jeg kender kun årstallet" gemmer `2025`; færdig før startet viser "Ups! Du blev færdig, før du fik begyndt."; status "Vil læse" rydder datoer; `customGenre: 'Krimi'` står valgt og er uændret efter gem; kun ændrede felter sendes.
- [ ] **Step 2:** Implementér felterne fra kilden linje 705–738 uden forsidebillede, genlæsning og bogfæller. Annullér med rettelser viser "Dine rettelser er ikke gemt." med Fortryd. Sletteboksens tekst er fra linje 928. Kør: PASS. Commit `feat: add book form`.

### Task 9: Siderne samlet

**Files:** Create: `src/components/templates/PageLayout.vue`, `src/components/pages/{MyBookshelf,SignIn,AccountSettings}.vue`, `src/texts/account.ts`; Modify: `src/router.ts`, `src/App.vue`

- [ ] **Step 1:** `SignIn`: log ind, opret, Google og glemt adgangskode. Er oprettelse lukket, står der: "Læsel er ikke åben for nye brugere endnu." `AccountSettings`: gem kopi, læg kopi ind med oversigt før gem, inklusive det, der ikke kan komme med, og slet konto med adgangskode. `MyBookshelf` samler hylde, søgning, filter med antal, årsvalg, lister og formular.
- [ ] **Step 2:** `PageLayout` viser "Ikke gemt endnu", når `hasUnsavedChanges` er sand i mere end 2 sekunder, og browserens advarsel ved lukning. I QA vises "QA" og versionen. Ruter kræver login, undtagen `/sign-in` og `/components`.
- [ ] **Step 3:** Prøv i browseren: opret bruger, tilføj, redigér, favorit, slet, fortryd, søg, skift år, log ud og ind; slå nettet fra og gem; lyst, mørkt, 375 px. Forventet: ingen fejl i konsollen. Commit `feat: add my bookshelf page`.

### Task 10: Browsertests og sikkerhedsheadere

**Files:** Create: `playwright.config.ts`, `tests/browser/{bookshelf,copy,account}.spec.ts`, `scripts/make-test-hosting.mjs`; Modify: `firebase.json`

- [ ] **Step 1:** `firebase.json` sender CSP: `default-src 'self'; script-src 'self' https://apis.google.com; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com; frame-src https://*.firebaseapp.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`. Desuden `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, og for QA `X-Robots-Tag: noindex`. `index.html` og `version.json` må ikke gemmes af browseren.
- [ ] **Step 2:** `make-test-hosting.mjs` laver testudgaven af samme headere og tilføjer kun emulatorernes adresser. Testene kører mod appen bygget med `--mode e2e` i `dist-e2e` gennem hosting-emulatoren, aldrig mod `dist`.
- [ ] **Step 3: Write the tests:** (1) opret, log ud, log ind, tilføj en bog, genindlæs, bogen er der; (2) redigér, slet og fortryd; (3) læg prøvekopien ind og gem den igen, også med `<script>` i en anmeldelse, som vises som tekst; (4) slet konto og se, at login ikke længere virker. Hver test fejler ved brud på CSP eller fejl i konsollen. Test 1 kører axe i lyst og mørkt tema uden alvorlige fund.
- [ ] **Step 4:** Tilføj bevidst `<script>` i `index.html`. Forventet: rød. Fjern igen. Kør `npm run check`. Forventet: grøn; skriv tiden ned. Commit `test: cover critical journeys`.
