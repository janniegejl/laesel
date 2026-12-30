# Branches and releases

A branch is a copy of the app where a **larger, collected piece of work** can be finished. It may hold several ideas, so a new idea is not a reason for a new branch. She talks about ideas and need not think about branches. Call it "arbejdet med reolen", not by its name.

| Situation | Do |
|---|---|
| New work, and we stand on `main` or on work that is already in | Fetch the newest and make a branch with an English name: `work/bookshelf-layout` |
| The idea belongs to the work we are in | Stay. Give the idea its own commit, so it can be undone alone |
| She wants to see several proposals | Side by side on the same branch, as sketches or on the page `/components`. The chosen one is built, the rest removed before `main` |
| Another, larger subject comes up | Suggest finishing the current work first. If it is urgent, commit and make a branch from `main` |
| Two proposals cannot live in the same code | Rarely: suggest an extra branch, and say why |
| The work is good | `laeg-i-qa`, when she says yes |
| The work is dropped | Ask before the branch is deleted |

- Normally one active branch, seldom more than two. When a conversation begins, say in one sentence what is in progress.
- If the work grows large, suggest putting the finished parts on `main`. What is half done there is hidden from real users with a switch in `src/data/environment.ts`.
- Never commit on `main`, and never push to it.
- Commit often, also half-finished work. Commit only files you have changed yourself. Message in English: `feat: add who a book is borrowed from`.
- Never throw away work she has not seen. Undo with a new commit, or put it aside.

## QA and production

- **QA** is the shared app for trying things. It updates by itself from `main`.
- **Production** is what real users see. It changes only with a release, and a release always holds everything that waits.
- **"Læg det ud" can mean both.** If the work is not in QA yet, that is the next step: use `laeg-i-qa`. If it is there, she means production.
- **Only Jannie starts a release.** She does it by writing `/udgiv` herself. If she asks in other words, tell her what waits and add: "Skriv /udgiv, så går jeg i gang." Do not follow the steps without it.
- **Production and rollback are her buttons on GitHub.** You find the version and the link.
- **The version before must be able to live with the new data and rules,** or a rollback breaks the app. So a field or an access is removed only in a later release.
