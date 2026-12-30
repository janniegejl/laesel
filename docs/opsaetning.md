# Opsætning

Alt, et menneske skal gøre uden for repoet, før Læsel kan udgives. Slået op i den officielle dokumentation 30. december 2026. Menuer flytter sig: passer et navn ikke, så følg linket ved trinnet. **Ikke bekræftet** betyder, at dokumentationen ikke svarer, eller at ingen har prøvet det endnu.

## Hvem gør hvad, og hvor lang tid tager det

Tiderne er anslået.

| Rækkefølge | Hvem | Tid |
|---|---|---|
| 1. [Nu](#1-nu) | Lars | 20 min. |
| 2. [Når Firebase er klar](#2-når-firebase-er-klar) | Lars, og Jannie siger ja til en invitation | 1 time |
| 3. [flytning.md](flytning.md): offentligt repo, ny ejer og låse | Lars og Jannie sammen | 2 timer |
| 4. [Googles adgang til GitHub](#4-googles-adgang-til-github) | Lars hos Google, Jannie hos GitHub | 1 time |
| 5. [Prøv i QA](#5-prøv-i-qa) | Lars og Jannie | 1-2 timer |
| 6. [Før andre lukkes ind](#6-før-andre-lukkes-ind) | Begge | Når det bliver aktuelt |
| 7. [Login med Apple](#7-login-med-apple). **På pause** | Ejeren af medlemskabet hos Apple, Lars hos Firebase | Først, når der er en app i App Store |

**Et script tager det meste.** Lars kører denne linje i Terminal i projektets mappe, når scriptet selv ligger på `main`, hans egen kopi er opdateret med `git switch main && git pull`, og ingen pull request er åben:

```bash
node scripts/start/setup-lars.mjs
```

- Det tager trin 2 og 4 her og Lars' del af [flytning.md](flytning.md). Når det er Jannies tur, skriver det den linje, hun skal køre på sin Mac. Lad begge være åbne: de venter på hinanden.
- **Det kan stoppes og køres igen.** Det ser på GitHub, hvad der er gjort. Med `--show` fortæller det kun, hvad der mangler, og ændrer intet.
- **Google-login sker stadig kun i browseren.** Scriptet lægger en færdig blok på udklipsholderen. Den sættes ind i Cloud Shell, og den linje, blokken slutter med, kopieres tilbage.
- **Det gør I selv, når scriptet beder om det:** opretter de to projekter, trykker **Get started** og vælger login-måder, inviterer Jannie som ejer, læser loggene igennem og siger ja til at gøre repoet offentligt og flytte det.
- **Claude må ikke køre det.** `guard` afviser det, og scriptet stopper uden et menneske ved terminalen.
- **Ikke bekræftet:** Scriptet er prøvet mod et opdigtet GitHub og Google og aldrig på rigtige konti. Siger det stop, så tag trinnet i hånden. Resten af siden beskriver hvert trin.

Trin 3 skal komme før trin 4. Google-adgangen er bundet til ejerens navn, og kun repoets ejer kan lave GitHubs miljøer. På en gratis konto kan [miljøer kun sættes op i et offentligt repo](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments).

## Tre regler

- **Ingen nøglefiler.** Der skal aldrig laves eller hentes en nøgle til en servicekonto. Beder en vejledning om det, er det den forkerte vejledning.
- **Ingen Google-login på Mac'erne.** Kommandoerne med `gcloud` køres i [Cloud Shell](https://docs.cloud.google.com/shell/docs/launching-cloud-shell), som er en terminal i browseren: vælg projektet i Google Cloud-konsollen, og klik **Activate Cloud Shell**.
- **Intet hemmeligt i en chat,** heller ikke adgangskoder til testkonti.

## Navne, der bruges alle steder

| Navn | Hvor | Værdi |
|---|---|---|
| `qa`, `production` | GitHub-miljøer og hosting-mål i `firebase.json` | |
| `FIREBASE_PROJECT_ID` | Variabel i hvert miljø | `<projekt-id>` |
| `FIREBASE_HOSTING_SITE` | Variabel i hvert miljø | `<site-id>` |
| `GOOGLE_WORKLOAD_IDENTITY_PROVIDER` | Variabel i hvert miljø | `projects/<projektnummer>/locations/global/workloadIdentityPools/github/providers/laesel-deploy` |
| `GOOGLE_SERVICE_ACCOUNT` | Variabel i hvert miljø | `laesel-deploy@<projekt-id>.iam.gserviceaccount.com` |
| `SONAR_PROJECT_KEY`, `SONAR_ORGANIZATION` | Variabler for hele repoet | Fra SonarQube, se [flytning.md](flytning.md) |
| `SONAR_TOKEN` | Secret til Actions og til Dependabot | Fra SonarQube, se [flytning.md](flytning.md) |
| `github` | Pool i Google | |
| `laesel-deploy` | Provider og servicekonto i Google | |
| `laeselDeploy` | Rolle i Google | |

Kun `SONAR_TOKEN` er hemmelig. Resten er variabler, ikke secrets.

## 1. Nu

Repoet er privat på Lars' konto, og der er ingen Firebase-projekter.

1. **Kør `npm run setup` og derefter `npm run check`.**
   - Det virkede, når begge slutter uden røde linjer.
2. **Skjul mailadressen i commits.** Slå **Keep my email address private** til under **Settings → Emails** på GitHub, og brug den anonyme adresse i Git. Den gælder kun nye commits. ([GitHub](https://docs.github.com/en/account-and-profile/reference/email-addresses-reference))
   - Se efter med `git log --all --format='%ae%n%ce' | sort -u`. Hver linje skal slutte på `users.noreply.github.com` eller være en `noreply`-adresse.
   - Står der en rigtig adresse i gamle commits, så beslut **før det første push**, om den må blive offentlig, eller om historikken skal skrives om. Når repoet er offentligt, kan det ikke gøres om.
3. **Opret repoet som Private,** hvis det ikke findes, og send `main` op. Den lokale spærring tillader det første push til et tomt repo og afviser alle senere. ([GitHub](https://docs.github.com/en/repositories/creating-and-managing-repositories/quickstart-for-repositories))
   - Det virkede, når der står **Private** ved navnet.
4. **Se første kørsel under Actions.** Den hedder **QA** og kører alle kontroller. CodeQL, nye pakker og SonarQube skriver "Ikke slået til endnu", og udgivelsen springes over, fordi miljøet `qa` ikke findes.
   - Det virkede, når jobbet **Klar til main** er grønt. Det var den første gang, 2026-12-30.

Så længe repoet er privat, gælder dette:

- **Kørsler koster af en kvote.** GitHub Free har kørsler for 12 dollar om måneden med, Pro for 18. En almindelig Linux-maskine koster 0,006 dollar i minuttet, så det er cirka 2.000 og 3.000 minutter. Offentlige repoer kører gratis på standardmaskinerne. ([GitHub](https://docs.github.com/en/billing/concepts/product-billing/github-actions))
- **Der er ingen rigtige låse på GitHub Free.** `main` er kun beskyttet af den lokale spærring, som kan omgås.
- **Udgiv ingen release.** Et workflow, der bruger et miljø, som ikke findes, [opretter det uden beskyttelse](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments). Læsels workflows ser efter først og springer udgivelsen over, men versionen ville være brugt.

## 2. Når Firebase er klar

Trin 1-7 laves to gange: én gang for QA og én gang for produktion. Brug to adskilte projekter og ikke to hosting-sites i ét projekt, for et projekt har [én fælles liste over brugere](https://firebase.google.com/docs/hosting/multisites).

1. **Opret projektet** i [Firebase-konsollen](https://console.firebase.google.com/), og bliv på gratisplanen Spark. Slå Gemini og Google Analytics fra, hvis du bliver spurgt; appen bruger dem ikke. ([Firebase](https://firebase.google.com/docs/web/setup))
   - Skriv projekt-id og projektnummer ned. Begge står under **Project settings**. Id'et kan ikke ændres.
2. **Opret databasen i `eur3`.** Vælg **Databases & Storage → Firestore → Create database**, Standard edition, database-id `(default)`, placering `eur3` og **production mode**. ([Firebase](https://firebase.google.com/docs/firestore/quickstart), [placeringer](https://firebase.google.com/docs/firestore/locations))
   - **Gør det før alt andet, og se, at der står `eur3`.** Placeringen kan aldrig ændres. Mangler databasen, når Firebases værktøj udgiver reglerne, prøver det selv at oprette den. `firebase.json` beder om `eur3`, men uden den linje er standarden `nam5` i USA.
3. **Slå login til.** Der er tre måder at logge ind på: e-mail med adgangskode, Google og Apple. Slå aldrig **Anonymous** eller andre til. Apple [er på pause](#7-login-med-apple). Under **Security → Authentication → Sign-in method** slås **Email/Password** og **Google** til. Lad login uden adgangskode (e-mail-link) være slået fra. ([e-mail](https://firebase.google.com/docs/auth/web/password-auth), [Google](https://firebase.google.com/docs/auth/web/google-signin))
   - Det virkede, når begge står som slået til på listen.
4. **Luk for nye brugere, men ikke for sletning.** Under **Settings → User actions** i Authentication er der to valg, ét for at oprette og ét for at slette. Slå kun **oprette** fra. Slås sletning fra, virker "Slet min konto" ikke. ([Google](https://docs.cloud.google.com/identity-platform/docs/concepts-manage-users))
   - Valgenes præcise navne i Firebase-konsollen er **ikke bekræftet**. I Googles API hedder de `disabledUserSignup` og `disabledUserDeletion`, og [de er uafhængige](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v2/Config). Det endelige bevis er forsøget i trin 5.
5. **Se, at Email enumeration protection er slået til** samme sted. Den gør, at ingen kan bruge login til at finde ud af, hvem der har en konto. Nye projekter har den fra starten. ([Google](https://docs.cloud.google.com/identity-platform/docs/admin/email-enumeration-protection))
6. **Registrér appen, og start hosting.** Tilføj en web-app under **Project settings**, og åbn **Hosting & Serverless → Hosting**. Kør ikke de kommandoer, siden foreslår. ([web-app](https://firebase.google.com/docs/web/setup), [hosting](https://firebase.google.com/docs/hosting/quickstart))
   - Skriv site-id'et ned. Det er første del af adressen `<site-id>.web.app`.
7. **Gør Jannie til ejer af projektet:** tandhjulet → **Permissions** → **Add member** → rollen **Owner**. Hun skal sige ja i en mail, og først derefter er hun ejer. ([Firebase](https://support.google.com/firebase/answer/7000272))
   - Hendes Google-konto skal have totrinslogin. Ejeren kan læse alt i databasen.
8. **Læg de to web-opsætninger i `src/data/firebaseConfig.ts`** gennem en pull request. De står under **Project settings → Your apps**.
   - Skriv også adresserne i `addressOf` i samme fil: `https://<site-id>.web.app` uden skråstreg til sidst. Dér læser Claude dem, og udgivelsen stopper, hvis de ikke passer.
   - `authDomain` skal være `<projekt-id>.firebaseapp.com`. Sikkerhedsheaderne tillader kun login-vinduet dér.
   - `apiKey` er offentlig og må ligge i koden, men kun i den fil. Det er `firestore.rules`, der beskytter data.
   - Det virkede, når `npm run check` er grøn.
9. **Opret Jannies konti,** én i hvert projekt: **Authentication → Users → Add user**. Brug en lang, tilfældig adgangskode, og gem den ikke. Jannie vælger selv sin egen med "Glemt adgangskode?" i appen, når den er udgivet. ([Firebase](https://firebase.google.com/docs/auth/web/manage-users))
   - Det virkede, når kontoen står på listen. Hun begynder med adgangskode, til Google-login er prøvet.

**Pris:** Gratisplanen har blandt andet 1 GiB data, 50.000 læsninger og 20.000 skrivninger om dagen i databasen og 360 MB om dagen fra hosting. ([priser](https://firebase.google.com/pricing))

Gå nu til [flytning.md](flytning.md), og kom tilbage til trin 4.

## 4. Googles adgang til GitHub

GitHub beder om adgang, hver gang der udgives. Google ser på, hvem der spørger, og giver en adgang, der hurtigt udløber (Workload Identity Federation). **En forkert betingelse kan lade fremmede udgive appen.** Skriv derfor ikke noget af i hånden, og spring ikke eftersynet over.

### Hvad hver betingelse stopper

| Betingelse | Stopper |
|---|---|
| `repository_id` | Alle andre repoer, også kopier (forks) og et nyt repo med samme navn. |
| `job_workflow_ref` | Andre workflows i repoet og en ændret `deploy.yml` på en branch eller et tag. |
| `environment` (kun produktion) | Kørsler uden for miljøet `production`, som venter på Jannies godkendelse. |

To ting stopper de **ikke**:

- Et workflow på en branch kan kalde den rigtige `deploy.yml` på `main`. Det stoppes af miljøets regel for branches og af, at `deploy.yml` kræver, at versionen ligger på `main`.
- Betingelsen om miljøet er kun noget værd, hvis `production` har sin beskyttelse. Lav miljøerne i [flytning.md](flytning.md) først.

Bind aldrig til feltet `sub`, som mange vejledninger viser. [GitHub ændrede formatet](https://docs.github.com/en/actions/reference/security/oidc) for repoer, der er oprettet, omdøbt eller flyttet efter 15. juli 2026.

### Kommandoerne

Kør blokkene i Cloud Shell, først for QA og så for produktion. Kilder: [Googles vejledning til GitHub](https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines) og [sikkerhedsrådene til `google-github-actions/auth`](https://github.com/google-github-actions/auth/blob/v3.1.0/docs/SECURITY_CONSIDERATIONS.md).

1. **Sæt værdierne.** Ret de tre første linjer. `<ejer>` er repoets nye ejer, skrevet med samme store og små bogstaver som på GitHub.

   ```sh
   PROJEKT="<projekt-id>"
   MILJOE="qa" # eller production
   EJER="<ejer>"

   REPO_ID=$(curl -sfL "https://api.github.com/repos/$EJER/laesel" | jq -r .id)
   PROJEKT_NR=$(gcloud projects describe "$PROJEKT" --format='value(projectNumber)')
   KONTO="laesel-deploy@$PROJEKT.iam.gserviceaccount.com"
   echo "projekt=$PROJEKT nr=$PROJEKT_NR miljø=$MILJOE repo=$EJER/laesel id=$REPO_ID"
   ```

   - Fortsæt kun, hvis `nr` og `id` begge er tal. ([`projects describe`](https://docs.cloud.google.com/sdk/gcloud/reference/projects/describe))

2. **Slå de tjenester til, udgivelsen bruger.** Servicekontoen må ikke selv kunne slå noget til. ([`services enable`](https://docs.cloud.google.com/sdk/gcloud/reference/services/enable))

   ```sh
   gcloud services enable iam.googleapis.com sts.googleapis.com iamcredentials.googleapis.com \
     serviceusage.googleapis.com firebase.googleapis.com firebasehosting.googleapis.com \
     firebaserules.googleapis.com firestore.googleapis.com --project="$PROJEKT"
   ```

   - Det virkede, når kommandoen slutter uden fejl.

3. **Lav rollen og servicekontoen.** Rollen kan udgive hosting og adgangsregler. Den kan ikke læse eller ændre brugernes data, ikke slette et site og ikke give andre adgang. ([`roles create`](https://docs.cloud.google.com/sdk/gcloud/reference/iam/roles/create), [`service-accounts create`](https://docs.cloud.google.com/sdk/gcloud/reference/iam/service-accounts/create), [`add-iam-policy-binding`](https://docs.cloud.google.com/sdk/gcloud/reference/projects/add-iam-policy-binding))

   ```sh
   gcloud iam roles create laeselDeploy --project="$PROJEKT" --title="Laesel deploy" --stage=GA \
     --permissions=firebase.projects.get,firebasehosting.sites.get,firebasehosting.sites.list,firebasehosting.sites.update,firebaserules.releases.create,firebaserules.releases.get,firebaserules.releases.list,firebaserules.releases.update,firebaserules.rulesets.create,firebaserules.rulesets.get,firebaserules.rulesets.list,firebaserules.rulesets.test,serviceusage.services.get,serviceusage.services.use

   gcloud iam service-accounts create laesel-deploy --project="$PROJEKT" --display-name="Laesel deploy"

   gcloud projects add-iam-policy-binding "$PROJEKT" --member="serviceAccount:$KONTO" \
     --role="projects/$PROJEKT/roles/laeselDeploy" --condition=None
   ```

   - Alle rettigheder [kan bruges i egne roller](https://docs.cloud.google.com/iam/docs/custom-roles-permissions-support). Listen er udledt af koden i `firebase-tools` 16.0.1. At den er nok, er **ikke bekræftet**, før den første udgivelse til QA er grøn.
   - Mangler der en rettighed, står dens navn i udgivelsens fejl. Giv kun den ene.
   - **Ingen `datastore.`-rettigheder:** `firebase-tools` spørger, om databasen findes, men går videre, når den får nej. Det er læst i koden og ikke prøvet. Siger den første udgivelse alligevel nej og nævner databasen, så tilføj kun `datastore.databases.getMetadata`, som viser databasens indstillinger og ikke indholdet. Giv aldrig noget med `datastore.entities`, eller noget, der kan oprette eller slette: så kunne udgivelsen røre brugernes data.
   - Udvej, hvis rollen driller: [`roles/firebasehosting.admin`](https://docs.cloud.google.com/iam/docs/roles-permissions/firebasehosting) og [`roles/firebaserules.admin`](https://docs.cloud.google.com/iam/docs/roles-permissions/firebaserules) sammen med de to `serviceusage`-rettigheder. De kan også slette.

4. **Lav poolen og betingelsen.** Der må kun være én provider i poolen, for adgangen i trin 5 gælder alle providere i den. ([`workload-identity-pools create`](https://docs.cloud.google.com/sdk/gcloud/reference/iam/workload-identity-pools/create), [`providers create-oidc`](https://docs.cloud.google.com/sdk/gcloud/reference/iam/workload-identity-pools/providers/create-oidc))

   ```sh
   BETINGELSE="assertion.repository_id == '$REPO_ID' && assertion.job_workflow_ref == '$EJER/laesel/.github/workflows/deploy.yml@refs/heads/main'"
   FELTER="google.subject=assertion.sub,attribute.repository_id=assertion.repository_id,attribute.job_workflow_ref=assertion.job_workflow_ref"
   if [ "$MILJOE" = "production" ]; then
     BETINGELSE="$BETINGELSE && assertion.environment == 'production'"
     FELTER="$FELTER,attribute.environment=assertion.environment"
   fi
   echo "$BETINGELSE"

   gcloud iam workload-identity-pools create github --project="$PROJEKT" --location=global \
     --display-name="GitHub"

   gcloud iam workload-identity-pools providers create-oidc laesel-deploy --project="$PROJEKT" \
     --location=global --workload-identity-pool=github \
     --issuer-uri="https://token.actions.githubusercontent.com" \
     --attribute-mapping="$FELTER" --attribute-condition="$BETINGELSE"
   ```

   - Læs den udskrevne betingelse, før du går videre. Produktion skal have tre led, QA to.

5. **Lad netop dette repo bruge servicekontoen.** Her skal projekt**nummeret** bruges, ikke id'et. ([`service-accounts add-iam-policy-binding`](https://docs.cloud.google.com/sdk/gcloud/reference/iam/service-accounts/add-iam-policy-binding))

   ```sh
   gcloud iam service-accounts add-iam-policy-binding "$KONTO" --project="$PROJEKT" \
     --role=roles/iam.workloadIdentityUser \
     --member="principalSet://iam.googleapis.com/projects/$PROJEKT_NR/locations/global/workloadIdentityPools/github/attribute.repository_id/$REPO_ID"
   ```

   - Det virkede, når svaret viser et medlem, der slutter på repoets id.

6. **Efterse det hele.**

   ```sh
   gcloud iam workload-identity-pools providers list --project="$PROJEKT" --location=global \
     --workload-identity-pool=github --format='yaml(name,attributeCondition,attributeMapping)'
   gcloud iam service-accounts get-iam-policy "$KONTO" --project="$PROJEKT"
   gcloud projects get-iam-policy "$PROJEKT" --flatten='bindings[].members' \
     --filter="bindings.members:$KONTO" --format='value(bindings.role)'
   gcloud iam service-accounts keys list --iam-account="$KONTO" --managed-by=user
   ```

   - **Første svar:** én provider med den betingelse, du læste i trin 4. `name` er værdien til `GOOGLE_WORKLOAD_IDENTITY_PROVIDER`.
   - **Andet svar:** ét medlem, som slutter på repoets id. Der må ikke stå `*`, `allUsers` eller et menneske.
   - **Tredje svar:** kun `laeselDeploy`.
   - **Fjerde svar:** ingen nøgler. Står der én, så slet den og find ud af, hvem der lavede den.

7. **Jannie lægger de fire variabler i miljøet** på GitHub: **Settings → Environments →** `qa` eller `production` **→ Environment variables**. Navnene står [øverst](#navne-der-bruges-alle-steder). ([GitHub](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables))
   - Læg dem i miljøet og ikke på hele repoet. Ellers kan QA komme til at pege på produktion.

### Første udgivelse

1. **Kør `qa.yml` igen** under **Actions**, eller læg en lille ændring på `main`.
   - Det virkede, når `https://<site-id>.web.app/version.json` viser den nye version og `environment` er `qa`, og når Firestores fane **Rules** viser indholdet af `firestore.rules`.
2. **Prøv, at Google afviser andre,** før produktion får sin første release: [forsøget i flytning.md](flytning.md#forsøg-at-google-afviser-andre).
3. **Udgiv den første release,** og godkend den som Jannie. Det er samtidig forsøg 9 i flytning.md.
   - Det virkede, når `version.json` på produktionens adresse viser den nye version, og `environment` er `production`.

## 5. Prøv i QA

Emulatoren svarer ikke som Google i alt. Indtil et punkt er prøvet, er det **ikke bekræftet**. Skriv dato og resultat i `docs/kontroller.md`.

**Adgang**

- [ ] Opret en ny bruger med e-mail. Det afvises med appens danske besked.
- [ ] Log ind med en Google-konto, der ikke er oprettet. Det afvises også, og kontoen står ikke under **Users** bagefter. Begge forsøg gentages i produktion.
- [ ] Slet en testkonto i appen. Den forsvinder fra **Users**, og dens bøger er væk fra Firestore.
- [ ] Log ind med Google på en testkonto, der begyndte med adgangskode. Er det samme reol, og virker adgangskoden stadig? Prøv det, før Jannie gør det med sin egen.
- [ ] "Glemt adgangskode?" sender en mail, der virker.
- [ ] Opret en testkonto med adgangskode uden at bekræfte adressen, og log derefter ind med Google på samme adresse. Se, hvad der sker med den gamle adgangskode, og om den, der allerede var logget ind, bliver smidt ud med det samme. En gammel adgang kan leve i op til en time. Det betyder noget, hvis en fremmed har oprettet en konto med en andens adresse. Afgør så, om adressen skal bekræftes, før man kan bruge appen.

**Google-login og headere**

- [ ] Google-login virker på en computer, og browserens konsol viser ingen afvisninger. Vinduet bruger adresser under `/__/auth/`, som emulatoren ikke har.
- [ ] Google-login virker i Safari på en iPhone.
- [ ] Appen starter på en iPhone, også på et langsomt net.
- [ ] En fil, der ikke findes i `assets/`, svarer 404 med `Cache-Control: no-store`: `curl -sI https://<site-id>.web.app/assets/findes-ikke.js`

**Login med Apple,** når det er slået til

- [ ] Virker på en computer, og browserens konsol viser ingen afvisninger.
- [ ] Virker i Safari på en iPhone, både når telefonen er logget ind med en Apple-konto, og når den ikke er.
- [ ] En Apple-konto, der ikke er oprettet, afvises, så længe der er lukket for nye brugere. Den står ikke under **Users** bagefter.
- [ ] Med **Skjul min e-mail** kommer en ny, tom konto, og appen forklarer hvorfor. "Slet min konto" virker også for den.
- [ ] Log ind med Apple på en testkonto, der begyndte med adgangskode eller Google, og del den samme adresse. Er det samme reol?
- [ ] Efter "Slet min konto" er brugeren væk fra **Users**, bøgerne er væk, og Læsel står ikke længere på telefonen under **Log ind med Apple** i indstillingerne for Apple-kontoen.
- [ ] En mail fra Firebase når frem til en skjult adresse.

**Bøger**

- [ ] Læs en opdigtet kopi med over 200 bøger ind på én gang. Reglerne må højst bruge 1.000 udtryk, og det vides ikke, om Google tæller for hver bog eller for alle 200 tilsammen.
- [ ] Slet en bog på en telefon, og fortryd.
- [ ] Brug login, reol og bogformular med en skærmlæser (VoiceOver).

**Udgivelse**

- [ ] Rul QA tilbage til en tidligere release: **Actions → Rul tilbage → Run workflow**, og vælg `qa`. Læg derefter en lille ændring på `main`, så QA får den nyeste version igen.
- [ ] Se i kørslen, hvor lang tid det hele tog. Alle kontroller køres igen på den gamle version, før den udgives.
- [ ] Øv [nødudgangen](#nødudgangen-når-github-ikke-kan-rulle-tilbage) i QA.
- [ ] Gentag tilbagerulningen i QA, hver gang `checks.yml` eller `deploy.yml` er ændret. Den nye fil skal også virke på en gammel version.

### Nødudgangen: når GitHub ikke kan rulle tilbage

Brug den kun, når brugerne har en ødelagt version, og **Rul tilbage** på GitHub er nede, rød eller for langsom. Den går uden om alle kontroller. Lars gør det med sin egen adgang til Firebase, aldrig Claude.

1. Åbn projektet for **produktion** i [Firebase-konsollen](https://console.firebase.google.com), og se efter, at det er det rigtige.
2. **Hosting & Serverless → Hosting**, og find tabellen med tidligere udgivelser (**Release history**). Versionen, for eksempel `v2026.4`, står som besked på hver.
3. Hold musen over den seneste, der virkede, klik **⋮ → Roll back**, og bekræft. ([Firebase](https://firebase.google.com/docs/hosting/manage-hosting-resources))
4. **Se efter:** `https://<site-id>.web.app/version.json` viser den gamle version.
5. **Afvis en release, der venter** på godkendelse under Actions. Ellers kan den komme oven i.
6. **Skriv til Jannie,** hvad der er ude, og hvorfor. Den næste release, der godkendes, tager over igen, så fejlen skal være rettet i den.

- Kun appen rulles tilbage. Data og adgangsregler bliver, som de er. Passer den gamle app ikke til de nye regler, er en rettelse gennem QA den eneste vej.
- Firebase gemmer kun de udgivelser, der er sat plads af til. Er listen kort, så se indstillingen for, hvor mange der gemmes, samme sted.

## 6. Før andre lukkes ind

Indtil alt her er gjort, er oprettelse lukket i både QA og produktion. **QA forbliver lukket bagefter.**

- [ ] **Betalingsplan i produktion.** Skift til Blaze. Forbrug over gratisgrænserne koster derefter penge. ([planer](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans))
- [ ] **Budgetalarm.** Firebase spørger, når du skifter. Sæt et lille beløb og flere trin, for eksempel 50, 90 og 100 %. Alarmen sender en mail, men [stopper ikke forbruget](https://firebase.google.com/docs/projects/billing/avoid-surprise-bills), og Firestore har intet loft, der gør. Sørg for, at begge får mailen.
- [ ] **Daglig backup.** I Google Cloud-konsollen: Åbn siden **Databases** for Firestore, klik **Edit settings** i kolonnen **Scheduled backups**, derefter **Edit**, og vælg **Daily**. En kopi gemmes i højst 14 uger. Backup er ikke med i det gratis. ([backup](https://firebase.google.com/docs/firestore/backups), [priser](https://cloud.google.com/firestore/pricing))
- [ ] **Øv en gendannelse uden for produktion.** En backup gendannes altid til en **ny** database, aldrig oven i den gamle. Appen bruger `(default)`, så skriv under øvelsen ned, hvordan data kommer tilbage dertil. Øves det i QA, skal QA også have betalingsplanen imens.
- [ ] **Øv en tilbagerulning** af appen i QA. Se [prøverne](#5-prøv-i-qa).
- [ ] **App Check,** så databasen er sværere at bruge uden om appen. ([opsætning](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider), [slå kravet til](https://firebase.google.com/docs/app-check/enable-enforcement))
  - Det kræver en ændring i koden og flere adresser i sikkerhedsheaderne i `firebase.json`: `https://content-firebaseappcheck.googleapis.com` i `connect-src`, `https://www.google.com/recaptcha/` og `https://www.gstatic.com/recaptcha/` i `script-src` og Googles adresse i `frame-src`. Adresserne er fundet i pakkens kode og er **ikke bekræftet** ved forsøg.
  - Slå først kravet til, når tallene viser, at appens egne kald bliver godkendt.
- [ ] **Privatlivspolitik,** læst af en, der har forstand på det. Den skal sige, at [login-data kun behandles i USA](https://firebase.google.com/support/privacy). Claude kan skrive et udkast, men ikke give juridisk rådgivning.
- [ ] **Databehandleraftale med Google.** Læs [Firebases vilkår](https://firebase.google.com/terms/data-processing-terms), og gem en kopi med dato. Hvor den accepteres i konsollen, er **ikke bekræftet**.
- [ ] **Sletning og udlevering af data** er prøvet i produktion med en testkonto.
- [ ] **Rettigheder** til forsider og bagsidetekster er afklaret, eller de er udeladt.
- [ ] **Kendte huller** er accepteret eller lukket: En anden åben fane eller enhed kan skrive i op til en time, efter at kontoen er slettet, og der er intet loft over, hvor mange dokumenter én bruger kan lægge ind.
- [ ] **Eget domæne** er valgfrit. Det kræver, at `authDomain` og `frame-src` tænkes igennem igen. ([Firebase](https://firebase.google.com/docs/hosting/custom-domain))
- [ ] **Til sidst: åbn for oprettelse,** kun i produktion, og opret en testbruger for at se det virke.

## 7. Login med Apple

**På pause siden 30. december 2026,** se [opgaven](https://github.com/larsbaunwall/laesel/issues/34). Apple kræver [en app i App Store](https://developer.apple.com/sign-in-with-apple/usage-guidelines-for-websites-and-other-platforms/), som [selv bruger Log ind med Apple](https://developer.apple.com/documentation/signinwithapple/configuring-your-environment-for-sign-in-with-apple), før et website må bruge det. Læsel er kun et website. Nogle udviklere fortæller, at det virker med et App ID alene, men det er imod Apples regler og **ikke bekræftet**. Betal derfor ikke for et medlemskab kun for loginets skyld.

**Appen kan udgives uden Apple.** Knappen vises kun i et miljø, hvor Apple er slået til i koden, og den er slået fra i QA og produktion. E-mail og Google virker uden. Resten af afsnittet gælder, når kravet er opfyldt.

**Prisen** er [99 dollar om året](https://developer.apple.com/help/account/membership/program-enrollment/) for Apple Developer Program. Beløbet i kroner vises ved tilmeldingen. En gratis udviklerkonto er ikke nok: [Firebase kræver medlemskabet](https://firebase.google.com/docs/auth/web/apple).

### Hvem skal eje medlemskabet?

**Den, der ejer appen i App Store, og som skal eje Læsel på langt sigt.** Vælg rigtigt, før den første bruger logger ind med Apple, for det er svært at gøre om:

- Apple kan kun flytte en app, der [har været i App Store](https://developer.apple.com/help/app-store-connect/transfer-an-app/app-transfer-criteria/). Om et website kan følge med, er **ikke bekræftet**.
- Et personligt medlemskab [skifter kun ejer med Apples hjælp og i få tilfælde](https://developer.apple.com/help/account/membership/updating-your-account-information/).
- Apple giver hver bruger [et nummer og en skjult adresse, der hører til ejerens medlemskab](https://developer.apple.com/documentation/signinwithapple/transferring-your-apps-and-users-to-another-team). Skifter ejeren, ligner alle, der bruger Apple, nye brugere med en tom reol.

Et personligt medlemskab kræver ejerens rigtige navn, eget betalingskort og en Apple-konto med totrinslogin, og kun ejeren har adgang til siderne nedenfor. I et firmas medlemskab kan [en administrator](https://developer.apple.com/help/account/capabilities/about-sign-in-with-apple/) også gøre det.

### Sådan gør I

Lav trin 2-7 to gange, én gang for QA og én gang for produktion. Så kan en nøgle skiftes ét sted uden at røre det andet. Alt hos Apple ligger under [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources).

1. **Find medlemskabet frem,** eller lad ejeren [melde sig ind](https://developer.apple.com/programs/enroll/), og slå **Auto-renew** til under **Membership details**, hvis det kan vælges.
   - Det virkede, når **Membership details** viser et **Team ID** på 10 tegn. Skriv det ned.
2. **Lav et App ID:** **Identifiers → + → App IDs**, type **App**. Skriv en beskrivelse, vælg **Explicit**, og giv det et navn som `<omvendt-domæne>.laesel.qa`. Sæt hak ved **Sign in with Apple**. ([Apple](https://developer.apple.com/help/account/identifiers/register-an-app-id/))
   - Er der allerede en app til Læsel, så brug dens App ID til produktion.
3. **Lav et Services ID:** **Identifiers → + → Services IDs**, for eksempel `<omvendt-domæne>.laesel.qa.web`. Skriv `Læsel` som beskrivelse. ([Apple](https://developer.apple.com/help/account/identifiers/register-a-services-id/))
4. **Forbind det med adressen:** Åbn dit Services ID, sæt hak ved **Sign in with Apple**, klik **Configure**, og vælg App ID'et fra trin 2. ([Apple](https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web/))

   | Miljø | Domæne | Return URL |
   |---|---|---|
   | QA | `<projekt-id for QA>.firebaseapp.com` | `https://<projekt-id for QA>.firebaseapp.com/__/auth/handler` |
   | Produktion | `<projekt-id for produktion>.firebaseapp.com` | `https://<projekt-id for produktion>.firebaseapp.com/__/auth/handler` |

   - Det er projektets adresse hos Firebase og ikke appens `web.app`-adresse. Den skal være den samme som `authDomain` i `src/data/firebaseConfig.ts`.
   - Det virkede, når adresserne stadig står der, efter at I har klikket **Continue** og **Save** og åbnet siden igen.
5. **Lav en nøgle:** **Keys → +**, sæt hak ved **Sign in with Apple**, vælg App ID'et, og hent filen. Skriv nøglens **Key ID** ned. ([Apple](https://developer.apple.com/help/account/capabilities/create-a-sign-in-with-apple-private-key/))
   - **Filen kan kun hentes én gang.** Den må kun komme ét sted hen: i Firebase-konsollen i næste trin. Aldrig i repoet, i en chat eller på GitHub.
6. **Lars slår Apple til i Firebase:** **Security → Authentication → Sign-in method → Apple**. Skriv Services ID, Team ID og Key ID, og indsæt nøglens indhold. ([Firebase](https://firebase.google.com/docs/auth/web/apple))
   - Slet derefter filen fra Mac'en, og tøm papirkurven. Går nøglen tabt, laver I en ny.
   - Det virkede, når Apple står som slået til på listen.
7. **Fortæl Apple, hvem der sender mails:** **Services → Sign in with Apple for Email Communication → Configure → +**, og tilføj adressen `noreply` hos `<projekt-id>.firebaseapp.com`, skrevet som en almindelig mailadresse. ([Apple](https://developer.apple.com/help/account/capabilities/configure-private-email-relay-service/))
   - Uden det når "Glemt adgangskode?" og andre mails fra Firebase ikke frem til den, der har valgt **Skjul min e-mail**.
   - Det virkede, når adressen har bestået SPF-kontrollen på listen. Skifter I afsender i Firebase, skal den nye også ind her.
8. **Vis knappen:** Tilføj `'apple'` for miljøet i `signInProvidersOf` i `src/data/firebaseConfig.ts` gennem en pull request. Gør det for QA, [prøv det](#5-prøv-i-qa), og gør det så for produktion.
   - Det virkede, når knappen er der, og en testkonto kan logge ind.

### Det udløber

| Hvad | Hvornår | Så sker der |
|---|---|---|
| Medlemskabet | Hvert år. Det kan [fornyes fra 30 dage før](https://developer.apple.com/help/account/membership/renewal/) | I mister adgangen til siderne ovenfor. Om login holder op med at virke, er **ikke bekræftet**, så regn med det |
| Apples vilkår | Når Apple ændrer dem | Ejeren får besked og skal sige ja for at beholde [adgangen til siderne](https://developer.apple.com/help/account/access/roles/) |
| Nøglen | Apple skriver ingen udløbsdato (**ikke bekræftet**) | Er den sluppet ud, så lav først en ny, sæt den i Firebase, og [tilbagekald derefter den gamle](https://developer.apple.com/help/account/capabilities/create-a-sign-in-with-apple-private-key/). Der kan højst være to pr. App ID |

Skriv datoen for medlemskabet i kalenderen. Vil I holde op med Apple, så husk, at de, der kun har Apple, ikke kan komme ind bagefter. De skal have en anden vej ind, før det slås fra.
