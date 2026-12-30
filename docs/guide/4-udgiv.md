# Udgiv

Prøv ændringerne i QA. Skriv så `/udgiv` til Claude, og tryk selv på den sidste knap på GitHub.

Det kan bruges, når Lars har sat QA og produktion op. Produktion er den udgave, rigtige brugere har.

## 1. Se, hvad der venter

```text
Hvad ligger i QA, som ikke er udgivet endnu?
```

En udgivelse tager altid det hele med. Er der noget, der ikke er klar, så sig det nu.

## 2. Prøv det i QA

Øverst på siden står der "QA" og et versionsnummer. Prøv det nye, og prøv også det vigtigste gamle:

- Log ind på din telefon og på din computer.
- Tilføj en bog, ret den, og slet den igen. Prøv også "Fortryd".
- Søg, skift år, og se siden i mørkt tema.

Er noget forkert, så skriv det til Claude med et billede.

## 3. Skriv /udgiv

```text
/udgiv
```

Kun du kan starte en udgivelse, og derfor skal du skrive netop det. Claude fortæller, hvad der kommer med, og spørger en sidste gang. Efter dit ja gør Claude udgivelsen klar og giver dig et link.

## 4. Tryk på knappen

GitHub skriver på engelsk. Det er de her knapper:

1. Åbn linket, og se, at det er den version, Claude skrev.
2. Tryk **Review deployments**.
3. Sæt hak ved **production**.
4. Tryk **Approve and deploy**.

Har du fortrudt, så tryk **Reject** i stedet. Så sker der ikke noget for brugerne.

Du skal selv trykke, også hvis Claude skulle tilbyde det. Knappen er din sikkerhed for, at intet kommer ud uden dig.

## 5. Se, at den er ude

Claude læser versionen på den rigtige adresse og siger til, når den nye er der. Åbn appen, og se selv efter. Havde du den åben i forvejen, så genindlæs siden.

## Hvis noget er galt bagefter

Den forrige version kan komme tilbage. Se [Når noget går galt](5-naar-noget-gaar-galt.md#rul-den-udgivne-app-tilbage).

Knapperne er slået op i [GitHubs vejledning](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/review-deployments) 30. december 2026.
