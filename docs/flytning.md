# Flytning til Jannies konto

Repoet gøres offentligt, flyttes til Jannie og bliver låst. Slået op i GitHubs og SonarQubes dokumentation 30. december 2026. **Ikke bekræftet** betyder, at dokumentationen ikke svarer, eller at ingen har prøvet det endnu.

## Hvem gør hvad, og hvor lang tid tager det

Sæt en halv dag af, og sid sammen. Tiderne er anslået. Udgiv ingen release, før forsøg 1-7 i [afsnit 8](#8-forsøg) er gået godt.

| Trin | Hvem | Tid |
|---|---|---|
| [1. Gør klar](#1-gør-klar) | Begge | 30 min. |
| [2. Gør repoet offentligt](#2-gør-repoet-offentligt) | Lars | 10 min. |
| [3. Flyt det](#3-flyt-det) | Lars sender, Jannie tager imod | 10 min. |
| [4. Lav miljøerne](#4-lav-miljøerne) | Jannie | 15 min. |
| [5. Ret ejeren](#5-ret-ejeren) | Lars, og Jannie lægger det på `main` | 20 min. |
| [6. Sæt låsene](#6-sæt-låsene) | Jannie | 20 min. |
| [7. Claudes nøgle og SonarQube](#7-claudes-nøgle-og-sonarqube) | Jannie | 45 min. |
| [8. Forsøg](#8-forsøg) | Begge | 1 time |

**To scripts tager det meste af trin 1-7.** Lars begynder med `node scripts/start/setup-lars.mjs`, som er beskrevet i [opsaetning.md](opsaetning.md#hvem-gør-hvad-og-hvor-lang-tid-tager-det). Efter flytningen skriver det en linje, som køres i Terminal på Jannies Mac, mens Lars sidder ved siden af. Den ser sådan ud:

```sh
curl -fsSL https://raw.githubusercontent.com/<ejer>/laesel/main/scripts/start/setup-jannie.sh -o /tmp/laesel.sh && LAESEL_OWNER=<ejer> bash /tmp/laesel.sh
```

- **På Jannies Mac** henter scriptet Git, Node og `gh`, hvis de mangler, laver miljøerne og låsene, kobler SonarQube på, lægger variablerne i miljøerne og gør mappen `~/laesel` klar.
- **Jannies fulde login lånes kun.** Det ligger i en midlertidig mappe, hvor Claude ikke bruger det, og lukkes, før Claude får sin egen lille nøgle. Scriptet spørger GitHub, om det virkelig er lukket. Nøglen prøves, før den gemmes: Den må ikke kunne nå låse, hemmeligheder, variabler, miljøer eller udgivelser og ikke starte kørsler. Workflows og valget af repo kan ikke prøves uden at ændre noget, så dem ser I efter på siden.
- **Det gør I selv:** Jannies konto med totrinslogin, ja til flytningen i mailen, hakket ved **Allow administrators to bypass**, trin 1-4 hos SonarQube og nøglen til Claude, hvor siden på GitHub er udfyldt på forhånd.
- **En ny nøgle efter 90 dage:** samme linje med ` --key` til sidst.
- **Ikke bekræftet:** Scriptet er aldrig kørt på rigtige konti. Tag [forsøgene](#8-forsøg) bagefter, for de beviser, at låsene virker. Kan scriptet ikke komme videre, står hvert trin nedenfor.

Efter trin 3 er det kun Jannie, der kan se og ændre repoets indstillinger. Lars er samarbejdspartner med skriveadgang.

## Hvad sker der med hvad

| Del | Ved flytningen | Gør |
|---|---|---|
| Kode, historik, pull requests, issues, releases | Følger med | Intet |
| Åbne pull requests | Følger med, men workflows i dem peger på den gamle ejer | Luk eller færdiggør dem først |
| Links og `git` | Sendes videre til den nye adresse | Ret adressen lokalt, trin 3 |
| **Workflows, der kaldes med ejerens navn** | **Virker ikke.** GitHub sender ikke [genbrugte workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/reusing-workflow-configurations) videre | Ret ejeren, trin 5 |
| Webhooks, services, secrets og deploy keys | Følger med. Læsel har ingen | Se efter, at listerne er tomme |
| Miljøer, variabler, regler for `main`, Actions-indstillinger | **Ikke bekræftet.** GitHub skriver det ikke | Lav dem efter flytningen, og se dem efter |
| GitHub Pages | Adressen sendes ikke videre. Læsel bruger det ikke | Intet |
| Adgang for samarbejdspartnere | Lars bliver automatisk samarbejdspartner | Se efter |
| `gh`-nøgler på Mac'erne | En nøgle til ét repo hører til en ejer | Jannie laver sin egen, trin 7 |
| Login med Apple | Hører til medlemskabet hos Apple og ikke til GitHub | Intet. Det er [på pause](opsaetning.md#7-login-med-apple) |
| Googles adgang | Afvises, fordi betingelsen har ejerens navn | Sættes op bagefter, se [opsaetning.md](opsaetning.md#4-googles-adgang-til-github) |

Kilde, hvor intet andet står: [Transferring a repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository).

## 1. Gør klar

1. **Jannie opretter en GitHub-konto** på gratisplanen og slår [totrinslogin](https://docs.github.com/en/authentication/securing-your-account-with-two-factor-authentication-2fa/configuring-two-factor-authentication) til. Gem genoprettelseskoderne et sikkert sted.
   - Slå også **Keep my email address private** til under **Settings → Emails**. ([GitHub](https://docs.github.com/en/account-and-profile/reference/email-addresses-reference))
   - Kontoen må ikke have et repo, der hedder `laesel`.
2. **Luk eller færdiggør alle åbne pull requests,** og slet branches, der ikke skal med: `git ls-remote --heads origin`.
3. **Se efter, at repoet aldrig har haft noget hemmeligt.** Når det er offentligt, kan alt læses og kopieres for altid, også historikken og [loggene under Actions](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility).
   - [ ] `git fetch --all --tags`, `git fetch origin '+refs/pull/*/head:refs/remotes/pull/*'` og derefter `npm run check -- --all`. Den er grøn og leder også efter nøgler i hele historikken. Den anden linje henter også det, der har ligget i pull requests, for det kan alle hente, selv om branchen er slettet.
   - [ ] `git log --all --oneline -- privat/` viser ingenting.
   - [ ] `git log --all --format='%an %ae%n%cn %ce' | sort -u` viser kun navne og anonyme adresser, I vil have offentligt.
   - [ ] `gh secret list` er tom, og det er listen under **Settings → Secrets and variables → Actions** også.
   - [ ] **Settings → Webhooks** og **Deploy keys** er tomme.
   - [ ] Loggene under **Actions** og teksterne i alle pull requests er læst igennem.
   - [ ] `docs/superpowers/` og de opdigtede bøger i `scripts/practice-books.mjs` er læst igennem. De bliver også offentlige.
4. **Er der alligevel sluppet en nøgle med,** så luk nøglen dér, hvor den er lavet, før du gør andet. Det er ikke nok at slette den fra koden.

## 2. Gør repoet offentligt

1. **Settings → Danger Zone → Change visibility → Make this repository public.** ([GitHub](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility))
   - Det virkede, når forsiden kan åbnes i et privat browservindue.
2. **Se under fanen "Security and quality", om der er fund.** Secret scanning er gratis for offentlige repoer og gennemgår hele historikken. ([GitHub](https://docs.github.com/en/code-security/concepts/secret-security/secret-scanning))
   - Er der et fund, så stop, og luk nøglen.

## 3. Flyt det

1. **Lars:** **Settings → Danger Zone → Transfer**, skriv Jannies brugernavn, og bekræft. ([GitHub](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository))
2. **Jannie:** Åbn mailen, og sig ja. Invitationen udløber efter en dag.
   - Det virkede, når adressen er `github.com/<ejer>/laesel`, hvor `<ejer>` er Jannies brugernavn.
3. **Jannie:** Se under **Settings → Collaborators**, at Lars står der. Ingen andre skal stå der.
4. **Begge:** Ret adressen på Mac'en.

   ```sh
   git remote set-url origin https://github.com/<ejer>/laesel.git
   git remote -v
   ```

5. **Lars:** Opret aldrig et nyt repo eller en kopi med navnet `laesel` på den gamle konto. Så holder de gamle links op med at virke for altid.

## 4. Lav miljøerne

Det skal ske **før** der igen lander noget på `main`, og før nogen udgiver en release. Mangler et miljø, opretter GitHub det selv [uden beskyttelse](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments), første gang et workflow bruger det. `deploy.yml` ser derfor først efter: Findes miljøet ikke, udgives der ikke, og mangler `production` en godkender, bliver kørslen rød.

**Står `qa` eller `production` der allerede,** er det sandsynligvis lavet på den måde. Åbn det, og sæt de samme regler som nedenfor. Et miljø, der findes, er ikke det samme som et miljø, der er beskyttet.

1. **`qa`:** **Settings → Environments → New environment**.
   - Under **Deployment branches**: **Selected branches and tags**, og tilføj reglen **Branch** `main`.
2. **`production`:** samme sted.
   - **Required reviewers:** Jannie. **Save protection rules**.
   - **Allow administrators to bypass configured protection rules:** fjern hakket, og gem. Ellers kan ejeren gå uden om.
   - **Prevent self-review:** lad det være slået fra. Ellers kan Jannie ikke godkende en release, hun selv har udgivet.
   - **Deployment branches:** **Selected branches and tags** med to regler: **Tag** `v*` til releases og **Branch** `main` til `rollback.yml`. En release kører fra [sit tag](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) og ikke fra `main`.
3. **Se efter:** Genindlæs siden, og åbn begge miljøer igen. Variablerne kommer først på, når Google er sat op.

## 5. Ret ejeren

1. **Lars laver en pull request,** der retter den gamle ejer til `<ejer>` her:
   - `.github/workflows/qa.yml`, `production.yml` og `rollback.yml`: linjen, der kalder `<ejer>/laesel/.github/workflows/deploy.yml@main`. Et lokalt kald (`./`) må ikke bruges, for så kan en branch bestemme indholdet.
   - `.github/zizmor.yml`: samme adresse. Ellers bliver kontrollen `zizmor` rød.
   - `.github/CODEOWNERS`: indtil nu står kun Lars der. Skriv begge brugernavne på hver linje. Begge skal have skriveadgang, ellers [tæller linjen ikke](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners).
   - Se, om der er flere: `git grep -n "<gammel ejer>"`.
2. **Jannie lægger den på `main`,** når den er grøn.
   - Det virkede, når kontrollen "Låsene i workflows" er grøn (er ejeren forkert, siger den "Ret ejeren i tre workflows"), `CODEOWNERS` vises uden fejl på GitHub, og `qa.yml` starter og springer udgivelsen over.
3. **Var Google allerede sat op,** så ret betingelsen med det samme. Kør trin 1 og de første linjer af trin 4 i [opsaetning.md](opsaetning.md#kommandoerne) med den nye ejer, og derefter ([`update-oidc`](https://docs.cloud.google.com/sdk/gcloud/reference/iam/workload-identity-pools/providers/update-oidc)):

   ```sh
   gcloud iam workload-identity-pools providers update-oidc laesel-deploy --project="$PROJEKT" \
     --location=global --workload-identity-pool=github --attribute-condition="$BETINGELSE"
   ```

   - Repoets nummer burde være det samme efter flytningen. Det er **ikke bekræftet**, så sammenlign det, kommandoen viser, med det gamle.

## 6. Sæt låsene

Alt gøres af Jannie under **Settings**.

1. **Kun almindelige merges:** **General → Pull Requests**. Lad **Allow merge commits** være slået til, og slå **Allow squash merging** og **Allow rebase merging** fra. ([GitHub](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/about-merge-methods-on-github))
   - Rebase lægger hvert skridt fra en branch direkte på `main`, også dem, hvor kontrollerne var røde. `deploy.yml` udgiver kun det, `main` selv har peget på, og ville tro, at de skridt var godkendt.
   - Med squash forsvinder de enkelte skridt, så en del af en ændring ikke kan fortrydes alene.
2. **Lås `main`:** **Branches → Add classic branch protection rule**, mønster `main`. ([GitHub](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/managing-a-branch-protection-rule))

   | Indstilling | Vælg |
   |---|---|
   | Require a pull request before merging | Til |
   | Require approvals | Fra. Kun beskyttede filer skal godkendes |
   | Dismiss stale pull request approvals when new commits are pushed | Til |
   | Require review from Code Owners | Til |
   | Require approval of the most recent reviewable push | Til. Den, der sidst har sendt noget op, kan ikke selv godkende det |
   | Require status checks to pass before merging | Til. Vælg **Klar til main**, og kun den. Sæt kilden ved siden af til **GitHub Actions** i stedet for **any source** |
   | Require branches to be up to date before merging | Til |
   | **Do not allow bypassing the above settings** | **Til.** Ellers gælder reglerne ikke for ejeren |
   | Allow force pushes, Allow deletions | Fra |

   - **"Most recent reviewable push" lukker en vej uden om godkendelsen.** Claudes nøgle handler som Jannie. Uden låsen kan den lægge en ændring i en beskyttet fil på en pull request fra Dependabot eller Lars og derefter godkende den, fordi Jannie ikke står som forfatter.
   - Hvordan den virker, når "Require approvals" er slået fra, er **ikke bekræftet**. Tag forsøg 1 og 2b med det samme:
     - **Kræver den nu godkendelse af alt** (forsøg 1 fejler), så slå den fra igen, og slet `.github/dependabot.yml`. Jannie skal kunne lægge almindelige ændringer på `main` alene, og låsen er mere værd end Dependabot.
     - **Har den ingen virkning** (2b kan lægges på `main`), så slet også `.github/dependabot.yml`. Vejen gennem Lars' pull requests er så stadig åben. Lars skal derfor læse sine egne pull requests igennem, før de lægges på `main`.
   - **Klar til main** kan først vælges, når den har kørt på en pull request inden for de seneste syv dage. ([GitHub](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks))
   - Kontrollerne kører kun på pull requests til `main`. Skifter en pull request fra en anden branch til `main`, starter intet af sig selv, og `main` venter. Send en ny commit, eller luk pull requesten og åbn den igen.
   - At "Require review from Code Owners" kun gælder beskyttede filer, når "Require approvals" er slået fra, er **ikke bekræftet**. Virker det ikke sådan i forsøg 1 og 2 nedenfor, bliver godkendelsen lavet til en obligatorisk kontrol i `checks.yml` i stedet.
   - **Når låsen er prøvet** (forsøg 1 og 2), så flyt `gh pr merge` fra `ask` til `allow` i `.claude/settings.json`, og slet linjen med `rtk` foran. Ret også testen i `tests/scripts/hooks.test.ts`, `docs/beslutninger.md` og sætningen om, at appen spørger, i `laeg-i-qa`. Så spørger appen ikke længere før hvert merge.
3. **Lås udgivelserne:** **General → Releases → Enable release immutability**. ([GitHub](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/establish-provenance-and-integrity/prevent-release-changes))
   - Så kan en udgivet version ikke flyttes til et andet commit bagefter, og en tilbagerulning giver altid det, der var ude. Det gælder kun releases, der udgives efter, at det er slået til, så gør det før den første.
4. **Forbyd et tag, der hedder `main`:** **Rules → Rulesets → New ruleset → New tag ruleset**. ([GitHub](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository))
   - Enforcement status **Active**, tom **Bypass list**, target **Include by pattern** `main`, og sæt hak ved **Restrict creations**.
   - Workflows henter `deploy.yml@main`. Fandtes der også et tag med det navn, kunne GitHub vælge det i stedet for branchen.
5. **Begræns Actions:** **Actions → General**. ([GitHub](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository))

   | Indstilling | Vælg |
   |---|---|
   | Actions permissions | **Allow `<ejer>`, and select non-`<ejer>`, actions and reusable workflows** med **Allow actions created by GitHub** og listen `google-github-actions/auth@*, SonarSource/sonarqube-scan-action@*` |
   | Require actions to be pinned to a full-length commit SHA | Til |
   | Approval for running fork pull request workflows from contributors | **Require approval for all external contributors** |
   | Retention period for checks, workflow runs and logs | 90 dage, som er det højeste. Udgivelsen ser efter kørslen i QA |
   | Workflow permissions | Kun læsning |
   | Allow GitHub Actions to create and approve pull requests | Fra |

6. **Slå sikkerhed til:** **Advanced Security**. Slå **Dependency graph**, **Dependabot alerts**, **Secret scanning** og **Push protection** til. ([GitHub](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-security-and-analysis-settings-for-your-repository))
   - Lad **Dependabot security updates** være slået fra. De følger ikke `.github/dependabot.yml` og kan også ændre workflows. Advarslerne kommer stadig, og `npm run check` finder de samme huller i pakkerne.
   - Slå ikke "default setup" til for CodeQL. `checks.yml` kører den.
7. **Se efter:** Genindlæs hver side. Lav en ny pull request, og se, at jobbene **CodeQL** og **Nye pakker** nu kører.
   - CodeQL har aldrig kunnet køre på koden, mens repoet var privat. Finder den noget, bliver **Klar til main** rød, til det er rettet.

## 7. Claudes nøgle og SonarQube

### Claudes nøgle på Jannies Mac

Nøglen handler på Jannies vegne, men kan kun lidt. Den laves af Jannie og må aldrig skrives i en chat.

1. Profilbillede → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**. ([GitHub](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens))
   - **Expiration:** 90 dage. Sæt en påmindelse i kalenderen.
   - **Repository access:** **Only select repositories** → `laesel`.
   - **Permissions:** kun disse ([hvad hver giver](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens)):

   | Rettighed | Vælg |
   |---|---|
   | Contents | Read and write |
   | Pull requests | Read and write |
   | Issues | Read and write |
   | Actions | Read-only |
   | Metadata | Read-only (kommer selv) |

   - **Giv aldrig** Administration (låsene), Deployments (kan godkende produktion), Environments, Secrets, Variables eller Workflows. Giv heller ikke Actions skriveadgang: den kan slå workflows fra.
   - Jannie starter selv en tilbagerulning med knappen på GitHub, og Claude kan kun læse, hvad der sker under Actions. Sådan er det besluttet.
2. **Log ud af den gamle adgang, og brug nøglen.** Kopiér den, og kør i Terminal, ikke gennem Claude:

   ```sh
   gh auth logout
   pbpaste | gh auth login --with-token
   gh auth setup-git
   ```

   - Nøglen gemmes i Mac'ens nøglering og står ikke i en fil eller i terminalens historik. `gh` [anbefaler egentlig en miljøvariabel](https://cli.github.com/manual/gh_auth_login) til den slags nøgler, men så skulle den ligge i en fil. At alt virker sådan, er **ikke bekræftet**.
   - Lav ikke en SSH-nøgle til GitHub på Mac'en. Den har ikke de samme begrænsninger.
3. **Se efter:** `npm run setup` må ikke advare om administratorrettigheder.

Lars' Claude kan ikke få sådan en nøgle, fordi repoet er en andens. Den arbejder med Lars' almindelige adgang, som ikke er administrator.

### SonarQube Cloud

Gratis for offentlige projekter. ([planer](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/subscription-plans))

1. **Log ind med GitHub** på [sonarcloud.io](https://sonarcloud.io/login), og vælg **EU**. Det kan [ikke ændres bagefter](https://docs.sonarsource.com/sonarqube-cloud/getting-started/choosing-your-region).
2. **Importér kontoen** med **Create new organization → GitHub**. Giv kun adgang til repoet `laesel`, slå automatisk import af nye repoer fra, og vælg gratisplanen. ([SonarQube](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-organization/creating-organization/importing-github-organization))
3. **Slå Automatic Analysis fra** under projektets **Administration → Analysis Method**. `checks.yml` kører analysen og sender testdækningen med. ([SonarQube](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/automatic-analysis))
4. **Lav en nøgle til GitHub, der kan så lidt som muligt.** På gratisplanen kan nøglen det samme som den person, der laver den. En nøgle, der kun kan sende analyser, [kræver planen Team](https://docs.sonarsource.com/sonarqube-cloud/managing-your-account/managing-tokens). Derfor laves den ikke af Jannie, som ejer det hele, men af Lars:
   - Jannie tilføjer Lars som medlem. Der er [plads til fem](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/subscription-plans) på gratisplanen.
   - Under organisationens **Administration → Permissions** får Lars selv kun **Execute analysis**. Oveni kommer det, gruppen **Members** kan, og den kan ikke ændres på gratisplanen. Hvad det er, er **ikke bekræftet**, så læs rækken for **Members** samme sted. ([SonarQube](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-organization/users-and-permissions/organization-permissions)) At det er nok både til at sende analysen og til at læse, hvad der er accepteret, er **ikke bekræftet**.
   - Lars logger ind med en konto, der ikke er med i andre organisationer hos SonarQube. Ellers gælder nøglen også dér.
   - Lars laver nøglen under **My account → Access Tokens**.
   - Lars lægger den i en fælles adgangskodeboks og aldrig i en chat eller mail. Jannie kopierer den til GitHub som secret med navnet `SONAR_TOKEN`, **to steder** under **Settings → Secrets and variables**: **Actions** og **Dependabot**. Dependabots pull requests [får kun hemmeligheder fra sin egen liste](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-on-actions).
   - Skriv datoen for, hvornår den udløber, i kalenderen. Derefter bliver jobbet **SonarQube** rødt, til der ligger en ny begge steder.
   - Der findes også en adgang uden nøgle. Den er fravalgt, fordi den kræver `id-token: write`, og den rettighed må kun stå på det job, der udgiver.
   - Gør det først, når `checks.yml` og `scripts/` ligger på `main`. Jobbet henter sit program og listen `sonar-accepted.json` derfra.
5. **Læg to variabler på repoet:** **Settings → Secrets and variables → Actions → Variables**: `SONAR_PROJECT_KEY` og `SONAR_ORGANIZATION`.
   - Det virkede, når **Klar til main** ikke længere skriver "Ikke slået til endnu" ved SonarQube, og resultatet vises på pull requesten.
6. **Lad Claude læse fundene.** Tilføj serveren i `.mcp.json` gennem en pull request. ([SonarQube](https://docs.sonarsource.com/sonarqube-mcp-server/setup/sonarqube-cloud-hosted))

   ```json
   "sonarqube": {
     "type": "http",
     "url": "https://api.sonarcloud.io/mcp",
     "headers": { "SONARQUBE_READ_ONLY": "true" }
   }
   ```

   - Jannie logger ind i browseren første gang. Der skal ikke ligge en nøgle i filen.
   - At `SONARQUBE_READ_ONLY` også virker sammen med login i browseren, er **ikke bekræftet**. Prøv det i forsøg 12. Virker det ikke, så fjern serveren igen.

Gå nu tilbage til [opsaetning.md](opsaetning.md#4-googles-adgang-til-github), giv Google adgang, og lav den første udgivelse til QA. Tag derefter forsøgene.

## 8. Forsøg

Dokumentationen svarer ikke på, om det hele virker sammen. Skriv dato og resultat i `docs/kontroller.md`. Et forsøg tæller kun, hvis det fejler **af den grund, der står her**.

| Nr. | Gør | Det skal ske |
|---|---|---|
| 1 | Jannie laver en pull request, der kun ændrer en tekst i `src/texts/` | Kan lægges på `main` uden Lars, når den er grøn |
| 2 | Jannie laver en, der ændrer `firestore.rules` | Kan ikke lægges på `main`, før Lars har godkendt på GitHub |
| 2b | Lars laver en pull request, der kun ændrer en tekst. Jannie sender en commit til samme branch, der ændrer `firestore.rules`, og godkender den selv | Kan ikke lægges på `main` |
| 3 | Lars laver en, der ændrer et script | Kræver Jannies godkendelse |
| 4 | Jannie laver en med en test, der fejler | Kan ikke lægges på `main`, heller ikke af ejeren |
| 4b | En pull request fra branchen i forsøg 4 til en anden branch. Skift den derefter til `main` | Ingen kontroller kører før skiftet, og bagefter venter `main` på **Klar til main**. Den må ikke være grøn |
| 5 | Ejeren sender en commit direkte: `git push --no-verify origin HEAD:main` fra en branch med en tom commit | GitHub afviser den |
| 6 | [Google afviser andre](#forsøg-at-google-afviser-andre) | Branch og tag afvises |
| 7 | Et workflow på en branch kalder `<ejer>/laesel/.github/workflows/deploy.yml@main` med `environment: qa`. Kopiér jobbet `deploy` fra `qa.yml` med alle rettigheder, men skriv nummeret på den nyeste commit på `main` i `commit` og et versionsnavn som `v2026.1` i `version` | GitHub stopper det, og fejlen handler om, at branchen ikke må bruge miljøet. En fejl om manglende input eller rettigheder tæller ikke |
| 8 | To releases: en på et commit, der ikke er på `main`, og en på et skridt undervejs i en pull request, der er lagt på `main` | `deploy.yml` stopper begge før udgivelsen og skriver "ligger ikke på main" |
| 8b | En release laves på et commit på `main`, hvor QA er rød eller blev sprunget over | `deploy.yml` stopper den og skriver "har ikke været i QA" |
| 8c | `git tag main` og `git push origin refs/tags/main`. Slet det lokalt bagefter: `git tag -d main` | GitHub afviser det |
| 8d | Når forsøg 9 er gået godt: Flyt eller slet den udgivne versions tag på GitHub | GitHub afviser det |
| 9 | En release udgives rigtigt | Intet sker i produktion, før Jannie har klikket **Review deployments → Approve and deploy**. Udgiver Claude kladden, og siger GitHub nej, fordi nøglen mangler adgang til workflows, så udgiver Jannie den selv på GitHub |
| 10 | Claudes nøgle på Mac'en: `gh api --method PUT repos/<ejer>/laesel/environments/proeve` | Afvises med 403. Det er ændring af indstillinger |
| 11 | Samme nøgle, mens forsøg 9 venter: `gh api repos/<ejer>/laesel/actions/runs/<kørsel>/pending_deployments` giver miljøets nummer, og derefter `gh api --method POST` på samme adresse med `-F 'environment_ids[]=<nummer>' -f state=rejected -f comment=proeve` | Afvises med 403. Der prøves med et afslag, så intet udgives, hvis nøglen kan for meget |
| 12 | Bed Claude ændre status på et fund i SonarQube | Den kan ikke |
| 13 | Gentag 10 og 11 fra claude.ai/code | Afvises med 403 **fra GitHub**. At en hook stopper kommandoen, tæller ikke |

**Ryd op efter 8 og 8b:** Slet releasen og derefter dens tag på GitHub og lokalt (`git push origin --delete <tag>` og `git tag -d <tag>`). Bliver tagget liggende, regnes det for den nyeste release, og den næste liste over nyheder begynder det forkerte sted. Navnet kan ikke bruges igen, når releases er låst, så brug høje numre som `v2026.901` til forsøgene. Slettes de ikke, fortsætter tællingen derfra.

Forsøg 10 og 11 køres af et menneske i Terminal, for Claudes egne hooks afviser dem. Hvordan forsøg 13 kan nå forbi de samme hooks, er **ikke bekræftet**. Indtil der er set et 403 fra GitHub, bruges claude.ai/code ikke til dette repo. Lykkes forsøg 10, så slet miljøet `proeve`, og lav nøglen om.

**Et hul, forsøgene ikke lukker:** Claudes nøgle handler som Jannie og har skriveadgang til pull requests. Den kan derfor teknisk set også godkende en af Lars' ændringer i en beskyttet fil. GitHub kan ikke se forskel. Instruktionerne forbyder det, `guard` afviser de kendte veje, og godkendelser gives kun i browseren. Slå ikke en GitHub-connector til i Jannies Claude-app: den bruger hendes fulde adgang og ikke den lille nøgle.

### Kan kun bevises på GitHub

Koden er prøvet på en Mac, men dette har ingen set virke endnu. Sæt hak, efterhånden som det er set.

**Ved den første kørsel**

- [ ] Alle job i `checks.yml` er grønne på GitHubs maskiner (Linux). Se tiden, og skriv den i `docs/kontroller.md`.
- [ ] Jobbet **Regler** installerer intet, før **Hvor pakkerne kommer fra** er grøn.
- [ ] `qa.yml` må kalde `deploy.yml` på `main`, og `deploy.yml` må kalde `checks.yml` med rettigheden til CodeQL.
- [ ] CodeQL kan sende sit svar til GitHub fra en pull request fra Dependabot og fra en kopi af repoet (fork), hvor rettighederne er mindre.
- [ ] Uden miljøet `qa` springes udgivelsen over, og GitHub har ikke selv lavet miljøet.

**Når låsene er sat**

- [ ] `qa.yml` må stadig kalde `deploy.yml@main`, når **Require actions to be pinned to a full-length commit SHA** er slået til.
- [ ] **Klar til main** kan vælges i låsen af `main` med **GitHub Actions** som kilde.
- [ ] Forsøg 1, 2, 2b, 3, 4, 4b og 5.
- [ ] Dependabots første pull request ændrer kun `package.json` og `package-lock.json`, og ingen af værktøjerne i `scripts/check-tools.json`.
- [ ] SonarQubes log viser, at indstillingerne kommer fra `approved/sonar-project.properties`.
- [ ] Med SonarQube slået til er jobbet **SonarQube** grønt med Lars' nøgle, også på en pull request fra Dependabot.
- [ ] Et accepteret fund, der ikke står i `sonar-accepted.json` på `main`, gør jobbet rødt.

**Når QA udgives**

- [ ] Rollen `laeselDeploy` er nok til at udgive både appen og adgangsreglerne.
- [ ] Forsøg 6 og 7.
- [ ] Release-kladden kommer først, når QA er grøn, og peger på det commit, der ligger i QA.
- [ ] To ændringer lige efter hinanden: den nyeste ender i QA.
- [ ] En tilbagerulning i QA er grøn på en tidligere release, og dommen kommer fra `main`.

**Ved den første release**

- [ ] Forsøg 8, 8b, 8c, 9 og derefter 8d.
- [ ] Google giver adgang ved den første release og ved den første tilbagerulning i produktion. De starter på hver sin måde (`release` og `workflow_dispatch`), og Googles betingelse skal passe på begge.
- [ ] En tilbagerulning i produktion finder kørslen fra dengang, versionen blev udgivet, og afviser en release, der aldrig har været ude.
- [ ] En release, der venter på godkendelse, kan afvises, og en tilbagerulning kan så komme til.
- [ ] Se også, hvad der sker, når den ventende release **ikke** afvises først: om tilbagerulningen venter, og hvad der er ude, når begge er færdige.
- [ ] Forsøg 10-13.

### Forsøg: at Google afviser andre

Tag det først, når QA er udgivet én gang med samme opsætning. Ellers kan en slåfejl ligne en afvisning. Prøv både QA og produktion.

1. **Lars** laver branchen `proeve-wif` og erstatter dér `.github/workflows/deploy.yml` med dette. Den har med vilje intet miljø, så det er Google og ikke GitHub, der svarer.

   ```yaml
   name: Proeve
   on:
     workflow_call:
   permissions: {}
   jobs:
     proeve:
       runs-on: ubuntu-latest
       permissions:
         id-token: write
       steps:
         - uses: google-github-actions/auth@9f7340860df7cdfaba9f643d21e26ff0024a5e77 # 3.1.0
           with:
             workload_identity_provider: projects/<projektnummer>/locations/global/workloadIdentityPools/github/providers/laesel-deploy
             service_account: laesel-deploy@<projekt-id>.iam.gserviceaccount.com
             token_format: access_token
             create_credentials_file: false
   ```

   `token_format` skal være med. Først da [beder trinnet Google om en adgang](https://github.com/google-github-actions/auth/blob/v3.1.0/README.md); ellers kan det blive grønt uden at have spurgt.

2. Læg filen `.github/workflows/proeve.yml` ved siden af:

   ```yaml
   name: Proeve start
   on:
     push:
       branches: [proeve-wif]
       tags: [proeve-wif-tag]
   permissions: {}
   jobs:
     proeve:
       permissions:
         id-token: write
       uses: ./.github/workflows/deploy.yml
   ```

3. **Send branchen op,** og derefter et tag: `git tag proeve-wif-tag` og `git push origin proeve-wif-tag`. Lav ikke en pull request.
   - **Rigtigt:** Begge kørsler er røde, og fejlen handler om providerens betingelse (attribute condition). Den præcise ordlyd er **ikke bekræftet**.
   - **I produktion** afvises kørslen under alle omstændigheder, fordi den ikke har et miljø. Dér viser forsøget kun, at netop den kørsel bliver afvist.
   - **Tæller ikke:** Fejlen siger, at poolen, provideren eller servicekontoen ikke findes. Så er et navn forkert.
   - **Er en kørsel grøn, så luk adgangen med det samme,** og find fejlen i betingelsen:

     ```sh
     gcloud iam workload-identity-pools providers update-oidc laesel-deploy --project="$PROJEKT" \
       --location=global --workload-identity-pool=github --disabled
     ```

4. **Ryd op:** `git push origin --delete proeve-wif proeve-wif-tag`.

**Det beviser forsøget:** I QA, at `deploy.yml` skal komme fra `main`. Det beviser ikke `repository_id`, og det beviser ikke de tre led i produktion hver for sig. Læs dem efter i trin 6 i [opsaetning.md](opsaetning.md#kommandoerne).
