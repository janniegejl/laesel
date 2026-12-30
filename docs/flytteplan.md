# Flytteplan

> **Skriv ikke nye opgaver her.** Opgaver ligger i GitHub Issues. Denne plan er fra før den beslutning og bliver slettet, når den er flyttet over.

Det, den gamle app kan, og Læsel ikke kan endnu. Bygges i den rækkefølge, det står i.

## Hvem gør hvad, og hvor lang tid tager det

Jannie vælger, hvad der skal laves, og bestemmer, hvordan det skal se ud. Claude bygger. Lars godkender ændringer af beskyttede filer, for eksempel `firestore.rules`. Regn med flere små pull requests for hver side og nogle aftener til de store. Det er et skøn.

For hver del:

1. **Se, hvordan den gamle app gør,** og aftal, hvad der skal være anderledes.
   - Færdig, når Jannie har sagt god for en kort liste.
2. **Lav tre forslag side om side,** og vælg ét. Reglerne står i [designregler.md](designregler.md).
   - Færdig, når ét er valgt.
3. **Byg det bag en kontakt** i `src/data/environment.ts`, så det kan ligge på `main` uden at kunne ses i produktion.
   - Færdig, når `npm run check` er grøn, og delen kan prøves i QA.
4. **Fjern kontakten, og sæt et flueben her.**
   - Færdig, når det er udgivet, og Jannie har set det.

