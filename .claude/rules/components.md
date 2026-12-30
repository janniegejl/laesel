---
paths:
  - 'src/components/**'
  - 'src/composables/**'
  - 'src/design/**'
  - 'src/App.vue'
  - 'src/router.ts'
---

# Components

The checks find wrong layers, fixed colours, raw HTML, Firebase outside `src/data/` and Danish outside `src/texts/`. The look is described in `docs/designregler.md`. This is what they do not see:

- **Use what is there.** Look in the map and on the page `/components` before you make something new. The table in `docs/designregler.md` has the names, also of components that are not built yet.
- **A small part knows nothing of the whole.** It gets props and sends events. The page puts large parts together with slots, such as `BookForm` in `AppDialog`.
- **Send only the book's id upwards.** The page finds the saved book. A display copy of an earlier reading could otherwise be saved over the book.
- **Fixed choices are lower case:** `variant="primary"`, `icon="star"`.
- **Never `ref(SHARED_CONSTANT)`** with an object or a list. Everyone then shares it, and one user's search once went to the next. Make a new one each time.
- **Pages are never loaded on demand.** Import them directly in `src/router.ts`. An old tab would otherwise ask for a file that a new release has removed.
- **Everyone can use it:** a real button or link, a name for what has only an icon, visible focus, works with the keyboard, and stands still when the user has asked for less motion.
- **All states:** empty, waiting, no connection, error, a very long title, no title picture, light and dark, phone.
- **A new component** gets its place on the page `/components`, in `src/components/pages/ComponentGallery.vue`.
- **Half done?** A switch in `src/data/environment.ts` hides it in production. Code that must not even be in the production build stands in `if (import.meta.env.MODE !== 'production')`.
