# Designregler

Sådan ser Læsel ud, og sådan taler den. Reglerne gælder for både mennesker og Claude.

## Hvem gør hvad, og hvor lang tid tager det

Jannie bestemmer over udseendet og må altid ændre en regel. Claude følger dem, til hun gør. Det tager ti minutter at læse det hele. Før noget nyt bygges:

1. **Se, hvad der findes.** Kør `npm run dev`, og åbn http://localhost:5173/components.
   - Du er klar, når du har fundet de dele, du kan bruge igen.
2. **Vis tre forslag side om side** ved større ændringer, før der bygges.
   - Du er klar, når ét er valgt.
3. **Byg med det, der findes,** og find først derefter på nyt. Se siden i lyst og mørkt tema og i telefonbredde.
   - Du er færdig, når intet skal rulles sidelæns, `npm run check` er grøn, og en ny del står på komponentsiden.
4. **Ændres en regel,** så ret den her i samme pull request.

Repoet bestemmer. Skitser andre steder er til at få idéer med. Alle tal, titler og navne i eksemplerne er opdigtede.

## De seks vigtigste

1. **Orange er til det vigtigste.** Én orange, fed knap på hver side. *Eksempel: "+ Tilføj bog" er `AppButton` med `variant="primary"`. "Annullér" er `variant="ghost"`.*
2. **Stille, indtil man peger.** Ikoner og links er `--muted` eller `--ink` og bliver `--hover`. Baggrunden skifter ikke.
3. **Folden betyder "gemt".** Det foldede hjørne hører til æselører og bogsider. Det er ikke pynt.
4. **Papir er papir.** Skriveflader ligner en bogside (`--paper`) og er lyse i begge temaer.
5. **Det afdæmpede vinder.** Vælg den stille udgave, når du er i tvivl.
6. **Aldrig rul sidelæns på telefon.** Bryd om på flere rækker. Kun rygge og små omslag må rulle inde i deres egen række.

## Farver

Farver hentes altid fra `src/design/tokens.css`. En fast farvekode andre steder afvises af kontrollen.

- **Flader:** siden er `--bg`, kort er `--card`. De sammenfoldede kort i "Redigér bog" er `--card-raised`, som skiller sig lidt mere ud. `--surface-pink` fremhæver én ting ad gangen, for eksempel bogen, man læser.
- **Blomme:** `--plum` er toppen og målkortet. Teksten på den er `--on-plum`.
- **Orange har tre roller:** `--accent` er fyld, `--hover` er orange tekst og det, man peger på, og `--selected` er hjertet og kanten om noget, der er slået til.
- **Tekst på `--accent` er altid `--on-accent`,** aldrig hvid.
- **Udfyldte knapper har deres egne farver:** `--button` med `--on-button` som tekst. De peger på `--accent`, til knapperne skal se anderledes ud.
- **Lille tekst er aldrig `--accent` på en lys flade.** Brug `--hover`, men ikke til lille tekst på `--surface-pink`.
- **Et valgt filter er `--ink`,** ikke orange. Orange er til handlinger.
- **Bøger har ni farvesæt** i `src/design/bookColors.ts`. Farve, motiv og tekst kommer altid fra samme sæt: `--book-teal` med `--book-teal-motif` og `--book-teal-text`.
- **Begge temaer skal virke.** `--plum-fixed`, `--paper` og `--yellow` er ens i begge.
- **Farve står aldrig alene.** En fejl har også tekst, og et valg har også en form eller et flueben.

## Skrift

- **Fraunces** er bogens stemme: overskrifter, citater, tal og bogrygge, altid i vægt 600.
- **Inter** er appens stemme: alt andet.
- **Brug de færdige stilarter:** `font: var(--text-page-title)`, `var(--text-body)`, `var(--text-small)`.
- **Under en bog:** titlen er fed, forfatteren tynd og datoen almindelig.
- **Ingen kursiv.** Stort bogstav kun i første ord: "Hvilken læser er du?". Versaler kun til bogtitlen på et æseløre.

## Form og afstand

