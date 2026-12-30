import type { AppErrorCode } from '../logic/appError'

/** What happened, and what the user can do. */
export const errors: Readonly<Record<AppErrorCode, string>> = {
  'wrong-credentials':
    'E-mail og adgangskode passer ikke sammen. Prøv igen, få en ny adgangskode, eller log ind på den måde, du plejer.',
  'email-in-use':
    'Der er allerede en bruger med den e-mail. Log ind på den måde, du brugte første gang, med adgangskode eller en af de andre knapper.',
  'weak-password': 'Adgangskoden er for let at gætte. Vælg en, der er længere.',
  'invalid-email': 'E-mailen ser ikke rigtig ud. Tjek, om der er en tastefejl.',
  'sign-up-closed':
    'Læsel er ikke åben for nye brugere endnu. Har du allerede en bruger, så log ind på den måde, du plejer.',
  'too-many-attempts': 'Der har været for mange forsøg. Vent lidt, og prøv igen.',
  'popup-closed':
    'Vinduet blev lukket eller blokeret, før du var logget ind. Prøv igen, og giv browseren lov til at åbne vinduet.',
  'way-not-open': 'Den måde at logge ind på er ikke slået til i Læsel. Brug en af de andre.',
  offline: 'Der er ingen forbindelse lige nu. Tjek nettet, og prøv igen.',
  'library-stopped':
    'Forbindelsen til dine bøger er gået i stå, så det kunne ikke lade sig gøre. Genindlæs siden, og prøv igen.',
  'signed-out': 'Du er ikke logget ind længere. Log ind, og prøv igen.',
  'invalid-book': 'Bogen blev ikke gemt, fordi noget i den ikke kan bruges. Tjek felterne, og prøv igen.',
  'invalid-dog-ear': 'Æseløret blev ikke gemt, fordi noget i det ikke kan bruges. Tjek felterne, og prøv igen.',
  'invalid-goal': 'Målet skal være et helt tal over 0.',
  'book-not-found': 'Bogen er ikke på reolen længere. Den kan være slettet et andet sted.',
  'book-unreadable':
    'Bogen er her stadig, men den kan ikke vises lige nu, så ændringen blev ikke gemt. Genindlæs siden, og prøv igen.',
  'other-account': 'Du valgte en anden konto end den, du er logget ind med. Der er ikke slettet noget. Prøv igen.',
  'unsaved-changes': 'Dine seneste rettelser er ikke gemt endnu. Tjek nettet, vent, til de er gemt, og prøv igen.',
  'not-a-copy': 'Den fil kan vi ikke læse. Vælg en kopi, du har gemt fra Læsel.',
  'copy-too-large':
    'Kopien indeholder mere, som Læsel ikke kender, end der er plads til. Der er ikke gemt noget, for så ville det gå tabt. Gem filen, og få hjælp til den.',
  'import-interrupted':
    'Kopien nåede ikke at komme helt ind. Det, der er gemt, bliver stående. Tjek nettet, og læg den samme fil ind igen, så kommer resten med.',
  'import-running': 'En kopi er ved at blive læst eller lagt ind. Vent, til det er slut, og prøv så igen.',
  'export-running': 'En kopi er ved at blive lavet. Vent, til den er færdig, og prøv så igen.',
  'deletion-running': 'Kontoen er ved at blive slettet, så det kan ikke lade sig gøre lige nu.',
  'copy-failed':
    'Kopien blev ikke lavet, fordi den ikke kunne læses igen. Dine bøger er urørte. Prøv igen, eller få hjælp.',
  // The page adds the number from TooMuchUnreadableError, with `tooMuchUnreadable` in src/texts/copy.ts.
  'too-much-unreadable':
    'Kopien blev ikke lavet, fordi der ikke er plads i den til alt det, Læsel ikke kan vise. Intet er slettet. Få hjælp, før du stoler på en ældre kopi.',
  'deletion-interrupted':
    'Sletningen blev ikke færdig, og noget kan allerede være slettet. Tjek nettet, og slet kontoen igen.',
  'sign-in-unknown':
    'Alle dine bøger og noter er slettet. Vi fik ikke svar på, om dit login også er slettet. Prøv at logge ind igen, når du har forbindelse. Kan du logge ind, så slet kontoen en gang til.',
  unknown: 'Noget gik galt hos os. Genindlæs siden, og prøv igen.',
}

/** For the problems in `error` from useLibrary. */
export const libraryProblems = {
  'not-loaded': 'Vi kan ikke hente alle dine bøger lige nu. Tjek nettet, eller genindlæs siden.',
  /** Nothing has been heard yet, so it may only be slow. */
  waiting:
    'Det tager længere tid end ellers at hente dine bøger. Du kan roligt vente. Genindlæser du siden, begynder det forfra.',
  unreadable: (count: number) =>
    count === 1
      ? 'Én ting på din reol kan ikke vises. Den er ikke slettet.'
      : `${count} ting på din reol kan ikke vises. De er ikke slettet.`,
  /** A deletion the server refused. What she wrote is told with the texts in refused.ts. */
  'not-saved': 'Noget, du slettede, blev ikke slettet alligevel. Det står på reolen igen.',
  goalNotSaved: 'Dit mål blev ikke gemt alligevel. Gå til Bogholderi, og se efter.',
  dogEarNotSaved: 'Noget ved et æseløre blev ikke gemt alligevel. Gå til Æselører, og se efter.',
  unsent:
    'Der er rettelser i denne fane, som ikke nåede at blive gemt, før der blev logget ud. Log ind igen med samme bruger, så bliver de gemt. Luk eller genindlæs ikke siden først.',
} as const

/** Instead of the app, when it has no database to use yet. */
export const notSetUp = 'Læsel er ikke klar endnu. Kig forbi igen senere.'
