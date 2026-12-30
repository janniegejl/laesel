# Start her

Du laver om på Læsel ved at skrive til Claude på almindeligt dansk. Er du vant til artifacts, så kender du det: Du skriver, hvad du ønsker dig, og ser det ved siden af samtalen. Denne side er nok til at begynde.

## Det skal du have

- **En Mac** og cirka 3 GB ledig plads.
- **Claude-appen** og et abonnement, hvor Claude Code er med, for eksempel Pro. [Hent den til Mac](https://code.claude.com/docs/en/desktop-quickstart), og log ind.
- **Projektets adresse på GitHub.** Den får du af Lars, når projektet ligger klar.

Der mangler nok et par programmer på Mac'en, blandt andet Node og Git. Claude siger hvilke og hjælper dig. Du må også gerne tage det første stykke sammen med Lars.

Har du og Lars allerede kørt hans script på din Mac, ligger programmerne og mappen `laesel` klar. Så vælg den mappe i trin 2, og skriv kun i trin 5: "Start Læsel, og vis mig reolen." Den ene gang bruger I Terminal sammen. Bagefter behøver du den kun, når Claudes nøgle skal skiftes hver tredje måned.

En GitHub-konto kan vente. Den skal først bruges, når dine ændringer skal ud af din Mac, og den sætter du og Lars op sammen.

## Første gang

Det meste er ventetid, mens der bliver hentet.

1. **Åbn Claude-appen,** og tryk på fanen **Code**.
2. **Vælg mappen.** Under skrivefeltet vælger du din Mac under **Local**. Tryk på feltet med mappen, vælg **Open folder…**, og lav en ny mappe, der hedder `laesel`. Læg den i din hjemmemappe og ikke på skrivebordet eller i Dokumenter, som kan være i iCloud. Ser du **Worktree** i samme række, så lad det være slået fra.
3. **Vælg Auto** i samme række. Så spørger Claude ikke om lov til hvert lille skridt. Kan **Auto** ikke vælges, så tag **Accept edits**. Så bliver du spurgt oftere. Er du i tvivl om et spørgsmål, så tryk nej, og skriv: "Hvad betyder det, du spurgte om?"
4. **Vælg Sonnet** som model, også i den række. Den er god til næsten alt og bruger mindre af dit abonnement end Opus.
5. **Skriv denne besked,** og sæt adressen ind:

   ```text
   Hent projektet Læsel ned i denne mappe fra [adressen], og læs CLAUDE.md i det.
   Gør det klar på min Mac. Jeg har aldrig bygget software, så sig til, hvis jeg skal trykke på noget.
   Fortæl mig, hvad du vil hente, og vent på mit ja. Start til sidst appen, og vis mig reolen.
   ```

6. **Hjælp til undervejs.** Spørger Claude-appen, om du stoler på mappen, så svar ja. Det er dit eget projekt. Mac'en kan spørge, om noget må installeres. Din Mac-kode skriver du kun i Mac'ens eget vindue og aldrig til Claude. Skriver Claude, at noget med GitHub eller `gh` mangler, så er det i orden nu. Det kommer, når du får din konto.

**Det virkede,** når du ser en reol med opdigtede bøger. De ligger kun på din Mac, så du kan slette og rode, alt det du vil.

Tryk nu **New session**, og vælg den samme mappe. Så kender Claude projektet fra første ord.

## Din første idé

```text
Vis mig, hvordan en side med mine yndlingscitater kunne se ud.
```

Du får en skitse, du kan se og trykke på. Skriv, hvad du synes: "mere luft", "prøv den i blå" eller "den forrige var bedre". Det er hele måden at arbejde på. Når du er glad for den, spørger Claude, om den skal bygges rigtigt ind i appen.

## Du er vant til artifacts

| | |
|---|---|
| **Det samme** | Du skriver og ser det hurtigt. Du retter, så tit du vil, og kan altid gå tilbage |
| **Bedre** | Skitsen ligner Læsel fra begyndelsen, har bøger på hylden og kan blive til den rigtige app |
| **Tager længere** | At bygge den rigtigt ind, så den gemmer og virker for alle. Det gør du kun med det, du vil beholde |

Du må gerne blive ved med at tegne i almindelige artifacts. Træk filen eller et billede ind, og skriv: "Byg den her."

## Hver gang

- **Begynd** i mappen `laesel` med: "Start Læsel, og fortæl kort, hvad vi er i gang med."
- **Slut** med: "Stop Læsel." Gør det altid, før du slukker eller genstarter Mac'en. Ellers kan det, du sidst har skrevet i øveappen, gå tabt.

## Det skal du aldrig tænke på

- Kode, Git, branches, kommandoer og terminalen. Det er Claudes arbejde, og du bliver i Claude-appen.
- Om du kommer til at ødelægge noget. Det, du laver på din Mac, rører ikke andre. Der skal et ja fra dig til, før det kommer videre, og et tryk mere, før rigtige brugere får det.
- At skrive rigtigt. Halve sætninger, stavefejl og billeder er fint.

## To ting skal du huske

- **Skriv aldrig en adgangskode eller en nøgle til Claude.**
- **Læg aldrig rigtige bøger, private billeder eller links til dine artifacts i projektet.** Det er eller bliver offentligt.

## Når du vil vide mere

| Du vil | Læs |
|---|---|
| Følge en ændring fra idé til færdig | [Hverdagen](docs/guide/1-hverdagen.md) |
| Prøve flere idéer på én gang | [Idéer og branches](docs/guide/2-ideer-og-branches.md) |
| Få mere ud af det, du skriver | [Sådan beder du Claude](docs/guide/3-saadan-beder-du-claude.md) |
| Give ændringer til rigtige brugere | [Udgiv](docs/guide/4-udgiv.md) |
| Have hjælp, fordi noget er galt | [Når noget går galt](docs/guide/5-naar-noget-gaar-galt.md) |
| Vide, hvad der er privat | [Sikkerhed og persondata](docs/guide/6-sikkerhed-og-persondata.md) |
| Vide, hvad det koster, og hvad der skal passes | [Drift](docs/guide/7-drift.md) |
| Arbejde smartere | [Bliv god til Claude](docs/guide/8-bliv-god-til-claude.md) |
| Slå et ord op | [Ordbog](docs/guide/ordbog.md) |

Du behøver ikke læse dem på forhånd. Du kan også bare spørge: "Hvordan udgiver jeg?"