- **Piller** (`--radius-pill`) er til faner, søgefelt og sortering. Skrivefelter har små hjørner (`--radius-field`).
- **Hjørnerne på knapper** er `--radius-button`, og kun knapper bruger den. Valg, links og filtre, der kan fylde flere linjer, bruger `--radius-control`.
- **Jo større flade, jo rundere:** `--radius-card`, `--radius-panel`, `--radius-dialog`, `--radius-surface`.
- **Bøger** er næsten kantede ved ryggen og let runde yderst: `3px 7px 7px 3px`.
- **Alt, man kan trykke på, er mindst 44 px højt** (`--space-44`), også når ikonet er mindre.
- **Tekst i felter er mindst 16 px.** Ellers zoomer en iPhone ind.
- **Indholdet er højst 1240 px bredt** med 5 % luft i siderne og mindst 16 px.
- **Ikoner om en bog** har hver sin ring i bogvisningen og ingen ring på reolen.
- **Kort har ingen skygge.** Skygger er til ting, der findes i virkeligheden, og til det, der ligger ovenpå.

## Ikoner og tegninger

- **Ikoner** er 24 × 24, én streg med runde ender og intet fyld. De ligger i `src/design/icons.ts` og vises med `AppIcon`.
- **Ét ikon betyder én ting.** Tegn ikke et nyt til noget, der har et. Slet er altid skraldespanden og aldrig rød tekst.
- **Et ikon uden ord har altid et navn,** som skærmlæseren siger, og som vises, når man peger. *Eksempel: `IconButton` kræver `label`.*
- **Bogfæller er "&"** i Fraunces. Der bruges ikke emoji.
- **Tegninger** er flade former i appens farver uden konturer og forløb, og der er én ting på hver.
- **Æslet** har ører, der sidder langt fra hinanden og peger udad. Det højre er foldet. Det må aldrig ligne en kanin.

## Knapper, chips og felter

- **En knap siger, hvad den gør:** "Gem", "Annullér". Et "+" foran betyder, at der kommer noget nyt.
- **Chips** har tallet efter en prik: "Læst · 12". Der er 8-10 px imellem. På en smal telefon fylder de én linje og rulles ikke.
- **Felter** har etiketten over sig. To korte må stå ved siden af hinanden og lægger sig under hinanden på telefon.
- **Pladsholdere** er et spørgsmål eller siger, hvad der søges i: "Hvad syntes du om den?"
- **Sæt aldrig `min` på et datofelt,** mens der skrives. Chrome sletter det, man er i gang med.
- **Til og fra** er `OptionToggle`: orange kant og svag flade, når den er slået til. Teksten bliver `--ink`.

## Dialoger, beskeder og sletning

- **En dialog** er højst 560 px bred. Toppen bliver stående med tilbagepil, overskrift og Gem.
- **Et tryk uden for en dialog** lukker den. Er der skrevet noget, som ville gå tabt, bliver den åben og ryster. Tilbagepilen lukker altid.
- **Sletning går altid sådan:** skraldespand, en lille boks med én varm linje og "Behold" eller "Ja, slet", og bagefter en besked med "Fortryd". Markøren står på "Behold".
- **Beskeder** er én sætning om, hvad der skete. De bliver 6 sekunder, og 15 når noget kan fortrydes efter sletning.
- **En tom side** har en overskrift, en eller to sætninger og højst én orange knap. En søgning uden fund har én linje.

## Sider

- **Topmenuen bliver, som den er.** Andre udgaver er prøvet og valgt fra.
- **Forsiden** (for dem, der ikke er logget ind) har ingen top. Øverst det vinkende æsel, derunder navnet "Læsel", én linje om, hvad det er, højst tre korte linjer med skillestreger, én orange knap til en ny reol og et link til login. Kun det, appen kan, nævnes, og aldrig Bogomslag.
- **Login** har ingen top. Øverst siger æslet "Hej! Godt at se dig." og vinker i en rund ramme på `--portrait`, derunder navnet "Læsel", felterne, én orange knap, Google og Apple, og nederst to links.
- **Sidespring** er en billedbog på `--plum-fixed`: tegning til venstre, spørgsmål til højre, på telefon tegningen øverst. Siderne er papir i begge temaer. Hele bogen er én knap, og en bar pil går tilbage. Lyden er slået fra, til man vælger den.
- **Den tomme reol:** det sovende æsel på hylden ved siden af en stiplet plads til den første bog, og derunder én orange knap.
- **Reolen står øverst på alle sider** med rygge og årsstabler. Et tryk på en ryg åbner bogen, et tryk på en stabel går til reolen for det år. Det lilla går lige så langt ned under hylden, som det når op over navnet (24-48 px), og der er lige så meget luft ned til indholdet.
- **Æselører** har ingen synlig overskrift, for fanerne siger, hvor man er. Søgefeltet står ved siden af den første overskrift, og på en telefon over den. Det store citat ligger på `--surface-pink` med en blommefarvet bland-knap, og omslagene i striben er dæmpede, til de vælges.
- **Tal i Bogholderi** står i én kolonne på en smal telefon, og et langt tal bliver mindre i stedet for at knække.
- **Tilbagepilen** ved overskriften vises kun, når man kom fra et andet sted i appen, og fører tilbage til samme plads.
- **Reolen:** rygge følger bogens mål, ellers sidetallet. Noveller og grafiske romaner er tynde hæfter. Den nyeste står til venstre.
- **Under en bog** står titel, forfatter og dato og ikke land, genre eller sidetal.

