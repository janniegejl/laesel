/** The texts on the page for the account. Those about what is in a copy are in copy.ts. */
export const account = {
  title: 'Din konto',
  link: 'Din konto',
  /** For a long list, where only the first rows are shown. */
  showAll: (count: number) => `Vis alle ${count.toLocaleString('da-DK')}`,

  copy: {
    title: 'Hvis uheldet er ude',
    help: 'Få dine bøger og alt, du har foldet i dem, med hjem i én fil. Så ligger de også et sted, hvor du selv kan finde dem.',
    save: 'Gem en kopi',
    saving: 'Laver kopien…',
    savedOn: (date: string) => `Sidst gemt herfra ${date}`,
    notSavedYet: 'Du har ikke gemt en kopi herfra endnu.',

    load: 'Læg en kopi ind',
    choose: 'Vælg din kopi',
    reading: 'Læser kopien…',
    tooLargeFile: 'Filen er for stor til at være en kopi. Vælg en kopi, du har gemt fra Læsel.',
    fileGone: 'Filen kunne ikke åbnes. Den kan være flyttet eller ændret. Vælg den igen.',

    askTitle: 'Vil du lægge kopien ind?',
    from: (date: string) => `Den er fra ${date}.`,
    /** Around copy.records. */
    missing: (records: string) => `${records} mangler her og kommer tilbage.`,
    untouched: 'Det, der allerede står her, bliver ikke rørt.',
    nothingTitle: 'Der er ikke noget at lægge ind',
    allThere: 'Alt fra kopien står her allerede.',
    nothingNew: 'Der er ikke noget nyt i kopien, som kan komme med.',
    confirm: 'Læg den ind',
    cancel: 'Annullér',
    close: 'Luk',

    /** After copy.progress, while the page cannot be used. */
    stay: 'Bliv på siden imens.',
    doneTitle: 'Kopien er lagt ind',
    allBack: 'Så er det hele på plads igen.',
    partlyTitle: 'Ikke alt kom med',
    savedCount: (saved: number) => `${saved.toLocaleString('da-DK')} ting blev gemt.`,
    keepFile: 'Behold filen. Noget af det i den er ikke i Læsel.',
  },

  deletion: {
    title: 'Slet din konto',
    help: 'Alle dine bøger, æselører og læsemål bliver slettet, og det samme gør din bruger. Det kan ikke fortrydes.',
    start: 'Slet min konto',
    copyFirst: 'Vil du beholde dine bøger, så gem en kopi først. Bagefter kan vi ikke finde dem igen.',
    passwordHelp: 'Skriv din adgangskode, så vi ved, at det er dig.',
    googleHelp: 'Til sidst åbner et vindue fra Google, så vi ved, at det er dig.',
    missingPassword: 'Skriv din adgangskode.',
    withPassword: 'Fortsæt',
    withGoogle: 'Fortsæt med Google',
    cancel: 'Annullér',
    askTitle: 'Vil du slette alt?',
    askMessage: 'Dine bøger, æselører og læsemål bliver slettet nu. Det kan ikke fortrydes.',
    confirm: 'Ja, slet alt',
    keep: 'Behold min konto',
    running: 'Sletter din konto… Bliv på siden imens.',
    /** On the page for signing in, afterwards. */
    done: 'Din konto og alt i den er slettet.',
    closeEnding: 'Luk',
  },
} as const
