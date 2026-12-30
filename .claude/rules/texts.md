---
paths:
  - 'src/texts/**'
  - 'public/404.html'
---

# Danish texts

Tone and words are under "Sprog" in `docs/designregler.md`. In short: du-form, short whole sentences, a twinkle in the eye, and the app's own words.

- **Say only what the app knows.** A file is "sendt til browseren", never "gemt". Something is "slettet" only when the server has said so.
- **An error says what happened and what one can do:** "Kunne ikke gemme bogen. Prøv igen." No codes, no blame.
- **Never reveal whether an address has a user,** beyond what the sign-in itself answers.
- **The same thing has the same word everywhere.** Search `src/texts/` before you choose a new one.
- Names of the texts are English. Numbers and dates in Danish form: "2.450", "3. mar 2025".
- Browser tests find buttons by these texts, so a changed text needs no change in them. A text inside a test does.
- If Jannie gives the words herself, use them as they are. Correct only a clear spelling error, and say so.
- `public/404.html` holds its own text, for it works without the app.