## Bevægelse

Tiderne står i `src/design/tokens.css`, og det, koden sætter i gang, i `src/design/motion.ts`. En ny bevægelse skrives i tabellen her. Alt, der kan trykkes på, svarer i forvejen: det står i `src/design/base.css`.

| Når | Sker der | Tid |
|---|---|---|
| Man peger på et ikon, et link eller en knap | Farven skifter til `--hover` | 0,15 s |
| Man peger på en bog | Den løfter sig 6 px, og hjertet følger med | 0,18 s |
| Man peger på en pil (reolen, tilbage) | Pilen går 3 px i sin egen retning | 0,15 s |
| Man peger på en søjle | Den bliver lysere | 0,15 s |
| Et hjerte gives | Det vokser fra 0,6 over 1,3 til sin størrelse | 0,32 s |
| Et andet citat trækkes | Ordene glider ind fra højre, omslaget retter sig op, og knappen drejer en halv omgang | 0,3 s |
| Et æseløre er gemt | Kortet lander med et lille hop og lyser op | 0,56 s |
| Et andet år vælges | Rygge kommer op på hylden en efter en | 0,3 s |
| Menuen på telefonen | Den folder sig ud | 0,32 s |
| Der bladres i Sidespring | Fire blade vendes, seks ved start forfra | 0,62 s pr. blad |
| Login-siden | Æslet vinker i sin runde ramme | 1,4 s |
| Reolen er tom | Æslet sover og trækker vejret roligt | 3,5 s |
| En bog vendes | Den drejer om sig selv | 0,85 s |
| Man peger på en knap med tekst | Den fyldte bliver lysere, den med kant skifter til `--hover` | 0,15 s |
| Man peger på en farve eller et motiv | Den løfter sig 2 px | 0,15 s |
| Man trykker på noget | Det giver sig lidt (0,97) | 0,15 s |
| En dialog eller en besked kommer | Den kommer op nedefra | 0,18 s |
| Man trykker uden for en dialog med noget, der ikke er gemt | Den ryster kort, får orange kant og siger det | 0,4 s |

- **Store bevægelser** kun, hvor en bog ville bevæge sig.
- **Intet må vente på en bevægelse.** Et klik, et rul eller en tast afbryder den.
- **Alt står stille,** når brugeren har slået "Reducer bevægelse" til.

## Sprog

Alle tekster ligger i `src/texts/`.

- **Du-form, korte hele sætninger** og et glimt i øjet.
- **Appens ord:** Bogholderi, Æselører, Sidespring, Bogomslag. Man *folder* et æseløre og *sætter* en bog på reolen. Bøger, der hører sammen, er *bogfæller*.
- **En fejl siger, hvad der skete, og hvad man kan gøre:** "Kunne ikke gemme bogen. Prøv igen."
- **Skriv kun det, appen ved.** En fil er "sendt til browseren" og ikke "gemt".
- **Datoer og tal:** "3. mar 2025", "2.450" og "3,5".
- **Appen hedder Læsel.** Et ældre navn kan stå i gamle skitser og bruges ikke.

## Navne i koden

Komponenterne ligger i `src/components/`. Et navn med **(ny)** findes ikke endnu og skal bruges, når delen bygges.

