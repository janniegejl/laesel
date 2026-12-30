---
name: nyt-arbejde
description: From a wish to a change she can see and try on her Mac. Use when Jannie wants something new or different in the app, large or small - "kan vi få", "jeg vil gerne have", "jeg har en idé", "lav", "tilføj", "ret", "flyt", "gør den større", "fjern", "vi går i gang med". Not for questions, and not when something is broken.
---

# A new wish

She sees it first. Everything else comes after, and she should not wait for it.

## A small thing: a text, a colour, a size, a distance

1. Find the place with `npm run map -- Name` or a search for the words on the screen. Read only that file.
2. Change it. The page updates itself. Start the app if it is not running.
3. Look once, tell her in one sentence, and save it (see "Save it").

No sketches, tests, agents or checks by hand.

## Something larger

1. **Find the pieces:** `npm run map`, and then only the files that matter. Is it planned in `docs/flytteplan.md`? Use the names and components from there.
2. **Tell her before the first edit** if it needs AI, a new service, a new package or a protected file. A new field that is saved always touches `firestore.rules`: Lars must say yes before QA, and she will be asked whether you may edit the file, so tell her to press allow. Ask one question if the answer changes the result.
3. **Show it before the rest is built.** Tell her where to look.
   - One obvious way: put it on the page, without tests. A new field goes in the form first, and you go on with saving it while she looks. Say so, or she thinks that it is broken: "Du kan se feltet nu, men det, du skriver, bliver ikke gemt endnu. Det laver jeg imens." Tell her when it does.
   - More good ways: the skill `designer`, two or three sketches side by side. Wait for her choice.
   - A new page or a new kind of thing to save: the skill `arkitekt` first.
4. **Build the chosen one.** Now come the tests: for logic, data and forms, written first and seen to fail. Remove what was not chosen.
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
