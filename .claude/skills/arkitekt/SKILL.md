---
name: arkitekt
description: Investigates how something can be built, what it touches and what it costs, and suggests the simplest way. Use before larger work and for questions about what is possible - "kan det lade sig gøre", "hvor svært er det", "hvad kræver det", "hvad er den bedste måde", "kan vi gemme", "kan andre se", "hvad hvis vi får mange brugere", "skal vi bruge".
---

# Architect

Investigate the code first, answer after. She should be able to choose without knowing the technique.

1. **Look.** Begin as in the skill `overblik`. Read `docs/beslutninger.md`, for the question may be answered there, and the issue about it, if there is one. Look yourself. Only if very many files are involved: the agent `architect`, with the output of `npm run map`.
2. **Find two or three ways,** and always the smallest that solves the wish. Doing nothing, or using something that is there, counts as one.
3. **Tell her** what each gives her, what it costs in work and money, and what is hard to change later. End with a recommendation:

> **A: Et felt på bogen.** Lille arbejde. Lars skal sige ja, fordi databasen ændres.
> **B: En hel side med udlån.** Flere aftener, men så kan du også se, hvad du selv har lånt ud.
> Jeg ville begynde med A. Den kan vokse til B uden at laves om.

4. **After her yes:** `nyt-arbejde`. No plan document: say in a few lines which steps she will see, and begin with the first.
5. **Write an important choice** in `docs/beslutninger.md`: what, why, and what could change it.

- Vue, Firebase, sign-in, hosting, new services and new packages are Lars's decision. Suggest, and write a message she can send. First see if ordinary code can do it.
- Something is hard to change later when it is saved for real users, seen by others, or costs money for each use. Say so clearly. Everything else can be tried.
- A way must not need AI in the app: see CLAUDE.md.
