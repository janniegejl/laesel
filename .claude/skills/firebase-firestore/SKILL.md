---
name: firebase-firestore
description: >-
  How to read and write Cloud Firestore with the web SDK. Use when writing or fixing queries and saving of data in this project. Don't use for security rules, sign-in or publishing.
license: Apache-2.0, see LICENSE in this folder
user-invocable: false
metadata:
  source: https://github.com/firebase/agent-skills/tree/0cda37b501bfe644b95e821bbf872de4f6efe820/skills/firebase-firestore
  changed: This file is rewritten for Læsel, with none of Google's commands for setting up and publishing. The web reference is Google's and unchanged.
  author: Google LLC
  category: Databases
---

# Firestore in Læsel

The project's rules come first. Never sign in, deploy, or create or change a database. The database is set up and is Standard edition.

- Before changing data or access, read `.claude/rules/data.md`. All contact with Firebase is in `src/data/`.
- How to read, write, listen and query: [web_sdk_usage.md](references/standard/web_sdk_usage.md). Its examples are general, not Læsel's.
- For security rules, use the rules in `.claude/rules/data.md` and the auditor skill.
