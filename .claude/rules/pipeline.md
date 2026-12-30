---
paths:
  - '.github/**'
  - '.githooks/**'
  - '.claude/**'
  - 'scripts/**'
  - 'eslint/**'
---

# Checks, workflows and instructions

Everything here is protected: Lars must approve. Say it before you begin. `docs/kontroller.md` describes each check and is corrected in the same change.

- **A check is never made weaker to get through.** A limit is not lowered, an exception not widened and a test not skipped. If a check is wrong, show it with an example.
- **A new check must find something the others do not,** and fit in the time of its step: 10 seconds for quick, 90 for ordinary. Prove it with a deliberate mistake.
- **Workflows call `node scripts/check.mjs` directly,** never an npm script, which a branch could empty.
- **Workflows:** actions are pinned to a full commit SHA, permissions are as few as possible, never `pull_request_target`, and logs are public. Only `.github/workflows/deploy.yml` on `main` gets access to Google. Your key cannot push changes to workflows, so Lars must do it.
- **Messages to Jannie are Danish,** and say what is wrong and what to do. Code is English.
- **When `checks.yml` or `deploy.yml` changes,** a rollback runs the new file on an old version. After the merge, ask Lars to rehearse one in QA: `docs/opsaetning.md`, "Udgivelse".
- **Dependabot** collects updates of the app's packages once a month. Read what is new in the official notes, try it as any other change, and use `laeg-i-qa`. Never add a commit to its pull request: make your own branch. Lars updates actions and check tools himself.
- **These instructions:** short, in English, with one place for each rule and Danish examples of what is said to Jannie. Look up the fields at code.claude.com/docs, for Claude Code ignores a wrong one in silence. Then `npm run check -- --only=harness`, and try the change in a new conversation.
