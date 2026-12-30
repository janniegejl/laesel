---
name: firebase-hosting-basics
description: What the hosting settings in firebase.json mean. Use when headers, redirects or rewrites are changed or cause an error. Don't use for publishing.
license: Apache-2.0, see LICENSE in this folder
user-invocable: false
metadata:
  source: https://github.com/firebase/agent-skills/tree/0cda37b501bfe644b95e821bbf872de4f6efe820/skills/firebase-hosting-basics
  changed: This file is rewritten for Læsel, with none of Google's commands for publishing. The configuration reference is Google's and unchanged.
  author: Google LLC
  category: Serverless
---

# Hosting in Læsel

The project's rules come first. Never publish from this computer, also not to a preview channel. Only the workflow on GitHub publishes, and `firebase.json` is a protected file.

- What each setting means: [configuration.md](references/configuration.md).
- How Læsel is published: `docs/opsaetning.md`.
