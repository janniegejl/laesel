# Læsel

Læsel er en dansk læsedagbog på nettet. Du sætter dine bøger på en reol, holder styr på, hvad du læser nu, og hvad du vil læse, giver stjerner og skriver, hvad du syntes.

Den er under opbygning. Den første side, Min bogreol, er bygget. Resten står i [flytteplanen](docs/flytteplan.md). Appen er ikke åben for nye brugere endnu.

## For den, der ejer og former Læsel

Begynd med [START-HER.md](START-HER.md). Den er på én side og kræver ikke, at du kan kode. Resten af guiden ligger i [docs/guide](docs/guide/1-hverdagen.md).

## For udviklere

Læsel er skrevet i Vue og TypeScript med Firebase til login og database. Koden er på engelsk, og alt, brugeren ser, er på dansk.

Du skal bruge en Mac eller Linux (x64) og Node 24.18 eller nyere. Den præcise version står i `.node-version`.

```sh
npm ci
npm run setup
npm run dev
```

- `npm run setup` viser, hvad der skal hentes (Java, emulator, browser til tests og kontrolværktøjer), og spørger først. Det hele bliver i projektmappen, undtagen testbrowseren.
- `npm run dev` starter appen på http://localhost:5173 med et øvelogin og opdigtede bøger. Der kræves ingen konto og ingen nøgler.
- `npm run check:quick` bruges undervejs, og `npm run check` før en pull request.

| Læs | Om |
|---|---|
| [docs/beslutninger.md](docs/beslutninger.md) | Hvorfor det er bygget, som det er |
| [docs/designregler.md](docs/designregler.md) | Udseende, sprog og navne på komponenter |
| [docs/kontroller.md](docs/kontroller.md) | Hvad der bliver kontrolleret, og hvad der ikke gør |
| [docs/opsaetning.md](docs/opsaetning.md) | Opsætning af Firebase og GitHub |
| [CLAUDE.md](CLAUDE.md) | Sådan arbejder Claude i projektet |

Koden er skrevet med Claude. Appen selv bruger ikke AI.

Har du fundet et sikkerhedshul, så skriv ikke detaljerne i en offentlig issue. Opret en, der kun siger, at du har fundet noget, så aftaler vi resten.

## Licens

Der er ikke valgt en licens. Alle rettigheder er forbeholdt, indtil ejeren beslutter andet. Du kan læse koden her, men du har ikke fået lov til at genbruge kode, tegninger, tekster eller navnet.
