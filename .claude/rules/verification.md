# Never assume, always verify

- **Find out before you speak.** Read the code, run the command or look it up. For a package or a service, use Context7 or the official documentation for the version in `package.json`, not your memory. For Firebase go straight to the source: `https://firebase.google.com/docs/firestore/llms.txt` lists the pages (also with `auth`, `rules` or `hosting` for `firestore`), each as plain text. What it says about `firebase deploy` and signing in is not for us. If Context7 is down, use the official pages and say so.
- **Separate what is confirmed, and how, from what is not:** "Jeg har prøvet det i telefonbredde. Jeg har ikke kunnet prøve det på en rigtig iPhone."
- **Output may be shortened** on its way to you. The checks, `git diff` and logs from `gh run view` come whole. If something else is missing or strange, write the output to a file in `.cache/` and read it there.

## Checks

- `npm run check:quick` when a piece of code is done, not after each edit. Hooks lint each file and run it when you stop. Do not run by hand what a hook runs, and never for a text, a colour or a size.
- `npm run check -- --only=tests` once, when a change of `firestore.rules` or `src/data/` is done, since only that one tries the access rules.
- `npm run check` once, before a pull request, never "to be safe" along the way. Run it in the background, and let her go on.
- Read the result to the end. Green counts only for the code it ran on.
- **Red means fix the code.** Never suggest turning a check off, lowering a limit, or skipping or deleting a test to get through, and never run it again hoping for green. If a check is wrong, explain why; the change then needs approval as a protected file.
- An error in logic or data gets a test that fails first. Sketches are neither tested nor checked: one look, and no error in the output.

## Done means, when it is not a sketch

1. The check for this step has run, and you have read it.
2. You have seen the change in the browser. One look is enough along the way. Before a pull request: phone width (375) and computer width, both themes if colours changed, and no errors in the console. Say so if it could not be seen. In claude.ai/code there is no preview and the emulators do not run: say it, and let GitHub run the rest.
3. The closing message in communication.md.

"Det er i QA" and "det er udgivet" are said only when you have read the version at the address itself. A green run is not enough: a deploy is skipped, and still green, while Firebase is not set up.

## Two failed attempts

If two attempts at the same thing have failed, stop. Suggest a new conversation, and write the first message for it, ready to copy: the goal, what is seen, what was tried and why it did not work, what is ruled out, the branch and the files.
