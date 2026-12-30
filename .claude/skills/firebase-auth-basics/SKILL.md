---
name: firebase-auth-basics
description: How Firebase Authentication works in the web SDK. Use when fixing or changing sign-in in this project. Don't use for publishing or setting up projects.
license: Apache-2.0, see LICENSE in this folder
user-invocable: false
metadata:
  source: https://github.com/firebase/agent-skills/tree/0cda37b501bfe644b95e821bbf872de4f6efe820/skills/firebase-auth-basics
  changed: This file is rewritten for Læsel, with none of Google's commands for setting up and publishing. The two web references are Google's and unchanged.
  author: Google LLC
  category: Identity
---

# Sign-in in Læsel

The project's rules come first. Never sign in to Firebase, deploy or create a project. Sign-in is by e-mail, Google and Apple, never anonymous.

- Before changing sign-in, read `.claude/rules/data.md`. Sign-in code is in `src/data/auth.ts`, a protected file.
- The web SDK: [client_sdk_web.md](references/client_sdk_web.md). It shows more ways to sign in than Læsel offers.
- Sign-in in access rules: [security_rules.md](references/security_rules.md).
