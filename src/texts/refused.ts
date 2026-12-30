const quoted = (title: string) => `“${title}”`

/** What the server refused after the app had said that it was saved. It stays until she has decided. */
export const refused = {
  again: (title: string) => `Dine rettelser i ${quoted(title)} blev ikke gemt. Åbn dem, se dem efter, og prøv igen.`,
  /** Deleted on another device, or a new book that never came on the shelf. */
  gone: (title: string) =>
    `${quoted(title)} er ikke på din reol, så det, du skrev, blev ikke gemt. Du kan åbne det som en ny bog og selv bestemme, om den skal gemmes.`,
  /** Nothing can be saved before the page is loaded again. */
  stopped: (title: string) =>
    `Dine rettelser i ${quoted(title)} blev ikke gemt, og forbindelsen til dine bøger er gået i stå. Åbn dem, og kopiér det, du skrev, til et andet sted, før du genindlæser siden.`,
  open: 'Åbn det, du skrev',
  letGo: 'Jeg har ikke brug for det',
} as const
