---
paths:
  - 'src/data/**'
  - 'src/logic/{schemas,limits,types,bookForm,legacyCopy,legacyFields,backup,importPlan}.ts'
  - 'firestore.rules'
  - 'firebase.json'
  - 'tests/rules/**'
  - 'tests/security/**'
---

# Data and access

The reasons are under "Data" in `docs/beslutninger.md`.

## Always

- **Everything is closed until `firestore.rules` opens it,** and only for the user's own id. The schema in the app and the rules must accept exactly the same.
- **Read tolerantly, write strictly.** An old or strange document must still be shown. Data already saved is never changed in bulk.
- **A field that is not filled in is left out.** Never `undefined`.
- **Only changed fields are sent** when a book is saved, so another tab's change survives.
- **Every read costs money.** Use the library that is already fetched (`src/data/library.ts`). No second listener, and no query for each book.
- **Nothing from the database is stored on the device.** It would stay after signing out on a shared computer.
- **A new service** needs its addresses in the headers of `firebase.json`, and is Lars's decision.

## How many releases does it take?

The version before must be able to live with the new data, or a rollback breaks the app.

| Change | Releases |
|---|---|
| New optional field | One |
| New value in a required fixed choice (`status`, `kind`) | Two: first one that can show it, then one that can write it |
| New collection | Two: the version before must know it when an account is deleted |
| Remove a field or an access | A later release, when nothing uses it |

A rollback takes back the app, never `firestore.rules`: the older rules refuse every change to a book with a newer field.

## A new field on a book

1. `src/logic/schemas.ts`: optional. Text uses `textUpTo` with a limit from `src/logic/limits.ts`, never Zod's `.max()`, which counts emoji in another way than the rules.
2. `firestore.rules`: the name in the list of allowed fields, and type and size. Text goes beside the others in `hasBookTexts`.
3. `tests/rules/validation.test.ts`: put it in the book with every field, and in the largest possible book.
4. **Measure.** The rules may evaluate 1,000 expressions for a book, and a full one uses about 730. After `hasBookLooks(book)` in `isBook`, put ` && true == true` many times, and find how many fit before the full book is refused. On 2026-12-30 it was 54, and one text field took 4 of them. Take them out again, and see in `git diff` that only the field is left. Under 15 left: stop, and suggest another way.

```sh
node scripts/with-emulators.mjs --only=auth,firestore -- npx vitest run tests/rules/validation.test.ts -t "a book with every field"
```

5. `src/data/copyFormatValues.ts`: a name in the copy, so the field comes along when she saves a copy and puts it in again. The names there now are never changed. An older version keeps what it does not know in `legacy.laeselNewer`: look there too when a book or a copy is read.
6. `src/logic/bookForm.ts`, `src/texts/bookForm.ts` and `BookForm`, if it is to be written in the form.
7. `npm run check -- --only=tests`. Before `main` also `security-reviewer`.

A new collection must be in `USER_COLLECTIONS` in `src/data/collections.ts`, which also says what else it needs.

Sign-in is by e-mail with password, Apple and Google, and never anonymous. A way that is not switched on in an environment is not shown. Apple is off in QA and production: it demands an app in the App Store.
