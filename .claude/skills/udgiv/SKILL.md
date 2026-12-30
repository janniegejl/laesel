---
name: udgiv
description: Udgiver det, der ligger i QA, til de rigtige brugere. Skriv /udgiv, når du har prøvet det i QA.
disable-model-invocation: true
---

# Release to production

Jannie started this by writing `/udgiv`. A release holds everything that waits. You publish the release on GitHub, and production then waits for her button.

## 1. Is it ready?

1. Open `src/data/firebaseConfig.ts`. If `production` is `null`, production does not exist yet. Stop and tell her. Publish nothing: GitHub would make the environment without its lock.
2. Find the draft. There is one, and its version looks like v2026.4:

```sh
gh release list --json tagName,isDraft,isLatest,publishedAt
gh release view <draft> --json tagName,name,body,targetCommitish,url
```

3. See that QA has exactly that version: read `https://<projectId>.web.app/version.json`, with the `projectId` of `qa` in the same file, and compare it with the draft.
4. See that nothing is on its way into QA:

```sh
gh run list --workflow=qa.yml --limit 3 --json status,conclusion,headSha,url
```

If there is no draft, nothing waits. Say that, and stop.

## 2. Tell her what goes out

In plain Danish: the version, each change in one line, and whether something in it needs a closer look. Ask one question: "Har du prøvet det i QA, og skal det hele ud?" Wait for a yes.

## 3. Publish the release

```sh
gh release edit <draft> --draft=false
gh run list --workflow=production.yml --limit 1 --json databaseId,status,url
```

It worked when the run has the status `waiting`. It can take some minutes, for the checks may run first.

## 4. Her button

Give her the link to the run: "Åbn linket, se, at der står v2026.4, og tryk **Review deployments**, sæt hak ved production, og tryk **Approve and deploy**." You never do it for her, and never in a browser you control.

## 5. See that it is out

When the run is finished, read the version in the same way for `production`. It must show the version and the environment `production`. Then say: "v2026.4 er ude hos brugerne", what is new, and where.

- The run is red, or the version is another: say that it is not out, read the log and use `noget-er-galt`.
- She regrets before the button: she presses **Reject** in the same place. Nothing has changed for the users.
