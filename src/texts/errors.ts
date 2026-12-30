import type { AppErrorCode } from '../logic/appError'

/** What happened, and what the user can do. */
export const errors: Readonly<Record<AppErrorCode, string>> = {
  'wrong-credentials': 'E-mail og adgangskode passer ikke sammen. Prøv igen, eller få en ny adgangskode.',
  'email-in-use': 'Der er allerede en bruger med den e-mail. Log ind med din adgangskode i stedet.',
  'weak-password': 'Adgangskoden er for let at gætte. Vælg en, der er længere.',
  'invalid-email': 'E-mailen ser ikke rigtig ud. Tjek, om der er en tastefejl.',
  'sign-up-closed': 'Læsel er ikke åben for nye brugere endnu. Har du allerede en bruger, kan du logge ind.',
  'too-many-attempts': 'Der har været for mange forsøg. Vent lidt, og prøv igen.',
  'popup-closed':
    'Vinduet fra Google blev lukket, før du var logget ind. Prøv igen, og giv browseren lov til at åbne vinduet.',
  offline: 'Der er ingen forbindelse lige nu. Tjek nettet, og prøv igen.',
  'library-stopped':
    'Forbindelsen til dine bøger er gået i stå, så ændringen blev ikke gemt. Genindlæs siden, og prøv igen.',
  'signed-out': 'Du er ikke logget ind længere. Log ind, og prøv igen.',
  'invalid-book': 'Bogen blev ikke gemt, fordi noget i den ikke kan bruges. Tjek felterne, og prøv igen.',
  'book-not-found': 'Bogen er ikke på reolen længere. Den kan være slettet et andet sted.',
  unknown: 'Noget gik galt hos os. Genindlæs siden, og prøv igen.',
}

/** For the problems in `error` from useLibrary. */
export const libraryProblems = {
  'not-loaded': 'Vi kan ikke hente alle dine bøger lige nu. Tjek nettet, eller genindlæs siden.',
  unreadable: (count: number) =>
    count === 1
      ? 'Én ting på din reol kan ikke vises. Den er ikke slettet.'
      : `${count} ting på din reol kan ikke vises. De er ikke slettet.`,
  'not-saved': 'Din seneste rettelse blev ikke gemt. Se bogen efter, og prøv igen.',
  unsent:
    'Der er rettelser i denne fane, som ikke nåede at blive gemt, før der blev logget ud. Log ind igen med samme bruger, så bliver de gemt. Luk eller genindlæs ikke siden først.',
} as const

/** Instead of the app, when it has no database to use yet. */
export const notSetUp = 'Læsel er ikke klar endnu. Kig forbi igen senere.'