Alle data har allerede et felt og er med i kopien, også dem, der ikke vises endnu. Et **nyt** felt på en bog skal måles mod reglernes grænse, se [beslutninger.md](beslutninger.md#data).

## Skiftedag

Jannie bruger den gamle app, indtil Min bogreol, Æselører og Bogholderi er flyttet. Før det bruges kopier kun til test i QA.

- [ ] **Lars** prøver Jannies rigtige kopi på sin egen Mac med `readCopy`, før hun flytter. Filen kommer aldrig i Git og aldrig i en chat.
  - Den er god, når intet er afvist, og alt, der er lagt til side, kan forklares.
- [ ] **Jannie** tager en sidste kopi og lægger den ind i produktion.
- [ ] **Jannie** finder nogle bestemte bøger, æselører og mål og ser efter, at de er rigtige, før hun stoler på det.
- [ ] Derefter **holder hun op med at skrive i den gamle app** og beholder filen.

## 1. Æselører og Yndlingscitater

To faner på samme side.

**Data:** `dogEars` med `kind` (`quote`, `note`, `character`), `characterName`, `text`, `page`, `bookId`, `isFavorite`, `addedAt`.

**Komponenter:** `DogEarForm`, `DogEarCard`, `LargeQuote`, `CharacterGallery`, `BookIcons`. Genbrug `AppDialog`, `SearchAndSort`, `AppChip`, `ConfirmDialog` og `AppToast`.

- [ ] **Fold et æseløre:** vælg Citat, Note eller Person. Navne foreslås fra samme bog. En kladde bevares, hvis dialogen lukkes.
- [ ] Et gemt æseløre kan ikke skifte mellem person og de to andre slags.
- [ ] **Et stort, tilfældigt citat** fra alle år, helst et kort, og en knap til at finde et andet.
- [ ] Rækkefølgen er blandet, men den samme, så længe man er på siden.
- [ ] **Filtre:** bog, slags og år. På telefon vises seks ad gangen.
- [ ] **Søgning** på tværs af alle bøger og år i tekst, person, titel og forfatter. Accenter er ligegyldige, men å er ikke a.
- [ ] **Persongalleri:** flere noter om samme person samles under navnet.
- [ ] **Yndlingscitater:** det, der har fået et hjerte, med søgning og sortering efter nyeste eller bog.
- [ ] Et nyt æseløre fremhæves kort. Sletning følger reglen med "Behold", "Ja, slet" og "Fortryd".

## 2. Bogholderi

**Data:** regnes ud af `books`: `finished`, `previousReads`, `pages`, `rating`, `authorGender`, `genre`, `customGenre`, `country`. Mål er `currentGoal` og `goalsByYear` i `settings/goals`. Intet udregnet gemmes.

**Komponenter:** `KeyFigure`, `Charts`. Genbrug `YearPicker`.

- [ ] **Vælg år,** også i år, før der er læst noget, og "Alle år".
- [ ] **Mål for året.** Det foreslåede mål er 24.
- [ ] **Tal:** læste bøger, sider, gennemsnit af stjerner og bøger i gang.
- [ ] **Bøger pr. måned,** eller pr. år under "Alle år". Bøger uden måned nævnes for sig.
- [ ] **Forfatternes køn,** de hyppigste genrer, lande og de bedst bedømte bøger.
- [ ] En bog med flere lande tæller med i hvert af dem.
- [ ] En genlæsning tæller med i det år, den blev læst.
- [ ] Et klik på et tal fører til reolen med det rigtige filter. Det kræver filtrene i del 4.
- [ ] Diagrammer kan læses uden farver og med en skærmlæser.

"Gem en kopi" lå her i den gamle app og ligger nu under Din konto.

## 3. Sidespring

Spørgsmål til samtaler om bøger, som man bladrer i.

**Data:** ingen i databasen. Aftenens tilstand kan ligge i browseren og nulstilles næste morgen.

**Komponenter:** `ConversationPrompts`. Genbrug `RoundButton`.

- [ ] Bladr frem og tilbage, start forfra, se alle, og undgå gentagelser.
- [ ] Fuld skærm og en side, der vendes. Uden bevægelse, når brugeren har slået det fra.
- [ ] Lyd, som er slået fra, til man vælger den.
- [ ] Jannie flytter selv spørgsmål, tegninger og lyd og ser efter, at de må ligge i et offentligt repo. Kontrollen `public-content` afviser medier uden for de godkendte mapper, så det skal aftales, hvor de ligger.

## 4. Resten af Min bogreol

| Del | Data | Komponenter | Særligt |
|---|---|---|---|
| [ ] **Bogvisning** med for- og bagside | `blurb`, `publisher`, `published`, `pages`, `size`, `isbn` | `BookView` | Et klik på en bog åbner i dag "Redigér bog". Rettigheder til bagsidetekster skal afklares |
| [ ] **Resume og anmeldelse** vist pænt | `summary`, `review` | `BookView`, `BookIcons` | Kan allerede skrives i formularen |
| [ ] **Ikoner under bøgerne** | Findes ud fra bogen og dens æselører | `BookIcons` | Kommer efter Æselører |
| [ ] **Genlæsning** | `previousReads`, `readBefore` | `BookForm`, `BookShelf` | "Læs den igen" flytter den gamle læsning til listen, og det kan fortrydes. Den nuværende læsning må aldrig overskrives |
| [ ] **Bogfæller** | `companionIds`, `excludedCompanionIds`, `companionNotes` | `BookForm`, `BookView` | Gælder begge veje. Et forslag, der er sagt nej til, kommer ikke igen |
| [ ] **Flere filtre** | `author`, `country`, `genre`, `finished`, `isBookClub` | `AppChip`, `SearchAndSort` | Filteret kan ses og fjernes. Tilbagepilen fører til samme sted |
| [ ] **Forslag til forfatter og land** | Fra egne bøger | `PaperList`, `TextField` | `PaperList` er bygget og venter |
| [ ] **Forfatteren staves som på reolen** | `author` | `BookForm` | Spørg, og ret ikke uden at sige det |
| [ ] **Bogen findes allerede** | `title`, `author` | `BookForm` | Et spørgsmål, ikke et forbud |
| [ ] **Regnbue på hylden** | `color` | `SpineShelf`, `SortMenu` | Fast rækkefølge af farver |
| [ ] **Stakke med andre år** | `finished`, `previousReads` | `SpineShelf` | Ikke på telefon og ikke under "Alle år" |
| [ ] **High five,** når en bog er læst færdig | `status`, `currentPage` | `CurrentlyReading` | Kan altid afbrydes. Intet må vente på den |
| [ ] **Rigtige forsider** | `coverImage`, `showDrawnCover`, `spineColors` | `BookCover`, `BookSpine` | Kræver en beslutning, se nedenfor |

## 5. Bogomslag 2026

Den gamle side er lavet til Jannie med eget navn, tal, film og billeder. Den flyttes ikke med over i den fælles app, og intet fra den må ligge i repoet. Der er to veje:

1. **En privat side til Jannie** uden for Læsel. Det er hurtigst og kan se ud præcis som nu. Den skal ligge et sted, der ikke er offentligt.
2. **En årsopgørelse til alle,** regnet ud fra hver brugers egne bøger, også "Hvilken læser er du?" (`ReaderType`). Det er mere arbejde og kræver, at Bogholderi er flyttet. Den må ikke bruge AI til teksterne.

De udelukker ikke hinanden. Uanset valget eksporterer Jannie billeder, film og lyd fra den gamle side, før den lukkes.

## Kræver en beslutning

Lars og Jannie beslutter sammen. Claude må gerne skrive idéer på listen, men bygger dem ikke, før der står et svar i [beslutninger.md](beslutninger.md).

1. **AI i appen.** Hver brug koster penge, og brugernes tekster sendes til endnu et firma. Det skal så med i privatlivspolitikken, og kontrollen `no-ai` skal ændres. Find først en løsning uden.
2. **Rigtige forsider og egne billeder.** Kræver betalingsplanen, regler for filer, et loft over størrelsen og afklarede rettigheder. Egne billeder er ikke med i kopien og flyttes for sig.
3. **Loft over, hvor meget én bruger kan gemme.** Reglerne kan ikke tælle dokumenter uden hjælp. Bør afgøres, før andre lukkes ind.
4. **Eget domæne.** Valgfrit. Appen virker på sin `web.app`-adresse.
5. **Åben licens** på koden. Uden en må andre læse, men ikke genbruge.
6. **Socket** som ekstra værn mod ondsindede pakker. Gratis og første valg, hvis der skal mere til.

## Før appen åbnes for alle

Listen med de praktiske trin står i [opsaetning.md](opsaetning.md#6-før-andre-lukkes-ind). Kort fortalt:

- [ ] Betalingsplan, daglig backup og budgetalarm i produktion.
- [ ] App Check er slået til og prøvet.
- [ ] Privatlivspolitikken er læst af en, der har forstand på det, og nævner, at login-data behandles i USA.
- [ ] Databehandleraftalen med Google er på plads.
- [ ] Sletning af konto og udlevering af data er prøvet.
- [ ] Rettigheder til forsider og bagsidetekster er afklaret, eller de er udeladt.
- [ ] Tilbagerulning og gendannelse er øvet uden for produktion.
- [ ] Et eget domæne er valgt til eller fra.
