---
name: overblik
description: Shows where something is in the code and how things hang together, with a short Danish answer. Use for "hvor ligger", "hvor ligger hylden henne i koden", "hvad bruger", "hvordan hænger det sammen", "hvad sker der, når jeg trykker", "giv mig et overblik", "hvad er der i projektet", "hvor langt er vi".
---

# Overview

1. `npm run map`. For one piece: `npm run map -- SpineShelf`, by name or path.
2. Does she use a Danish word? `docs/designregler.md` has a table from the names in the design to those in the code, and `src/texts/` shows which file has the words on the screen.
3. Read only the files that decide the answer. Do not answer from the map alone when she asks what happens.
4. **Answer in Danish:** one sentence in everyday language, then the places as links, at most five. A small drawing if more than three things hang together:

> Hylden med bogrygge er `SpineShelf`, og hver ryg er en `BookSpine`.
>
> ```
> Min bogreol → SpineShelf → BookSpine
>      ↑
>   bøgerne fra databasen (library)
> ```

5. Offer the next step if it is natural: "Vil du ændre noget ved den?"

**"Hvor langt er vi?"** is about the work, not the code: what is in progress on the branch, what is in QA, what waits for a release (`gh release list`), and what comes next (`gh issue list --search "-no:label"`).
