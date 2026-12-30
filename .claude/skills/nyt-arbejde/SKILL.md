---
name: nyt-arbejde
description: Changes what is in the app, and builds a chosen sketch in for real. Use for "ret", "flyt", "gør den større", "fjern", "tilføj et felt", "kan vi få plads til", "byg den rigtigt ind", "ja, byg den". Something new to look at begins with designer. Not for questions, and not when something is broken.
---

# Change the app

She sees it first. Everything else comes after, and she should not wait for it.

## A small thing: a text, a colour, a size, a distance

1. Find the place with `npm run map -- Name` or a search for the words on the screen. Read only that file.
2. Change it. The page updates itself. Start the app if it is not running.
3. Look once, tell her in one sentence, and save it (see "Save it").

No sketches, tests, agents or checks by hand.

## Something new to look at

A page, a section, a new look, or more than one good way: the skill `designer`. It is there within a minute, and nothing below is needed until she wants it built in. A single field or button in something that exists goes straight on the page, as below.

## Build it in

1. **Find the pieces:** `npm run map`, and then only the files that matter. Is it planned in `docs/flytteplan.md`? Use the names and components from there.
2. **Write her a message before the first edit** if it needs AI, a new service, a new package or a protected file. She works on while you build, so the end is too late. A new field that is saved always touches `firestore.rules`:

   > Det kan vi godt. Lars skal sige ja, før det kan komme i QA, for det ændrer, hvad databasen tager imod. Bliver du spurgt om `firestore.rules`, så tryk tillad.

   Ask one question if the answer changes the result.
3. **Show it before the rest is built.**
   - A chosen sketch: build it from real components so that it looks like the sketch, and put the texts in `src/texts/`. Say what had to differ.
   - One field or button: put it on the page, without tests. A new field goes in the form first. **Then stop editing for a moment, and write to her,** or she thinks that it is broken: "Du kan se feltet nu, men det, du skriver, bliver ikke gemt endnu. Det laver jeg imens." Tell her when it does.
   - A new kind of thing to save: look into it as in the skill `arkitekt` first, but ask her only if the ways differ for her.
4. **Build the rest.** Now come the tests: for logic, data and forms, written first and seen to fail. Save the sketches of this subject one last time, and then remove them. They can still be found in Git.
5. **See that it works,** as in verification, and save it.

## Save it

On `main`, or on work that is already in: make the branch first. Changes come along.

```sh
git fetch origin
git switch --no-track -c work/<english-name> origin/main
```

If the switch is refused because the same files are newer on GitHub, use `git stash`, switch, and `git stash pop`. If there is no `origin` yet, branch from `main`. Changes that belong to other work are committed there first.

```sh
git add <the files you changed>
git commit -m "feat: <what it does, in English>"
git push -u origin HEAD
```

One idea, one commit. The push keeps a copy outside her Mac and changes nothing in the shared app. It worked when `git status` shows nothing of yours left.

End with the closing message, and ask if it should go in QA or be changed first. After a small thing, one sentence is enough.
