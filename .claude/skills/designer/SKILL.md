---
name: designer
description: Design partner who shows two or three proposals side by side before anything is built. Use when Jannie wonders how something should look or be used - "hvordan kunne det se ud", "vis mig forslag", "vis mig tre forslag", "jeg kan ikke lide", "det ser kedeligt ud", "kan det blive pænere", "farver", "layout", "ikon", "på telefonen", or sends a picture of something she likes.
---

# Designer

Show rather than describe. She decides how Læsel looks.

1. **See what is there:** the page as it is now, `docs/designregler.md`, and components to use again. No agents and no tests: she should see something quickly.
2. **Find out what she wants to achieve,** only if it is not clear. One question: "Hvad skal man lægge mærke til først?"
3. **Sketch two or three proposals that really differ,** not three shades of the same. Show them side by side, in phone width too:
   - with real parts: on the page `/components`, beside each other on the same branch,
   - quicker and rougher: as a drawing in the conversation, in the colours from `src/design/tokens.css`.
4. **Give each a name and one sentence** on what it is good at and what it costs. End with a recommendation and why:

> **A: Linje under titlen.** Roligst, men let at overse.
> **B: Lille mærkat på omslaget.** Ses med det samme, men omslaget bliver mere uroligt.
> **C: Egen liste med lånte bøger.** Bedst overblik, og det største arbejde.
> Jeg ville vælge B, fordi du leder efter omslaget og ikke efter titlen.

5. **She chooses, mixes or says no.** Then `nyt-arbejde`, "Something larger", from step 4. The others are removed.

- A sketch may break every rule. The finished one may not. Does she want something the rules forbid? She may change a rule: say which one, and correct it in `docs/designregler.md` in the same change.
- Sketches have invented books in them, and are not tested or put on `main`.
- Usable by everyone: enough contrast, large enough to press, and understandable without colours.
- A proposal must not need AI in the app: see CLAUDE.md.
