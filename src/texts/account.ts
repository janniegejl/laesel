import { auth } from './auth'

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
    savedOn: (date: string) => `Du lavede sidst en kopi her ${date}.`,
    notSavedYet: 'Du har ikke lavet en kopi her endnu.',

    load: 'Læg en kopi ind',
    choose: 'Vælg din kopi',
    reading: 'Læser kopien…',
    tooLargeFile: 'Filen er for stor til at være en kopi. Vælg en kopi, du har gemt fra Læsel.',
    fileGone: 'Filen kunne ikke åbnes. Den kan være flyttet eller ændret. Vælg den igen.',

    /** Stays until the same copy is all in, or she says letBe. The day can be empty. */
    halfIn: (date: string) => {
      const which = date ? `Kopien fra ${date}` : 'Kopien'
      return `${which} kom måske ikke helt ind. Det, der er gemt, bliver stående. Læg den samme fil ind igen, når du har forbindelse, så kommer resten med.`
    },
    letBe: 'Det er i orden, som det er',

    askTitle: 'Vil du lægge kopien ind?',
    from: (date: string) => `Den er fra ${date}.`,
    /** Around copy.records. */
    missing: (records: string) => `${records} mangler her og kommer tilbage.`,
    untouched: 'Det, der allerede står her, bliver ikke rørt.',
    nothingTitle: 'Der er ikke noget at lægge ind',
    allThere: 'Alt fra kopien står her allerede.',
    nothingNew: 'Der er ikke noget nyt i kopien, som kan komme med.',
    /** Right above the button for yes. */
    notAlong: (count: number) =>
      `${count === 1 ? 'Én' : count.toLocaleString('da-DK')} ting i kopien kommer ikke med. Du kan se hvad længere nede.`,
    confirm: 'Læg den ind',
    cancel: 'Annullér',
    close: 'Luk',

    /** After copy.progress, while the page cannot be used. */
    stay: 'Bliv på siden imens.',
    doneTitle: 'Kopien er lagt ind',
    partlyTitle: 'Ikke alt kom med',
    savedCount: (saved: number) => `${saved.toLocaleString('da-DK')} ting blev gemt.`,
    /** Only about the moment when the copy was read. */
    wasThere: (count: number) =>
      count === 1
        ? 'Én ting fra kopien stod her allerede, da vi så efter. Den blev ikke rørt.'
        : `${count.toLocaleString('da-DK')} ting fra kopien stod her allerede, da vi så efter. De blev ikke rørt.`,
    keepFile: 'Behold filen. Noget af det i den er ikke i Læsel.',
  },

  deletion: {
    title: 'Slet din konto',
    help: 'Alle dine bøger, æselører og læsemål bliver slettet, og det samme gør din bruger. Det kan ikke fortrydes.',
    start: 'Slet min konto',
    copyFirst:
      'Vil du beholde dine bøger, så gem en kopi først. Åbn filen, og se, at dine bøger er i den, før du går videre. Bagefter kan vi ikke finde dem igen.',
    passwordHelp: 'Skriv din adgangskode, så vi ved, at det er dig.',
    providerHelp: 'Til sidst åbner et vindue, hvor du logger ind igen, så vi ved, at det er dig.',
    missingPassword: 'Skriv din adgangskode.',
    withPassword: 'Fortsæt',
    cancel: 'Annullér',
    askTitle: 'Vil du slette alt?',
    askMessage: 'Dine bøger, æselører og læsemål bliver slettet nu. Det kan ikke fortrydes.',
    confirm: 'Ja, slet alt',
    keep: 'Behold min konto',
    /** Beside errors['deletion-interrupted'] on the other pages. */
    keepAfterAll: 'Jeg beholder min konto',
    running: 'Sletter din konto… Bliv på siden imens.',
    /** True while the window is open, and also after it. */
    runningWith: {
      google: 'Vi sletter din konto, når du har sagt ja i vinduet fra Google. Bliv på siden imens.',
      apple: 'Vi sletter din konto, når du har sagt ja i vinduet fra Apple. Bliv på siden imens.',
    },
    /** Instead of those in errors.ts, which are for signing in. */
    problems: {
      'wrong-credentials': `Adgangskoden er ikke rigtig. Prøv igen. Har du glemt den, så log ud, og vælg “${auth.forgotPassword}” på siden, hvor du logger ind.`,
      // Nothing here can say that nothing is deleted: an earlier attempt may have stopped half way.
      'other-account': 'Du valgte en anden konto end den, du er logget ind med. Prøv igen.',
      'popup-closed':
        'Vinduet blev lukket eller blokeret, før du havde sagt ja. Prøv igen, og giv browseren lov til at åbne vinduet.',
    },
    /** On the page for signing in, afterwards. */
    done: 'Din konto og alt i den er slettet.',
    /** After `done`, when Apple was not told. The names are those Apple uses. */
    staysAtApple:
      'Hos Apple kan Læsel stadig stå på listen over steder, du logger ind. Du kan fjerne det på account.apple.com under “Login og sikkerhed” og “Log ind med Apple”.',
    closeEnding: 'Luk',
  },
} as const
