---
name: laeg-i-qa
description: Takes finished work from the branch through checks and pull request to main and QA, the shared app for trying things. Use when Jannie is happy with something and wants it in - "den er god", "gem det færdigt", "læg det i QA", "læg det på main", "læg det ud" about work that is not in QA yet, "er det klar?".
---

# Put it in QA

Only when she has said yes. If she only asks whether it is ready, do steps 1 and 2, and then ask.

## 1. Tidy up

- Read the whole change. Remove proposals that were not chosen and everything that was only for trying.
- Remove every sketch, `src/sketches/<subject>/`, or the check says no. If she is not done with a sketch about something else, keep it on a branch of its own first: `git switch -c work/sketches-<subject>`, then `git switch -`.
- Is something half done? Hide it with a switch in `src/data/environment.ts`.
- Take in what is new, and solve conflicts so that both changes survive:

```sh
git fetch origin
git merge origin/main
```

## 2. Check

1. Commit everything, then `npm run check`, in the background. It must be green on exactly what is committed. See the change in both widths meanwhile.
2. At most one review, once. Which one, if any: see "Agents" in CLAUDE.md. The agent reads the change as text, so write it to a file and give it the path. This command is not shortened:

```sh
git diff-tree -p --merge-base origin/main HEAD > .cache/review.diff
```

3. Try each finding yourself, and fix what is real. If the code changed, run the check again, but not the review.

## 3. Pull request

Write the text in `.cache/pull-request.md`, from the template if `.github/` has one. In plain Danish: what is new and why, how it was tried, the result of the security review, and why, if a test was removed.

```sh
git push -u origin HEAD
gh pr create --base main --title "<Danish title>" --body-file .cache/pull-request.md
```

The title becomes a line in the release notes, so write what a user notices: "Du kan skrive, hvem du har lånt en bog af".

## 4. Follow the checks on GitHub

```sh
gh run list --workflow=checks.yml --commit "$(git rev-parse HEAD)" --json databaseId,status,conclusion,url
gh run view <databaseId> --json status,conclusion,jobs
```

- Ask about once a minute in the background, and let her go on. `gh run watch` does not work with your key.
- It is done when `status` is `completed` and `conclusion` is `success`.
- Red: read the log in full, fix the code, commit and push. If the Mac could have found it, add that check in the same change.

```sh
gh run view <databaseId> --log-failed
```

## 5. On main

```sh
gh pr view --json reviewDecision,mergeStateStatus,url
gh pr merge --merge --match-head-commit "$(git rev-parse HEAD)"
```

- `REVIEW_REQUIRED`: a protected file has changed. Stop, and give her a message to send to Lars with the link and what he should look at. Go on when he has approved on GitHub.
- `BLOCKED`, or a red check, only because an approval is missing: the same. It is not an error in the code.
- `BEHIND`: someone else came first. Go back to the merge in step 1.
- The app asks her before the merge. Write first, in the same message: "Kontrollerne er grønne, så nu lægger jeg det på main. Appen spørger, om jeg må. Sig ja, hvis du er klar."
- Always `--merge`, so each idea can still be undone alone. Never `--admin`.
- It worked when `gh pr view --json state,mergeCommit` says `MERGED`.

## 6. See it in QA

```sh
gh run list --workflow=qa.yml --commit <mergeCommit> --json databaseId,status,conclusion,url
gh run view <databaseId> --json status,conclusion,jobs
```

- When it is finished, read `/version.json` at the address of `qa` in `addressOf` in `src/data/firebaseConfig.ts`. It must show the version of this run and the environment `qa`. Only then say that it is in QA.
- Is the deploy skipped because Firebase is not set up? Say: "Ændringen er nu på main, men QA findes ikke endnu. Lars skal sætte den op først."

End with the closing message: the address, what she should try there, and that she writes `/udgiv` when real users should have it. The next work begins from the newest `main`.
