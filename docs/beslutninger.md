# Beslutninger

De valg, der er svære at se i koden, med grunden og det, der kunne ændre dem. Til den, der udvikler videre på Læsel, og til Claude.

## Hvem gør hvad, og hvor lang tid tager det

1. **Læs den del, du skal ændre i.** Det tager fem minutter.
   - Du er klar, når du kan sige, hvorfor det er, som det er.
2. **Ændrer du et valg, så ret linjen her i samme pull request.**
   - Det er gjort, når linjen passer med koden. Et nyt valg får dato.
3. **Valg mærket (Lars)** ændres kun efter aftale med Lars, og med Jannie, når hun ejer repoet.

## De store valg

| Valg | Hvorfor | Hvad kunne ændre det |
|---|---|---|
| **Vue og Vite** (Lars). Fravalgt: at dele den gamle fil op, React, Astro, TanStack Start | Én slags filer, som er lette at læse og rette. Næsten hele appen er interaktiv og bag login | Offentlige sider, der skal findes i søgemaskiner |
| **Firebase** (Lars). Fravalgt: Cloudflare med Clerk, Supabase, Convex | Login, database og hosting ét sted og ingen egen server | Prisen for læsninger, et krav om login-data i EU eller behov for at spørge på tværs i data |
| **Det koster Firebase os** | Login-data behandles i USA, backup og billeder kræver betalingsplanen, der betales pr. læsning, og det er sværere at flytte fra end en SQL-database | |
| **Åben tilmelding med eksternt login** (Lars) | Appen gemmer ikke selv adgangskoder. Der er lukket, til listen i [opsaetning.md](opsaetning.md#6-før-andre-lukkes-ind) er færdig | |
| **Én gren, `main`, og GitHub Releases** (Lars) | Én sandhed, og en release viser præcis, hvad der går live | Flere, der arbejder samtidig på store ting |
| **Fundament og én færdig side først** (Lars) | Jannie får et rigtigt eksempel at bygge videre fra. Resten ligger i GitHub Issues | |
| **Opgaver ligger kun i GitHub Issues** (Lars). Fravalgt: planer og huskelister i Markdown-filer | Ét sted at se, hvad der mangler, og en pull request lukker selv sin opgave | |
| **Ingen AI i appen** (Lars). Kontrollen `no-ai` afviser det | Det koster penge for hver brug og sender brugernes tekster til endnu et firma | Lars og Jannie sammen. Se [opgaven](https://github.com/janniegejl/laesel/issues/2) |
| **Offentligt repo uden åben licens** | Låse og kørsler er gratis. Koden kan læses, men andre må ikke genbruge kode, tegninger eller navn | Lars og Jannie kan vælge en licens senere |

## Login

- **Tre måder at logge ind på: e-mail med adgangskode, Google og Apple** (Lars, 30. december 2026). Aldrig anonymt: en reol uden login kan ikke hentes frem igen på en anden enhed.
- **En måde, der ikke er slået til i et miljø, vises ikke.** Appen kan udgives uden Google og Apple.
- **Login med Apple er på pause** (Lars, 30. december 2026). Apple kræver en app i App Store, før et website må bruge det, og Læsel har ingen. Koden er bygget og slået fra. Tag det op igen, hvis der kommer en app, se [opgaven](https://github.com/janniegejl/laesel/issues/34) og [opsaetning.md](opsaetning.md#7-login-med-apple).

## Teknik

- **TypeScript, npm og låste versioner.** Node står i `.node-version`. En ny version prøves med GitHubs login til Google, før den bruges.
- **Databasen ligger i `eur3`.** Det kan ikke ændres. Et skift kræver et nyt projekt og flytning af alle data.
- **Ingen egen server og ingen Cloud Functions.** Alt, der skal beskyttes, beskyttes af `firestore.rules`. Første funktion, der skal skjule noget for brugeren selv, tvinger valget frem igen.
- **Firebase kaldes kun fra `src/data/`,** og dens typer sendes ikke videre. Så kan Firebase skiftes ud ét sted.
- **Skrifterne ligger i appen** og hentes ikke hos Google. Så sendes brugernes IP-adresser ikke dertil for skriftens skyld.
- **Delt tilstand er almindelige composables** i `src/composables/` og ikke et bibliotek. Kun organisms, templates og pages må bruge dem.
- **Zod kontrollerer alt udefra:** kopier og dokumenter fra databasen.
- **De ældste browsere er Chrome og Edge 123, Firefox 120 og Safari 17.5,** fordi farverne bruger `light-dark()`. Ældre viser forkerte farver. Et krav om ældre telefoner ville kræve en anden måde at lave mørkt tema på.
- **Hele appen hentes på én gang,** uden dele, der hentes senere. En fane fra i går ville ellers bede om en fil, som en ny udgivelse har fjernet. Det koster cirka 90 kB mere ved første besøg. Tag det op igen, hvis appen bliver mærkbart langsom at åbne.
- **Claudes model følger arbejdet** (Lars, 30. december 2026): Haiku leder og opsummerer, Sonnet er til daglig, og Opus er til arkitektur og sikkerhed. Der står `haiku`, `sonnet` og `opus` uden numre, så nye versioner følger med. Tag det op igen, hvis Sonnet for tit skal have to forsøg.
- **Claude gør arbejdet på GitHub for Jannie** (Lars, 30. december 2026), også udgivelse af en release, uden at appen spørger hver gang. Før et merge spørger appen, indtil `main` er låst, for før det stopper GitHub ikke et merge med røde kontroller. Hun siger ja i samtalen og bruger sjældent github.com. Godkendelser, knappen til produktion, tilbagerulning, indstillinger og nøgler er stadig et menneskes.
- **Claudes egen hukommelse er slået fra i projektet** (`autoMemoryEnabled`). Den gemmer noter uden for Git, hvor ingen læser dem igennem. Det, der skal huskes, står i instruktionerne, `docs/` og GitHub Issues.
- **To udgaver af hosting i `firebase.json`.** QA skal holde søgemaskiner væk, og headere kan ikke afhænge af adressen.

## Lag og komponenter

- **Lagene er strenge.** En komponent bruger kun lag under sig, og siden sætter store dele sammen med slots, for eksempel `BookForm` i `AppDialog`.
- **Komponenter sender kun bogens id opad.** Siden finder selv den gemte bog. Ellers kunne en visning af en tidligere læsning blive gemt oven i bogen.
- **Faste valg skrives med små bogstaver,** for eksempel `icon="star"`.
- **Forslag til forfatter og land** er ikke bygget endnu. `PaperList` venter på dem.

## Data

- **Felter har engelske navne og faste valg engelske koder.** De danske værdier fra det gamle kopiformat står kun i `src/data/copyFormatValues.ts`.
- **Intet kastes væk.** Det, appen ikke forstår i en kopi, gemmes i `legacy` og kommer med ud igen. Brugeren får at vide, hvad der er lagt til side. Pladsen er begrænset, og er noget for stort, stopper indlæsningen, før noget gemmes.
- **Datoer er tekst.** `finished` kan være en dato, et årstal eller tom. En tom slutdato bliver ved med at være tom og bliver ikke til i dag.
- **Dokumentets id står også inde i dokumentet,** og reglerne kræver, at de er ens.
- **Grænser for tekst** står i `src/logic/limits.ts` og bruges med `textUpTo` og aldrig med Zods `.max()`. Længden tælles i UTF-16. Det er den strengeste måde, så appen aldrig godkender noget, som reglerne afviser.
- **Reglerne må højst bruge 1.000 udtryk,** og en bog med alle felter bruger cirka 730. Et nyt felt på en bog skal måles.
- **Kun ændrede felter sendes,** når en bog gemmes. Formularen er et øjebliksbillede fra den blev åbnet. Ellers kunne en rettet titel slette noget, en anden enhed eller en kopi havde lagt til.
- **En kopi læses ind i bidder** på højst 200 dokumenter og cirka 8 MB. Afvises en bid, deles den, til det enkelte dokument er fundet. Det vides først efter prøven i QA, om det er nødvendigt.
- **Et eget foto af forsiden ligger i selve bogen** (Jannie og Lars, 1. januar 2027), som et lille JPEG på højst 40.000 tegn, så en ældre version kan have det i `legacy` (50.000) efter en tilbagerulning. Billederne hentes med bøgerne ved hver indlæsning og koster datatrafik. Fravalgt: Firebase Storage, som kræver betalingsplanen og egne regler. Bogen og billedet slettes og kopieres derfor sammen. Tages op igen, hvis reolen bliver langsom at hente.
- **Gamle kopier læses som tekst.** `DOMParser` er forbudt, så fremmed HTML aldrig bliver til en side.
- **Der ligger ingen kopi af databasen på enheden.** Den ville blive liggende efter log ud på en delt computer. Til gengæld hentes reolen igen efter en genindlæsning, og det tæller som læsninger.

## Sletning, log ud og ærlige beskeder

- **Slet spørger først og giver bagefter "Fortryd".** Først når tiden er gået, slettes der noget. "Fortryd" skriver derfor ingenting. Lukkes fanen inden, er bogen der stadig. En besked kan højst holdes åben i 60 sekunder.
- **En konto slettes i rækkefølge:** log ind igen, slet data, se efter på serveren, at de er væk, og slet så login. `firebase/firestore/lite` bruges til eftersynet, fordi den ikke blander det, der endnu ikke er sendt, ind i svaret.
- **Appen siger kun "slettet", når serveren har svaret ja.** Ellers siger den, at den ikke ved det.
- **Én lås i fanen** gælder for indlæsning, kopi og sletning, så de ikke arbejder oven i hinanden.
- **Log ud genindlæser siden,** når brugeren selv har valgt det i den fane. Så er hukommelsen tom. Sker log ud af sig selv, genindlæses der ikke, for det kunne ødelægge tekst, der ikke er gemt.
- **Appen siger aldrig, at en fil er gemt.** Den ved kun, at filen er sendt til browseren.
- **En halv indlæsning eller sletning huskes i browseren** med brugerens id og dato, men uden bøger. På en delt computer kan man derfor se, at nogen har noget, der ikke er færdigt.
- **Google-login bruger `getAuth`,** så login-vinduet kan åbne på en iPhone. Telefoner henter derfor et script fra Google ved hver start. Prøves i QA.
- **Bøger med et rigtigt forsidebillede vises med en tegnet forside,** til billeder er flyttet.

## Kontroller

- **Pakker med alvorlige sårbarheder stopper alt.** Moderate vises, men stopper ikke. De, der var der fra starten, findes kun i udviklingsværktøjer.
- **`eslint-plugin-sonarjs` bruges, selv om licensen har en begrænsning om AI** (Lars, 29. december 2026). Versionen er låst, og en ny gør licenskontrollen rød, så et menneske læser licensen igen.
- **Kontrolprogrammets egne tests springes over på Mac'en,** når intet, de afhænger af, er ændret. GitHub springer aldrig noget over.
- **Tidsgrænser:** 10 sekunder for den hurtige kontrol, 90 for den almindelige og 180 for alt på GitHub. De giver en advarsel og aldrig en rød kontrol.
- **Højst fem browsertests** og højst 150 dokumenter på en reol i dem. Emulatoren kan ikke sende større reoler sikkert.
- **Den lokale spærring er en hjælp og ikke en lås.** Den kan omgås med `--no-verify`. De rigtige låse ligger hos GitHub og Google.

- **SonarQube bruger en nøgle** (Lars, 30. december 2026). Alternativet uden nøgle kræver `id-token: write`, og den rettighed kan også bruges til at bede Google om adgang. Den må kun stå på jobbet, der udgiver. Kontrollen `workflow-locks` holder øje.

Mere om kontrollerne og målingerne står i [kontroller.md](kontroller.md).

## Udgivelse

- **Jannie starter selv en tilbagerulning** (Lars, 30. december 2026). Claude kan kun læse under Actions, for en nøgle, der kan starte workflows, kan også slå dem fra.
- **Appen bygges i et job uden adgang til Google.** Værktøjerne til at bygge kommer i mange pakker, og ingen af dem skal kunne bede om at udgive.
- **Intet gemmes mellem kørsler på GitHub,** heller ikke pakkerne. En branch kunne ellers lægge noget, som næste udgivelse brugte. Det koster cirka et minut pr. kørsel (anslået).
- **Pakkernes egne installationsprogrammer køres ikke** på GitHub (`npm ci --ignore-scripts`). Læsel virker uden dem.
- **`main` kontrolleres som en del af QA-kørslen,** så kontrollerne ikke kører to gange. Alle kontroller køres igen før hver udgivelse, også ved en tilbagerulning.
- **Kontroller, der ikke kører appens kode, har deres eget job på GitHub.** En test kunne ellers ændre deres svar.
- **`package.json` er ikke beskyttet,** så en ny pakke ikke kræver Lars. Til gengæld er versionerne af værktøjerne til kontrollerne låst i `scripts/check-tools.json`. Det koster, at en ny version af dem altid kræver Lars.
- **Nøglen til SonarQube kan mere, end den skal bruges til.** Gratisplanen har kun personlige nøgler. Den laves derfor af et medlem med få rettigheder, og kun selve analysen og et program fra `main` får den at se.
- **Kun det, der har været i QA, kan komme i produktion.** `deploy.yml` ser efter kørslen af `qa.yml` for netop det commit. Skridt undervejs i en pull request kan ikke udgives, og derfor er squash og rebase slået fra.
- **En udgivelse uden et beskyttet miljø stoppes.** GitHub ville ellers selv lave miljøet uden godkendelse.

## Claudes hjælpemidler til Firebase

Google har en [samlet pakke til Claude Code](https://firebase.google.com/docs/ai-assistance/agents/claude-code). Vi bruger to dele af den (30. december 2026):

- **Googles tjekliste til adgangsregler** (`firebase-security-rules-auditor`) er kopieret ind i `.claude/skills/` og læses af `security-reviewer`. Den erstatter vores egen linje om felter.
- **Firebases dokumentation som ren tekst** slås op direkte. Hvordan står i `.claude/rules/verification.md`.

Resten er valgt fra:

| Del | Hvorfor ikke |
|---|---|
| Hele pakken som plugin | Den kommer med over 15 færdigheder på én gang, også til AI i appen, mobilapps og udgivelse fra Mac'en. Det strider mod vores regler, og hver beskrivelse fylder i alle samtaler |
| MCP-serveren | Alt, vi kunne bruge, også at prøve regler og søge i dokumentation, kræver login til Firebase på Mac'en. Emulatorerne prøver reglerne uden |
| `firestore-rules-creation` og agenten `firestore-rules-author` | De kræver mange hjælpefunktioner, og vores regler er tæt på grænsen på 1.000 udtryk. `.claude/rules/data.md` og testene i `tests/rules/` dækker det samme |
| Færdighederne til Firestore, login og hosting | De begynder med at logge ind, oprette en database og udgive. Vores er sat op, og eksemplerne findes i dokumentationen |

Ændres, hvis Google gør det muligt at vælge enkelte dele af pakken, eller serveren kan bruges uden login.

## Kendte grænser

- En anden åben fane eller enhed kan skrive i op til en time, efter at kontoen er slettet.
- Der er intet loft over, hvor mange dokumenter én bruger kan have.
- Får browseren aldrig hentet appens script, bliver startteksten stående uden en knap.
- GitHub sletter kørsler efter 90 dage. En tilbagerulning til en ældre version kan derfor ikke se, om den har været i QA og ude hos brugerne. Den får lov alligevel, hvis den blev udgivet, mens kørslen i QA stadig kunne ses, og kørslen siger det. En gammel release, der blev afvist, kan altså også slippe igennem. Derfor ser den, der godkender, efter, at versionen har været ude. En ny release må højst være knap tre måneder gammel, når den udgives.
- Efter en tilbagerulning kan en version med et kendt sikkerhedshul i en pakke være ude, til den næste release kommer. Kørslen fortæller om hullet, men stopper ikke, for ellers kunne man ikke komme væk fra en version, der er værre.
- En release, der venter på godkendelse, kan holde på pladsen, så en tilbagerulning må vente. Afvis den først. Godkend aldrig en ældre release, der stadig venter, når en nyere er ude: så kommer den gamle tilbage.
- Den, der må ændre workflows på en branch, kan få GitHub til at sætte et grønt mærke på et hvilket som helst commit. Det kan Lars og Jannie selv, men ikke Claudes nøgle. Vi har ikke fundet en lås mod det til en almindelig konto.
- Claudes nøgle handler som ejeren og kan teknisk set godkende den andens pull request. Se [flytning.md](flytning.md#8-forsøg).