| I designet | I koden | Lag |
|---|---|---|
| Knap | `AppButton` | atoms |
| Chip | `AppChip` | atoms |
| Felt | `TextField`, `SelectField` | atoms |
| Tilvalg | `OptionToggle` | atoms |
| IkonKnap, RundKnap | `IconButton`, `RoundButton` | atoms |
| Ikoner | `AppIcon` | atoms |
| Stjerner | `StarRating` | atoms |
| Bånd | `CornerRibbon` | atoms |
| Motiv | `CoverMotif` | atoms |
| SideTitel | `PageTitle` | atoms |
| Omslag, BogRyg | `BookCover`, `BookSpine` | molecules |
| SøgOgSorter | `SearchAndSort`, `SortMenu` | molecules |
| Årsvalg | `YearPicker` | molecules |
| Papirliste | `PaperList` | molecules |
| Farve- og motivvalg | `ColorPicker`, `MotifPicker` | molecules |
| Eget foto af forsiden | `PhotoPicker` | molecules |
| Del af et skema | `FormSection` | molecules |
| Spørgsmål om mere | `AskDetails` | molecules |
| Ét valg med ikoner | `IconChoice` | molecules |
| Stjerner og hjerte | `RatingRow` | molecules |
| Til og fra | `ToggleSwitch` | atoms |
| Sidetal med plus og minus | `PageStepper` | molecules |
| Besked | `AppToast` | molecules |
| Den lille boks ved sletning | `ConfirmDialog` | molecules |
| TomTilstand | `EmptyState` | molecules |
| Dialog | `AppDialog` | organisms |
| BogHylde | `BookShelf` | organisms |
| Reolen med rygge | `SpineShelf` | organisms |
| LæserNu | `CurrentlyReading` | organisms |
| Topmenu | `TopMenu` | organisms |
| Bogformular | `BookForm` | organisms |
| BogIkoner | `BookIcons` (ny) | |
| BogVisning | `BookView` (ny) | |
| FoldForm, ÆseløreKort | `DogEarForm`, `DogEarCard` (ny) | |
| StortCitat | `LargeQuote` (ny) | |
| Persongalleri | `CharacterGallery` (ny) | |
| NøgleTal, Diagrammer | `KeyFigure`, `Charts` (ny) | |
| Læsertype | `ReaderType` (ny) | |
| Sidespring | `ConversationPrompts`, `PromptPage`, `PromptFold` | |

### Tokens

De gamle danske navne står i skitser og ældre noter. I koden bruges de engelske.

| Dansk | I `src/design/tokens.css` |
|---|---|
| bg, card, ink, plum, plank, edge, hover | Samme navn |
| pink | `--surface-pink` |
| mute, line | `--muted`, `--line` |
| acc, on-acc | `--accent`, `--on-accent` |
| on-plum, on-plum-mute | `--on-plum`, `--on-plum-muted` |
| plum-fast, plum-dyb | `--plum-fixed`, `--plum-deep` |
| valgt, valgt-flade | `--selected`, `--selected-surface` |
| stjerne, stjerne-tom | `--star`, `--star-empty` |
| navn-ear | `--brand-highlight` |
| nyt | `--highlight-new` |
| papir, papir-linje, papir-orange | `--paper`, `--paper-line`, `--paper-accent` |
| gul, fejl | `--yellow`, `--error` |
| lilla-flade, lilla-tekst | `--lilac-surface`, `--lilac-text` |
| k0 til k4, hbar | `--chart-0` til `--chart-4`, `--chart-bar` |
| bog-blomme, -koral, -rosa, -sennep, -petrol | `--book-plum`, `--book-coral`, `--book-rose`, `--book-mustard`, `--book-teal` |
| bog-blaa, -creme, -lilla, -roed | `--book-blue`, `--book-cream`, `--book-lilac`, `--book-red` |
| bog-X-motiv, bog-X-tekst | `--book-Y-motif`, `--book-Y-text` |
| radius-pille, -flade, -dialog, -tom | `--radius-pill`, `--radius-surface`, `--radius-dialog`, `--radius-empty` |
| radius-panel, -kort, -felt, -bog, -papir | `--radius-panel`, `--radius-card`, `--radius-field`, `--radius-book`, `--radius-paper` |
| skygge-bog, -maerke, -rund | `--shadow-book`, `--shadow-badge`, `--shadow-round` |
| skygge-papirliste, -besked, -stor-bog, -billede | `--shadow-paper-list`, `--shadow-toast`, `--shadow-large-book`, `--shadow-image` |

Øvrige filer i `src/design/`: `base.css` (grundregler), `fonts.css`, `icons.ts`, `motifs.ts`, `logo.ts` og `bookColors.ts`.
