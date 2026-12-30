---
name: noget-er-galt
description: Finds out what is wrong, brings back what was, and helps with rollback. Use when something is broken, lost or regretted - "det virker ikke", "der er noget galt", "der sker ikke noget", "siden er hvid", "den er rød", "jeg har fortrudt", "det var bedre før", "kan vi gå tilbage", "rul tilbage", "mine bøger er væk", "jeg kom til at", a picture of an error, or a password or key that got out.
---

# Something is wrong

Stay calm, and look before you ask or change anything. Say first: "Det kigger jeg på." Her own page about this is `docs/guide/5-naar-noget-gaar-galt.md`, with when to call Lars.

## 1. Look for yourself

1. What did we last do? `git status --short` and `git log --oneline -5`.
2. Is the app running? If not, that may be the whole answer: a page that cannot be reached. Start it. Open the page she most likely means, do what she was doing, and read the console.
3. Does the app not start? Read what `npm run dev` says, and then `.emulator-data/work/emulators.log`.

If you cannot see an error, ask one question: "Hvor så du det: i appen her på din Mac, i QA eller i den udgivne app? Send gerne et billede." The old app, the artifact, is not in this project.

## 2. Choose the way

**She has regretted something.** In a sketch: bring the version before back at once, as in `designer`. Otherwise find out which idea, if there are several. Undo only that one:

- Not committed: put only the files of that idea aside, so it can come back: `git stash push --include-untracked -m "<what it was>" -- <files>`. If a file also holds something she wants to keep, take the idea out by hand.
- Committed on the branch: `git revert <commit>`.
- Already on `main`: a new branch from the newest `main`, `git revert` there (a merge needs `-m 1`), and then `laeg-i-qa`.

It worked when she sees the app as it was. Tell her that the other version is kept.

**An error in the app.** Find the cause before you fix it: the smallest way to make it happen, and the place in the code. In logic or data, write a test that shows it first. If we stand on `main`, make a branch as in `nyt-arbejde` under "Save it".

**The app does not start.**

- `node_modules` is missing or old: `npm ci`.
- Tools are missing: `npm run setup -- --yes`. It downloads, so say how much and ask first.
- The port is taken by another program: the message names it. Ask her to close it.
- Never delete `.emulator-data/`. Her practice books are in it. `.cache/` may be deleted.

**A check is red.** It is your work, not hers. Read the finding and fix the code.

**Books are missing.** On her Mac: load the page again first, for a large shelf may fail to come now and then. Otherwise: which app, and which sign-in? Another way of signing in can be another, empty user. Locally there are only practice books. Change nothing in the data. In QA or production: Lars is needed for a backup, and she should not put anything in before that.

**A password or key got out.** Follow security.md. It is changed first, before anything else.

**Production is broken for real users.** See 3.

## 3. Roll back production

First choose with her. Rollback is for something that stops users now. A small error is quicker to fix through QA. Rollback changes only the app, not the data and not the access rules.

1. Find the last version that worked: `gh release list --exclude-drafts --json tagName,publishedAt,isLatest`, and `gh release view <version>` to see what was in it.
2. Find the link: `gh repo view --json url`, and then `/actions/workflows/rollback.yml` after it.
3. Tell her exactly what to do. She starts it, for your key cannot: "Åbn linket, tryk **Run workflow**, vælg production, skriv v2026.3, og tryk på den grønne knap. Godkend den bagefter med **Review deployments** og **Approve and deploy**."
4. Read `/version.json` at the address of `production` in `addressOf` in `src/data/firebaseConfig.ts`. Only when it shows that version is it rolled back.
5. The error is still on `main`. Fix it before the next release.

Are the access rules wrong, or can someone see another person's data? A rollback does not help. Tell her to call Lars at once, and get the fix ready.

## 4. End

Say what was wrong, what you did, how you know that it works now, and what comes next. Two failed attempts: see verification.md.
