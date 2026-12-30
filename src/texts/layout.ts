/** The texts around every page: what is not saved yet, problems, and signing out. */
export const layout = {
  /** The name of the page and the app, in the tab of the browser. */
  tabTitle: (page: string) => `${page} · Læsel`,
  skipToContent: 'Gå til indholdet',
  /** Also in index.html, where it stands until the app is loaded. */
  starting: 'Åbner Læsel…',
  /** When she still waits after 10 seconds. */
  startingSlowly: 'Det tager længere tid, end det plejer. Tjek nettet, og genindlæs siden.',

  notSaved: 'Ikke gemt endnu. Lad siden være åben så længe.',
  loadAgain: 'Genindlæs siden',
  /** Another user was writing in a book here, or she was herself before she was signed out in another tab. */
  draftWaiting:
    'Nogen var ved at skrive i en bog her, da der blev logget ud. Log ind igen med samme bruger, så er teksten der stadig. Luk eller genindlæs ikke siden først.',

  signedInAs: (email: string) => `Logget ind som ${email}`,
  /** While what is not saved yet is waited for. */
  waiting: 'Gemmer det sidste…',
  leaving: {
    title: 'Noget er ikke gemt endnu',
    message: {
      'sign-out': 'Logger du ud nu, går det tabt. Bliv på siden, til du er på nettet igen, så bliver det gemt.',
      reload: 'Genindlæser du nu, går det tabt. Bliv på siden, til du er på nettet igen, så bliver det gemt.',
    },
    /** Being online does not save all of it. The one who wrote it has to come back. */
    keptMessage: {
      'sign-out':
        'Logger du ud nu, bliver det i denne fane, og det bliver først gemt, når den, der skrev det, logger ind her igen. Luk eller genindlæs ikke siden først.',
      reload:
        'Der er tekst på siden, som ikke er gemt. Genindlæser du nu, går den tabt. Den kommer frem igen, når den, der skrev den, er logget ind her, og bøgerne er hentet.',
    },
    confirm: { 'sign-out': 'Log ud alligevel', reload: 'Genindlæs alligevel' },
    stay: 'Bliv her',
  },

  /** The copy of the app for trying things out. */
  qa: (version: string) => `QA · ${version}`,
} as const
