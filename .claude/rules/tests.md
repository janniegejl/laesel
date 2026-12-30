---
paths:
  - 'tests/**'
  - 'src/logic/**'
---

# Tests

As few as possible, but the right ones: what a user would notice, loss of data, and access to others' data.

| Test | Do not test |
|---|---|
| Rules and calculations: dates, years, order, search, copies | Looks, colours and texts |
| Every way to another user's data | That Vue, Firebase or another package works |
| Components with logic of their own, such as a form | Components that only show something |
| The few journeys that must never break, in a real browser | The same once more at another level |

- **First see it fail,** for the right reason. A test that cannot fail is removed.
- **Test what happens, not how.** A test that repeats the code only makes changes slower.
- **Fixed data and fixed time.** No internet, no waiting for a number of seconds, only invented books.
- **At most five browser tests,** in `tests/browser/`, with `test` from `tests/browser/fixtures.ts`. A new one means that another goes. Words come from `src/texts/`, and each test makes its own user.
- **At most 150 documents on a shelf in a browser test.** The emulator loses the beginning of a larger one. With `npm run dev` a large shelf may also fail to come now and then: load the page again.
- **Tests that need the emulators** go in `tests/emulator/`, `tests/rules/` or `tests/security/`. They never touch the practice database.
- **A test that fails when nothing is broken** is corrected or removed at once. Write why in the pull request, as for every test that is removed.
- One file along the way: `npx vitest run tests/logic/shelf.test.ts`.
- `docs/kontroller.md` tells what else the checks demand.
