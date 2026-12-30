# Når noget går galt

Skriv, hvad du ser, og send et billede. Claude kigger selv efter, før du bliver spurgt om noget.

```text
Det virker ikke. Jeg trykkede på Gem, og så blev siden hvid. Se billedet.
```

Du behøver ikke forstå fejlen. Hjælp med tre ting, hvis du kan: Hvor var du (din Mac, QA eller den rigtige app)? Hvad trykkede du på? Hvad havde du regnet med?

## Find dit problem

| Det sker | Gør |
|---|---|
| Du har fortrudt noget | Skriv "jeg har fortrudt det med mærkatet". Kun den idé bliver taget tilbage |
| Siden kan ikke åbnes på din Mac | Skriv "start Læsel" |
| Bøger mangler på din Mac | Genindlæs siden. Det er øvebøger, og en stor øvereol bliver ikke altid vist første gang |
| Reolen er tom i QA eller den rigtige app | Du kan være logget ind på en anden måde end sidst. Log ud, og prøv en af de andre. Tilføj ikke noget imens |
| "Ikke gemt endnu" bliver stående | Lad siden være åben, og tjek nettet |
| Claude siger, at en kontrol er rød | Ingenting. Claude retter det |
| Claude går i ring | Se nedenfor |

**På en iPhone:** Safari advarer ikke, før en fane lukkes. Tryk derfor på Gem, før du skifter til noget andet.

## Når Claude går i ring

Er det samme gået galt to gange, så begynd forfra i en ny samtale. Den gamle er fuld af forsøg, der ikke virkede.

```text
Stop her. Skriv en startbesked, jeg kan bruge i en ny samtale.
```

Tryk **New session**, vælg samme mappe, og sæt beskeden ind.

## Rul den udgivne app tilbage

Gør det, når noget stopper rigtige brugere lige nu. En lille fejl er bedre at rette og udgive igen.

```text
Den nye version er i stykker. Hjælp mig med at rulle tilbage.
```

Claude finder den sidste version, der virkede, og giver dig et link til GitHub. Der trykker du:

1. **Run workflow**. Skriv eller vælg det, Claude har fortalt dig.
2. Den grønne knap **Run workflow**.
3. Når den venter på dig: **Review deployments**, hak ved **production** og **Approve and deploy**.

Bøgerne bliver ikke rørt. Kun selve appen går tilbage. Fejlen skal stadig rettes, før I udgiver igen.

## Du skrev en adgangskode eller en nøgle i chatten

Skift den med det samme dér, hvor den bruges. Det er ikke nok at slette samtalen. Se [Sikkerhed og persondata](6-sikkerhed-og-persondata.md#hvis-det-er-sket).

## Ring til Lars, når

- nogen kan se en andens bøger, eller du tror det. Ring med det samme.
- rigtige bøger er væk. Tilføj ikke noget, før I har talt sammen.
- en nøgle eller noget privat er kommet på GitHub.
- den rigtige app ikke kan åbnes, og en tilbagerulning ikke hjalp.
- der kommer en regning eller en advarsel om forbrug, du ikke forstår.

Alt andet kan vente, til du har prøvet med Claude.
